import { Response } from 'express';
import { prisma } from '../prisma';
import { BookingService } from '../services/booking.service';
import { LeaveService } from '../services/leave.service';
import { AIService } from '../services/ai.service';
import { EmailService } from '../services/email.service';
import { CalendarService } from '../services/calendar.service';
import { ReminderService } from '../services/reminder.service';
import { AuthenticatedRequest } from '../middleware/auth.middleware';

export class AppointmentController {
  /**
   * Hold a slot temporarily for 5 minutes
   */
  public static async holdSlot(req: AuthenticatedRequest, res: Response) {
    try {
      const patientId = req.user!.id;
      const { doctorId, slotStartTime, slotEndTime } = req.body;

      if (!doctorId || !slotStartTime || !slotEndTime) {
        return res.status(400).json({ error: 'doctorId, slotStartTime, and slotEndTime are required' });
      }

      const result = await BookingService.holdSlot(
        doctorId,
        patientId,
        new Date(slotStartTime),
        new Date(slotEndTime)
      );

      if (!result.success) {
        return res.status(409).json(result);
      }

      return res.json(result);
    } catch (err: any) {
      console.error('Hold slot error:', err);
      return res.status(500).json({ error: err.message });
    }
  }

  /**
   * Release an active slot hold
   */
  public static async releaseHold(req: AuthenticatedRequest, res: Response) {
    try {
      const patientId = req.user!.id;
      const { holdId } = req.body;

      await prisma.slotHold.updateMany({
        where: {
          id: holdId,
          patientId,
          status: 'ACTIVE',
        },
        data: {
          status: 'RELEASED',
        },
      });

      return res.json({ message: 'Slot hold released successfully' });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  }

  /**
   * Book appointment
   */
  public static async bookAppointment(req: AuthenticatedRequest, res: Response) {
    try {
      const patientId = req.user!.id;
      const { doctorId, slotStartTime, slotEndTime, symptoms, holdId } = req.body;

      if (!doctorId || !slotStartTime || !slotEndTime || !symptoms) {
        return res.status(400).json({
          error: 'doctorId, slotStartTime, slotEndTime, and symptoms are required.',
        });
      }

      const result = await BookingService.bookAppointment({
        doctorId,
        patientId,
        slotStartTime: new Date(slotStartTime),
        slotEndTime: new Date(slotEndTime),
        symptoms,
        holdId,
      });

      if (!result.success) {
        return res.status(409).json({ error: result.error || result.message });
      }

      return res.status(201).json(result);
    } catch (err: any) {
      console.error('Book appointment error:', err);
      return res.status(500).json({ error: err.message });
    }
  }

  /**
   * List appointments for authenticated patient
   */
  public static async getPatientAppointments(req: AuthenticatedRequest, res: Response) {
    try {
      const patientId = req.user!.id;

      const appointments = await prisma.appointment.findMany({
        where: { patientId },
        include: {
          doctor: {
            include: {
              user: {
                select: { fullName: true, email: true, phone: true },
              },
            },
          },
          prescription: {
            include: { items: true },
          },
        },
        orderBy: { startTime: 'desc' },
      });

      return res.json({ appointments });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  }

  /**
   * List appointments for authenticated doctor
   */
  public static async getDoctorAppointments(req: AuthenticatedRequest, res: Response) {
    try {
      let doctorId = req.user?.doctorId;

      if (!doctorId) {
        const docProfile = await prisma.doctorProfile.findUnique({
          where: { userId: req.user!.id },
        });
        if (!docProfile) {
          return res.status(403).json({ error: 'Doctor profile not found for this user.' });
        }
        doctorId = docProfile.id;
      }

      const { date, status } = req.query;
      const whereClause: any = { doctorId };

      if (status && typeof status === 'string') {
        whereClause.status = status;
      }

      if (date && typeof date === 'string') {
        const target = new Date(date);
        const startOfDay = new Date(target);
        startOfDay.setHours(0, 0, 0, 0);
        const endOfDay = new Date(target);
        endOfDay.setHours(23, 59, 59, 999);
        whereClause.startTime = { gte: startOfDay, lte: endOfDay };
      }

      const appointments = await prisma.appointment.findMany({
        where: whereClause,
        include: {
          patient: {
            select: { id: true, fullName: true, email: true, phone: true },
          },
          prescription: {
            include: { items: true },
          },
        },
        orderBy: { startTime: 'asc' },
      });

      return res.json({ appointments });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  }

  /**
   * Get single appointment details
   */
  public static async getAppointmentById(req: AuthenticatedRequest, res: Response) {
    try {
      const { id } = req.params;

      const appointment = await prisma.appointment.findUnique({
        where: { id },
        include: {
          doctor: {
            include: {
              user: { select: { fullName: true, email: true, phone: true } },
            },
          },
          patient: {
            select: { id: true, fullName: true, email: true, phone: true },
          },
          prescription: {
            include: { items: true },
          },
        },
      });

      if (!appointment) {
        return res.status(404).json({ error: 'Appointment not found' });
      }

      // Check access permission
      const isPatient = appointment.patientId === req.user!.id;
      const isDoctor = appointment.doctor.userId === req.user!.id;
      const isAdmin = req.user!.role === 'ADMIN';

      if (!isPatient && !isDoctor && !isAdmin) {
        return res.status(403).json({ error: 'Unauthorized to view this appointment.' });
      }

      return res.json({ appointment });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  }

  /**
   * Doctor submits post-visit notes and prescription
   * Triggers AI post-visit patient summary & medication reminder scheduling
   */
  public static async submitPostVisit(req: AuthenticatedRequest, res: Response) {
    try {
      const { id } = req.params;
      const { clinicalNotes, clinicalDiagnosis, prescriptions } = req.body;

      const appointment = await prisma.appointment.findUnique({
        where: { id },
        include: {
          doctor: { include: { user: true } },
          patient: true,
        },
      });

      if (!appointment) {
        return res.status(404).json({ error: 'Appointment not found' });
      }

      // Verify doctor ownership or admin
      if (appointment.doctor.userId !== req.user!.id && req.user!.role !== 'ADMIN') {
        return res.status(403).json({ error: 'Only the consulting doctor can submit post-visit notes.' });
      }

      // Format prescription text for AI
      let rxString = '';
      if (Array.isArray(prescriptions) && prescriptions.length > 0) {
        rxString = prescriptions.map(
          (p: any) => `- ${p.medicineName} (${p.dosage}), ${p.frequency}, for ${p.durationDays} days. Instructions: ${p.instructions || 'As advised'}`
        ).join('\n');
      }

      // 1. Generate AI Patient-Friendly Summary
      const aiSummaryResult = await AIService.generatePostVisitSummary(
        clinicalNotes,
        rxString
      );

      // 2. Save Clinical Notes, AI Summary, and Prescription in DB
      const result = await prisma.$transaction(async (tx) => {
        // Update appointment status to COMPLETED and attach AI summaries
        const updatedApp = await tx.appointment.update({
          where: { id },
          data: {
            status: 'COMPLETED',
            clinicalNotes,
            aiPatientSummary: aiSummaryResult.patientFriendlySummary,
            aiFollowUpSteps: aiSummaryResult.followUpSteps,
          },
        });

        // Save prescription if items exist
        if (clinicalDiagnosis || (Array.isArray(prescriptions) && prescriptions.length > 0)) {
          // Delete existing prescription if any
          await tx.prescription.deleteMany({
            where: { appointmentId: id },
          });

          const createdRx = await tx.prescription.create({
            data: {
              appointmentId: id,
              clinicalDiagnosis: clinicalDiagnosis || 'General Diagnosis',
              notes: clinicalNotes,
              items: {
                create: (prescriptions || []).map((item: any) => ({
                  medicineName: item.medicineName,
                  dosage: item.dosage,
                  frequency: item.frequency || 'ONCE_DAILY',
                  durationDays: parseInt(item.durationDays, 10) || 5,
                  instructions: item.instructions || '',
                })),
              },
            },
            include: { items: true },
          });

          return { updatedApp, prescription: createdRx };
        }

        return { updatedApp, prescription: null };
      });

      // 3. Schedule Medication Reminders in background
      if (result.prescription && result.prescription.items.length > 0) {
        await ReminderService.schedulePrescriptionReminders(
          result.prescription.id,
          appointment.patientId
        );
      }

      // 4. Send Post-Visit Summary & Prescription Email to Patient
      try {
        const emailHtml = EmailService.getPostVisitSummaryTemplate({
          patientName: appointment.patient.fullName,
          doctorName: appointment.doctor.user.fullName,
          diagnosis: clinicalDiagnosis || 'Consultation Summary',
          summary: aiSummaryResult.patientFriendlySummary,
          followUpSteps: aiSummaryResult.followUpSteps,
          prescriptions: (prescriptions || []).map((p: any) => ({
            name: p.medicineName,
            dosage: p.dosage,
            frequency: p.frequency,
            duration: p.durationDays,
          })),
        });

        await EmailService.sendEmail({
          to: appointment.patient.email,
          recipientRole: 'PATIENT',
          type: 'POST_VISIT_SUMMARY',
          subject: `Your Post-Visit Summary & Prescription from Dr. ${appointment.doctor.user.fullName}`,
          html: emailHtml,
          metadata: { appointmentId: appointment.id },
        });
      } catch (emailErr) {
        console.error('Failed to send post-visit email (logged in DB):', emailErr);
      }

      return res.json({
        message: 'Post-visit consultation notes and prescription submitted successfully.',
        appointment: result.updatedApp,
        prescription: result.prescription,
        aiSummary: aiSummaryResult,
      });
    } catch (err: any) {
      console.error('Submit post-visit error:', err);
      return res.status(500).json({ error: err.message });
    }
  }

  /**
   * Cancel an appointment
   */
  public static async cancelAppointment(req: AuthenticatedRequest, res: Response) {
    try {
      const { id } = req.params;
      const { reason } = req.body;
      const role = req.user!.role;

      const updated = await LeaveService.cancelAppointment(id, role, reason);
      return res.json({ message: 'Appointment cancelled successfully', appointment: updated });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  }

  /**
   * Download .ics iCalendar file for an appointment
   */
  public static async downloadIcs(req: AuthenticatedRequest, res: Response) {
    try {
      const { id } = req.params;

      const appointment = await prisma.appointment.findUnique({
        where: { id },
        include: {
          doctor: { include: { user: true } },
          patient: true,
        },
      });

      if (!appointment) {
        return res.status(404).json({ error: 'Appointment not found' });
      }

      const icsString = CalendarService.generateIcsContent({
        summary: `Appointment with Dr. ${appointment.doctor.user.fullName}`,
        description: `Healthcare Consultation\nSpecialization: ${appointment.doctor.specialization}\nSymptoms: ${appointment.symptoms}`,
        startTime: appointment.startTime,
        endTime: appointment.endTime,
        patientEmail: appointment.patient.email,
        doctorEmail: appointment.doctor.user.email,
        patientName: appointment.patient.fullName,
        doctorName: appointment.doctor.user.fullName,
      });

      res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="appointment-${appointment.id}.ics"`);
      return res.send(icsString);
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  }
}
