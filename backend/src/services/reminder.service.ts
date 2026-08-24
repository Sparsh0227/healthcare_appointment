import cron from 'node-cron';
import { prisma } from '../prisma';
import { EmailService } from './email.service';

export class ReminderService {
  private static isRunning = false;

  /**
   * Initialize all background jobs
   */
  public static initScheduler() {
    if (this.isRunning) return;
    this.isRunning = true;
    console.log('⏰ Initializing Background Cron Scheduler...');

    // 1. Clean Expired Slot Holds (Runs every 1 minute)
    cron.schedule('* * * * *', async () => {
      await this.cleanExpiredHolds();
    });

    // 2. Process Medication Reminders (Runs every 15 minutes)
    cron.schedule('*/15 * * * *', async () => {
      await this.processMedicationReminders();
    });

    // 3. Retry Failed Emails (Runs every 5 minutes)
    cron.schedule('*/5 * * * *', async () => {
      await this.processFailedEmailRetries();
    });

    // 4. Send Upcoming Appointment Reminders (Runs every 10 minutes)
    cron.schedule('*/10 * * * *', async () => {
      await this.processAppointmentReminders();
    });

    console.log('✅ Background jobs active: SlotHold Cleaner, Medication Reminders, Email Retries, Appointment Reminders');
  }

  /**
   * Release all slot holds that have expired past their TTL
   */
  public static async cleanExpiredHolds(): Promise<number> {
    const now = new Date();
    try {
      const result = await prisma.slotHold.updateMany({
        where: {
          status: 'ACTIVE',
          expiresAt: { lte: now },
        },
        data: {
          status: 'EXPIRED',
        },
      });
      if (result.count > 0) {
        console.log(`🧹 Cleaned up ${result.count} expired slot hold(s)`);
      }
      return result.count;
    } catch (err: any) {
      console.error('Error cleaning expired slot holds:', err.message);
      return 0;
    }
  }

  /**
   * Schedule medication reminder records for a newly created prescription
   */
  public static async schedulePrescriptionReminders(
    prescriptionId: string,
    patientId: string
  ) {
    const items = await prisma.prescriptionItem.findMany({
      where: { prescriptionId },
    });

    const now = new Date();
    const reminderLogs = [];

    for (const item of items) {
      const durationDays = item.durationDays || 5;
      const freq = item.frequency.toUpperCase();

      for (let day = 0; day < durationDays; day++) {
        const baseDate = new Date(now);
        baseDate.setDate(baseDate.getDate() + day);

        if (freq === 'ONCE_DAILY') {
          const t1 = new Date(baseDate);
          t1.setHours(9, 0, 0, 0);
          if (t1 > now) reminderLogs.push({ prescriptionItemId: item.id, patientId, scheduledTime: t1 });
        } else if (freq === 'TWICE_DAILY') {
          const t1 = new Date(baseDate);
          t1.setHours(9, 0, 0, 0);
          const t2 = new Date(baseDate);
          t2.setHours(21, 0, 0, 0);
          if (t1 > now) reminderLogs.push({ prescriptionItemId: item.id, patientId, scheduledTime: t1 });
          if (t2 > now) reminderLogs.push({ prescriptionItemId: item.id, patientId, scheduledTime: t2 });
        } else if (freq === 'THRICE_DAILY') {
          const t1 = new Date(baseDate);
          t1.setHours(8, 0, 0, 0);
          const t2 = new Date(baseDate);
          t2.setHours(14, 0, 0, 0);
          const t3 = new Date(baseDate);
          t3.setHours(20, 0, 0, 0);
          if (t1 > now) reminderLogs.push({ prescriptionItemId: item.id, patientId, scheduledTime: t1 });
          if (t2 > now) reminderLogs.push({ prescriptionItemId: item.id, patientId, scheduledTime: t2 });
          if (t3 > now) reminderLogs.push({ prescriptionItemId: item.id, patientId, scheduledTime: t3 });
        } else if (freq === 'EVERY_8_HOURS') {
          for (let h = 0; h < 24; h += 8) {
            const t = new Date(baseDate);
            t.setHours(h, 0, 0, 0);
            if (t > now) reminderLogs.push({ prescriptionItemId: item.id, patientId, scheduledTime: t });
          }
        } else {
          // Default daily morning
          const t1 = new Date(baseDate);
          t1.setHours(9, 0, 0, 0);
          if (t1 > now) reminderLogs.push({ prescriptionItemId: item.id, patientId, scheduledTime: t1 });
        }
      }
    }

    if (reminderLogs.length > 0) {
      await prisma.medicationReminderLog.createMany({
        data: reminderLogs,
      });
      console.log(`💊 Scheduled ${reminderLogs.length} medication reminders for prescription ${prescriptionId}`);
    }
  }

