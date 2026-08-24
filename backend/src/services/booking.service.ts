import { prisma } from '../prisma';
import { ENV } from '../config/env';
import { AIService } from './ai.service';
import { CalendarService } from './calendar.service';
import { EmailService } from './email.service';

export interface SlotHoldResult {
  success: boolean;
  holdId?: string;
  expiresAt?: Date;
  message?: string;
}

export interface BookingResult {
  success: boolean;
  appointment?: any;
  message?: string;
  error?: string;
}

export class BookingService {
  /**
   * Acquire a temporary hold on a doctor's slot for a patient
   */
  public static async holdSlot(
    doctorId: string,
    patientId: string,
    slotStartTime: Date,
    slotEndTime: Date
  ): Promise<SlotHoldResult> {
    const now = new Date();
    const expiresAt = new Date(now.getTime() + ENV.SLOT_HOLD_MINUTES * 60 * 1000);

    return await prisma.$transaction(async (tx) => {
      // 1. Check if doctor is on leave
      const leave = await tx.doctorLeave.findFirst({
        where: {
          doctorId,
          status: 'APPROVED',
          startDate: { lte: slotEndTime },
          endDate: { gte: slotStartTime },
        },
      });

      if (leave) {
        return {
          success: false,
          message: 'Doctor is on scheduled leave during this time.',
        };
      }

      // 2. Check if an active appointment already exists for this slot
      const existingAppointment = await tx.appointment.findFirst({
        where: {
          doctorId,
          status: 'CONFIRMED',
          startTime: { lt: slotEndTime },
          endTime: { gt: slotStartTime },
        },
      });

      if (existingAppointment) {
        return {
          success: false,
          message: 'This slot has already been booked by another patient.',
        };
      }

      // 3. Check if another patient has an active unexpired hold
      const activeHold = await tx.slotHold.findFirst({
        where: {
          doctorId,
          status: 'ACTIVE',
          expiresAt: { gt: now },
          patientId: { not: patientId },
          slotStartTime: { lt: slotEndTime },
          slotEndTime: { gt: slotStartTime },
        },
      });

      if (activeHold) {
        return {
          success: false,
          message: 'This slot is currently being held by another patient. Please try another slot.',
        };
      }

      // 4. Release any existing active holds for THIS patient on any slot to prevent hoarding
      await tx.slotHold.updateMany({
        where: {
          patientId,
          status: 'ACTIVE',
        },
        data: {
          status: 'RELEASED',
        },
      });

      // 5. Create new hold
      const hold = await tx.slotHold.create({
        data: {
          doctorId,
          patientId,
          slotStartTime,
          slotEndTime,
          expiresAt,
          status: 'ACTIVE',
        },
      });

      return {
        success: true,
        holdId: hold.id,
        expiresAt: hold.expiresAt,
        message: `Slot held for ${ENV.SLOT_HOLD_MINUTES} minutes.`,
      };
    });
  }

