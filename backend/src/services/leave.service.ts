import { prisma } from '../prisma';
import { EmailService } from './email.service';
import { CalendarService } from './calendar.service';
import { ENV } from '../config/env';

export interface ApplyLeaveParams {
  doctorId: string;
  startDate: Date;
  endDate: Date;
  reason?: string;
}

export interface LeaveImpactResult {
  leave: any;
  affectedAppointmentsCount: number;
  affectedAppointments: any[];
}

export class LeaveService {
  /**
   * Apply leave for a doctor and automatically resolve all conflicting appointments
   */
  public static async applyDoctorLeave(params: ApplyLeaveParams): Promise<LeaveImpactResult> {
    const { doctorId, startDate, endDate, reason } = params;

    const result = await prisma.$transaction(async (tx) => {
      // 1. Create the leave record
      const leave = await tx.doctorLeave.create({
        data: {
          doctorId,
          startDate,
          endDate,
          reason,
          status: 'APPROVED',
        },
        include: {
          doctor: { include: { user: true } },
        },
      });

      // 2. Find all confirmed appointments falling within the leave period
      const affectedAppointments = await tx.appointment.findMany({
        where: {
          doctorId,
          status: 'CONFIRMED',
          startTime: { lte: endDate },
          endTime: { gte: startDate },
        },
        include: {
          patient: true,
          doctor: { include: { user: true } },
        },
      });

      // 3. Mark affected appointments as CANCELLED_BY_DOCTOR_LEAVE
      if (affectedAppointments.length > 0) {
        await tx.appointment.updateMany({
          where: {
            id: { in: affectedAppointments.map(a => a.id) },
          },
          data: {
            status: 'CANCELLED_BY_DOCTOR_LEAVE',
            cancellationReason: `Doctor on leave: ${reason || 'Scheduled leave'}`,
          },
        });
      }

      // 4. Release any active holds in that period
      await tx.slotHold.updateMany({
        where: {
          doctorId,
          status: 'ACTIVE',
          slotStartTime: { lte: endDate },
          slotEndTime: { gte: startDate },
        },
        data: {
          status: 'RELEASED',
        },
      });

      return {
        leave,
        affectedAppointmentsCount: affectedAppointments.length,
        affectedAppointments,
      };
    });

    // 5. Asynchronously notify all affected patients and cancel Calendar events
    for (const app of result.affectedAppointments) {
      try {
        const dateStr = new Date(app.startTime).toLocaleString('en-US', {
          dateStyle: 'full',
          timeStyle: 'short',
        });
        const rescheduleUrl = `${ENV.FRONTEND_URL}/doctors/${app.doctorId}/book?reschedule=${app.id}`;

        const html = EmailService.getDoctorLeaveAlertTemplate({
          patientName: app.patient.fullName,
          doctorName: app.doctor.user.fullName,
          originalDate: dateStr,
          rescheduleUrl,
          reason: reason || 'Scheduled clinic leave',
        });

        // Dispatch patient cancellation alert email
        await EmailService.sendEmail({
          to: app.patient.email,
          recipientRole: 'PATIENT',
          type: 'DOCTOR_LEAVE_ALERT',
          subject: `URGENT: Appointment Cancelled due to Doctor Absence - Dr. ${app.doctor.user.fullName}`,
          html,
          metadata: {
            appointmentId: app.id,
            doctorId: app.doctorId,
            originalStartTime: app.startTime,
          },
        });

        // Delete Google Calendar event if exists
        if (app.googleCalendarEventId) {
          await CalendarService.deleteEvent(app.googleCalendarEventId);
        }
      } catch (err: any) {
        console.error(`Failed to process notification for affected appointment ${app.id}:`, err.message);
      }
    }

    return result;
  }

  /**
   * Cancel an appointment directly
   */
  public static async cancelAppointment(appointmentId: string, cancelledBy: 'PATIENT' | 'DOCTOR' | 'ADMIN', reason?: string) {
    const appointment = await prisma.appointment.findUnique({
      where: { id: appointmentId },
      include: {
        patient: true,
        doctor: { include: { user: true } },
      },
    });

    if (!appointment) {
      throw new Error('Appointment not found');
    }

    const updated = await prisma.appointment.update({
      where: { id: appointmentId },
      data: {
        status: cancelledBy === 'PATIENT' ? 'CANCELLED_BY_PATIENT' : 'CANCELLED_BY_DOCTOR_LEAVE',
        cancellationReason: reason || `Cancelled by ${cancelledBy.toLowerCase()}`,
      },
    });

    // Delete Google Calendar Event
    if (appointment.googleCalendarEventId) {
      try {
        await CalendarService.deleteEvent(appointment.googleCalendarEventId);
      } catch (e) {}
    }

    // Send cancellation emails
    const startStr = new Date(appointment.startTime).toLocaleString('en-US', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });

    const cancelHtml = `
      <div style="font-family: Arial, sans-serif; padding: 20px;">
        <h2 style="color: #e11d48;">Appointment Cancelled</h2>
        <p>The appointment between <strong>${appointment.patient.fullName}</strong> and <strong>Dr. ${appointment.doctor.user.fullName}</strong> scheduled for <strong>${startStr}</strong> has been cancelled.</p>
        <p><strong>Reason:</strong> ${reason || 'No specific reason provided.'}</p>
      </div>
    `;

    // Notify Patient
    await EmailService.sendEmail({
      to: appointment.patient.email,
      recipientRole: 'PATIENT',
      type: 'CANCELLATION',
      subject: `Appointment Cancelled: Dr. ${appointment.doctor.user.fullName} on ${startStr}`,
      html: cancelHtml,
    });

    // Notify Doctor
    await EmailService.sendEmail({
      to: appointment.doctor.user.email,
      recipientRole: 'DOCTOR',
      type: 'CANCELLATION',
      subject: `Patient Appointment Cancelled: ${appointment.patient.fullName} on ${startStr}`,
      html: cancelHtml,
    });

    return updated;
  }
}