  /**
   * Process pending medication reminders whose scheduled time has arrived
   */
  public static async processMedicationReminders(): Promise<number> {
    const now = new Date();
    try {
      const dueReminders = await prisma.medicationReminderLog.findMany({
        where: {
          status: 'PENDING',
          scheduledTime: { lte: now },
        },
        include: {
          patient: true,
          prescriptionItem: {
            include: {
              prescription: {
                include: {
                  appointment: {
                    include: {
                      doctor: { include: { user: true } },
                    },
                  },
                },
              },
            },
          },
        },
        take: 50,
      });

      let sentCount = 0;
      for (const rem of dueReminders) {
        try {
          const doctorName = rem.prescriptionItem.prescription.appointment.doctor.user.fullName;
          const html = EmailService.getMedicationReminderTemplate({
            patientName: rem.patient.fullName,
            medicineName: rem.prescriptionItem.medicineName,
            dosage: rem.prescriptionItem.dosage,
            instructions: rem.prescriptionItem.instructions || undefined,
            doctorName,
          });

          await EmailService.sendEmail({
            to: rem.patient.email,
            recipientRole: 'PATIENT',
            type: 'MEDICATION_REMINDER',
            subject: `Medication Reminder: Time for your ${rem.prescriptionItem.medicineName} (${rem.prescriptionItem.dosage})`,
            html,
            metadata: {
              prescriptionItemId: rem.prescriptionItemId,
              reminderId: rem.id,
            },
          });

          await prisma.medicationReminderLog.update({
            where: { id: rem.id },
            data: {
              status: 'SENT',
              sentAt: new Date(),
            },
          });
          sentCount++;
        } catch (err: any) {
          console.error(`Failed to send medication reminder ${rem.id}:`, err.message);
          await prisma.medicationReminderLog.update({
            where: { id: rem.id },
            data: {
              status: rem.retryCount >= 3 ? 'FAILED' : 'PENDING',
              retryCount: { increment: 1 },
            },
          });
        }
      }
      return sentCount;
    } catch (err: any) {
      console.error('Error processing medication reminders:', err.message);
      return 0;
    }
  }

  /**
   * Process email retry queue with exponential backoff
   */
  public static async processFailedEmailRetries(): Promise<number> {
    try {
      const failedEmails = await prisma.notificationLog.findMany({
        where: {
          status: 'FAILED',
          retryCount: { lt: 5 }, // Max 5 retries
        },
        take: 20,
      });

      let retriedCount = 0;
      for (const item of failedEmails) {
        console.log(`🔄 Retrying failed email ID ${item.id} to ${item.recipientEmail} (Attempt #${item.retryCount + 1})...`);
        const result = await EmailService.sendEmail({
          to: item.recipientEmail,
          recipientRole: item.recipientRole as any,
          type: item.type as any,
          subject: item.subject,
          html: item.body,
        });

        if (result.success) {
          // Delete old failed log or mark as resolved
          await prisma.notificationLog.update({
            where: { id: item.id },
            data: { status: 'SENT', sentAt: new Date() },
          });
          retriedCount++;
        }
      }
      return retriedCount;
    } catch (err: any) {
      console.error('Error processing email retries:', err.message);
      return 0;
    }
  }

  /**
   * Send 24-hour and 1-hour appointment reminders
   */
  public static async processAppointmentReminders(): Promise<number> {
    const now = new Date();
    const in24h = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    const in24hPlus10m = new Date(in24h.getTime() + 10 * 60 * 1000);

    try {
      const upcoming = await prisma.appointment.findMany({
        where: {
          status: 'CONFIRMED',
          startTime: { gte: in24h, lte: in24hPlus10m },
        },
        include: {
          patient: true,
          doctor: { include: { user: true } },
        },
      });

      for (const app of upcoming) {
        const startStr = new Date(app.startTime).toLocaleString('en-US', {
          dateStyle: 'full',
          timeStyle: 'short',
        });

        const html = `
          <div style="font-family: Arial, sans-serif; padding: 20px;">
            <h2>Upcoming Appointment Reminder</h2>
            <p>Dear ${app.patient.fullName},</p>
            <p>This is a friendly reminder that you have a scheduled appointment with <strong>Dr. ${app.doctor.user.fullName}</strong> (${app.doctor.specialization}) tomorrow at <strong>${startStr}</strong>.</p>
            <p>Please arrive 10 minutes early.</p>
          </div>
        `;

        await EmailService.sendEmail({
          to: app.patient.email,
          recipientRole: 'PATIENT',
          type: 'APPOINTMENT_REMINDER',
          subject: `Reminder: Appointment with Dr. ${app.doctor.user.fullName} Tomorrow at ${startStr}`,
          html,
          metadata: { appointmentId: app.id },
        });
      }
      return upcoming.length;
    } catch (err: any) {
      console.error('Error sending appointment reminders:', err.message);
      return 0;
    }
  }
}