  /**
   * Confirm and book an appointment with AI Pre-visit Triage and Calendar/Email sync
   */
  public static async bookAppointment(params: {
    doctorId: string;
    patientId: string;
    slotStartTime: Date;
    slotEndTime: Date;
    symptoms: string;
    holdId?: string;
  }): Promise<BookingResult> {
    const { doctorId, patientId, slotStartTime, slotEndTime, symptoms, holdId } = params;
    const now = new Date();

    // 1. Transactional concurrency check and appointment creation
    let createdAppointment: any;
    try {
      createdAppointment = await prisma.$transaction(async (tx) => {
        // Check for doctor leave conflict
        const leave = await tx.doctorLeave.findFirst({
          where: {
            doctorId,
            status: 'APPROVED',
            startDate: { lte: slotEndTime },
            endDate: { gte: slotStartTime },
          },
        });

        if (leave) {
          throw new Error('Doctor is on scheduled leave during this time.');
        }

        // Check for existing confirmed appointment conflict
        const conflict = await tx.appointment.findFirst({
          where: {
            doctorId,
            status: 'CONFIRMED',
            startTime: { lt: slotEndTime },
            endTime: { gt: slotStartTime },
          },
        });

        if (conflict) {
          throw new Error('Double-booking conflict: This slot has just been confirmed by another user.');
        }

        // Check if held by another patient
        const competingHold = await tx.slotHold.findFirst({
          where: {
            doctorId,
            status: 'ACTIVE',
            expiresAt: { gt: now },
            patientId: { not: patientId },
            slotStartTime: { lt: slotEndTime },
            slotEndTime: { gt: slotStartTime },
          },
        });

        if (competingHold) {
          throw new Error('This slot is currently held by another patient.');
        }

        // Convert the hold if provided, or mark user's holds as converted
        if (holdId) {
          await tx.slotHold.updateMany({
            where: { id: holdId, patientId },
            data: { status: 'CONVERTED' },
          });
        } else {
          await tx.slotHold.updateMany({
            where: {
              doctorId,
              patientId,
              status: 'ACTIVE',
              slotStartTime,
              slotEndTime,
            },
            data: { status: 'CONVERTED' },
          });
        }

        // Create the appointment in DB
        const appointment = await tx.appointment.create({
          data: {
            doctorId,
            patientId,
            startTime: slotStartTime,
            endTime: slotEndTime,
            symptoms,
            status: 'CONFIRMED',
          },
          include: {
            doctor: { include: { user: true } },
            patient: true,
          },
        });

        return appointment;
      });
    } catch (err: any) {
      return {
        success: false,
        error: err.message || 'Failed to book slot due to concurrency conflict.',
      };
    }

    // 2. Perform AI Pre-Visit Analysis (Non-blocking / Graceful failure handled)
    try {
      const aiResult = await AIService.analyzeSymptoms(symptoms);
      createdAppointment = await prisma.appointment.update({
        where: { id: createdAppointment.id },
        data: {
          aiUrgency: aiResult.urgency,
          aiChiefComplaint: aiResult.chiefComplaint,
          aiSuggestedQuestions: JSON.stringify(aiResult.suggestedQuestions),
          aiPreVisitRaw: aiResult.rawResponse,
        },
        include: {
          doctor: { include: { user: true } },
          patient: true,
        },
      });
    } catch (aiErr) {
      console.error('AI Pre-Visit Triage error (ignoring to prevent break):', aiErr);
    }

    // 3. Google Calendar & iCal Integration
    let calendarInfo: { eventId?: string; calendarLink: string; icsContent: string } | null = null;
    try {
      calendarInfo = await CalendarService.createEvent({
        summary: `CareSync Appointment: Dr. ${createdAppointment.doctor.user.fullName} & ${createdAppointment.patient.fullName}`,
        description: `Healthcare Consultation\nSpecialization: ${createdAppointment.doctor.specialization}\nSymptoms: ${symptoms}\nUrgency: ${createdAppointment.aiUrgency || 'Standard'}`,
        startTime: createdAppointment.startTime,
        endTime: createdAppointment.endTime,
        patientEmail: createdAppointment.patient.email,
        doctorEmail: createdAppointment.doctor.user.email,
        patientName: createdAppointment.patient.fullName,
        doctorName: createdAppointment.doctor.user.fullName,
      });

      await prisma.appointment.update({
        where: { id: createdAppointment.id },
        data: {
          googleCalendarEventId: calendarInfo.eventId,
          googleCalendarLink: calendarInfo.calendarLink,
        },
      });
    } catch (calErr) {
      console.warn('Calendar sync error (proceeding safely):', calErr);
    }

    // 4. Send Email Notifications to Patient and Doctor
    try {
      const startStr = new Date(createdAppointment.startTime).toLocaleString('en-US', {
        dateStyle: 'full',
        timeStyle: 'short',
      });
      const endStr = new Date(createdAppointment.endTime).toLocaleTimeString('en-US', {
        timeStyle: 'short',
      });

      // Email to Patient
      const patientHtml = EmailService.getBookingConfirmationTemplate({
        patientName: createdAppointment.patient.fullName,
        doctorName: createdAppointment.doctor.user.fullName,
        specialization: createdAppointment.doctor.specialization,
        startTime: startStr,
        endTime: endStr,
        googleCalendarUrl: calendarInfo?.calendarLink,
        urgencyLevel: createdAppointment.aiUrgency || undefined,
      });

      await EmailService.sendEmail({
        to: createdAppointment.patient.email,
        recipientRole: 'PATIENT',
        type: 'BOOKING_CONFIRMATION',
        subject: `Appointment Confirmed: Dr. ${createdAppointment.doctor.user.fullName} on ${startStr}`,
        html: patientHtml,
        icsAttachment: calendarInfo?.icsContent
          ? {
              filename: 'appointment-invite.ics',
              content: calendarInfo.icsContent,
            }
          : undefined,
      });

      // Email to Doctor
      const doctorHtml = `
        <div style="font-family: Arial, sans-serif; padding: 20px;">
          <h2>New Patient Appointment Booked</h2>
          <p><strong>Patient:</strong> ${createdAppointment.patient.fullName} (${createdAppointment.patient.email})</p>
          <p><strong>Time:</strong> ${startStr} - ${endStr}</p>
          <p><strong>Reported Symptoms:</strong> ${symptoms}</p>
          <p><strong>AI Urgency:</strong> ${createdAppointment.aiUrgency || 'Standard'}</p>
          <p><strong>AI Chief Complaint:</strong> ${createdAppointment.aiChiefComplaint || 'N/A'}</p>
        </div>
      `;

      await EmailService.sendEmail({
        to: createdAppointment.doctor.user.email,
        recipientRole: 'DOCTOR',
        type: 'BOOKING_CONFIRMATION',
        subject: `New Patient Booking: ${createdAppointment.patient.fullName} (${createdAppointment.aiUrgency || 'Standard'} Urgency)`,
        html: doctorHtml,
      });
    } catch (emailErr) {
      console.warn('Email dispatch error (recorded in DB):', emailErr);
    }

    return {
      success: true,
      appointment: createdAppointment,
      message: 'Appointment successfully booked and confirmed.',
    };
  }

