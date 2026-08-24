import { Response } from 'express';
import { prisma } from '../prisma';
import { ReminderService } from '../services/reminder.service';
import { AuthenticatedRequest } from '../middleware/auth.middleware';

export class PrescriptionController {
  /**
   * Get all active prescriptions and medication reminders for the logged-in patient
   */
  public static async getPatientPrescriptions(req: AuthenticatedRequest, res: Response) {
    try {
      const patientId = req.user!.id;

      const prescriptions = await prisma.prescription.findMany({
        where: {
          appointment: { patientId },
        },
        include: {
          appointment: {
            include: {
              doctor: {
                include: { user: { select: { fullName: true, email: true } } },
              },
            },
          },
          items: {
            include: {
              reminders: {
                orderBy: { scheduledTime: 'asc' },
              },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      });

      const upcomingReminders = await prisma.medicationReminderLog.findMany({
        where: {
          patientId,
          status: 'PENDING',
        },
        include: {
          prescriptionItem: {
            include: {
              prescription: {
                include: {
                  appointment: {
                    include: {
                      doctor: { include: { user: { select: { fullName: true } } } },
                    },
                  },
                },
              },
            },
          },
        },
        orderBy: { scheduledTime: 'asc' },
        take: 10,
      });

      return res.json({ prescriptions, upcomingReminders });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  }

  /**
   * Manually trigger reminder worker (for testing or on-demand dispatch)
   */
  public static async triggerReminderWorker(req: AuthenticatedRequest, res: Response) {
    try {
      const sentCount = await ReminderService.processMedicationReminders();
      const retriedCount = await ReminderService.processFailedEmailRetries();
      const cleanedHolds = await ReminderService.cleanExpiredHolds();

      return res.json({
        message: 'Reminder workers executed successfully',
        medicationRemindersDispatched: sentCount,
        failedEmailsRetried: retriedCount,
        expiredHoldsCleaned: cleanedHolds,
      });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  }
}