  /**
   * Compute available time slots for a doctor on a specific date
   */
  public static async getAvailableSlots(doctorId: string, dateStr: string, patientId?: string): Promise<{
    slots: Array<{ startTime: string; endTime: string; isAvailable: boolean; isHeldByYou: boolean; isHeldByOther: boolean }>;
    doctor: any;
    isDoctorOnLeave: boolean;
    leaveReason?: string;
  }> {
    const doctor = await prisma.doctorProfile.findUnique({
      where: { id: doctorId },
      include: { user: true },
    });

    if (!doctor) {
      throw new Error('Doctor not found');
    }

    const targetDate = new Date(dateStr);
    const dayOfWeek = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'][targetDate.getDay()];
    
    let workingDays: string[] = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'];
    try {
      workingDays = JSON.parse(doctor.workingDays);
    } catch (e) {}

    // Check if doctor works on this day of week
    if (!workingDays.includes(dayOfWeek)) {
      return {
        slots: [],
        doctor,
        isDoctorOnLeave: false,
      };
    }

    // Check for doctor leave on this day
    const startOfDay = new Date(targetDate);
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(targetDate);
    endOfDay.setHours(23, 59, 59, 999);

    const leave = await prisma.doctorLeave.findFirst({
      where: {
        doctorId,
        status: 'APPROVED',
        startDate: { lte: endOfDay },
        endDate: { gte: startOfDay },
      },
    });

    if (leave) {
      return {
        slots: [],
        doctor,
        isDoctorOnLeave: true,
        leaveReason: leave.reason || 'Doctor is on scheduled leave',
      };
    }

    // Fetch existing booked appointments for the day
    const appointments = await prisma.appointment.findMany({
      where: {
        doctorId,
        status: 'CONFIRMED',
        startTime: { gte: startOfDay, lte: endOfDay },
      },
    });

    // Fetch active slot holds
    const now = new Date();
    const activeHolds = await prisma.slotHold.findMany({
      where: {
        doctorId,
        status: 'ACTIVE',
        expiresAt: { gt: now },
        slotStartTime: { gte: startOfDay, lte: endOfDay },
      },
    });

    // Generate slots
    const [startHour, startMin] = doctor.startTime.split(':').map(Number);
    const [endHour, endMin] = doctor.endTime.split(':').map(Number);
    const duration = doctor.slotDurationMinutes || 30;

    const slots = [];
    const currentSlotTime = new Date(targetDate);
    currentSlotTime.setHours(startHour, startMin, 0, 0);

    const doctorEndTime = new Date(targetDate);
    doctorEndTime.setHours(endHour, endMin, 0, 0);

    while (currentSlotTime < doctorEndTime) {
      const slotStart = new Date(currentSlotTime);
      const slotEnd = new Date(currentSlotTime.getTime() + duration * 60 * 1000);

      if (slotEnd > doctorEndTime) break;

      const isBooked = appointments.some(
        app => (app.startTime < slotEnd && app.endTime > slotStart)
      );

      const hold = activeHolds.find(
        h => (h.slotStartTime < slotEnd && h.slotEndTime > slotStart)
      );

      const isHeldByYou = !!(hold && patientId && hold.patientId === patientId);
      const isHeldByOther = !!(hold && (!patientId || hold.patientId !== patientId));
      const isAvailable = !isBooked && !isHeldByOther;

      slots.push({
        startTime: slotStart.toISOString(),
        endTime: slotEnd.toISOString(),
        isAvailable,
        isHeldByYou,
        isHeldByOther,
      });

      currentSlotTime.setTime(currentSlotTime.getTime() + duration * 60 * 1000);
    }

    return {
      slots,
      doctor,
      isDoctorOnLeave: false,
    };
  }
}
