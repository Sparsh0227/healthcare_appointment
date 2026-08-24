import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { prisma } from '../prisma';
import { ReminderService } from '../services/reminder.service';
import { EmailService } from '../services/email.service';

export class AdminController {
  /**
   * Admin creates a new doctor user & profile
   */
  public static async createDoctor(req: Request, res: Response) {
    try {
      const {
        email,
        password,
        fullName,
        phone,
        specialization,
        bio,
        experienceYears,
        consultationFee,
        workingDays,
        startTime,
        endTime,
        slotDurationMinutes,
      } = req.body;

      if (!email || !password || !fullName || !specialization) {
        return res.status(400).json({ error: 'Email, password, full name, and specialization are required.' });
      }

      const existing = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
      if (existing) {
        return res.status(400).json({ error: 'User with this email already exists.' });
      }

      const passwordHash = await bcrypt.hash(password, 10);

      const user = await prisma.user.create({
        data: {
          email: email.toLowerCase(),
          passwordHash,
          fullName,
          phone,
          role: 'DOCTOR',
          doctorProfile: {
            create: {
              specialization,
              bio: bio || `Specialist in ${specialization}`,
              experienceYears: experienceYears ? parseInt(experienceYears, 10) : 5,
              consultationFee: consultationFee ? parseFloat(consultationFee) : 50,
              workingDays: Array.isArray(workingDays) ? JSON.stringify(workingDays) : workingDays || '["MONDAY","TUESDAY","WEDNESDAY","THURSDAY","FRIDAY"]',
              startTime: startTime || '09:00',
              endTime: endTime || '17:00',
              slotDurationMinutes: slotDurationMinutes ? parseInt(slotDurationMinutes, 10) : 30,
            },
          },
        },
        include: { doctorProfile: true },
      });

      return res.status(201).json({
        message: 'Doctor created successfully',
        doctor: user,
      });
    } catch (err: any) {
      console.error('Admin create doctor error:', err);
      return res.status(500).json({ error: err.message });
    }
  }

  /**
   * Admin updates any doctor's profile
   */
  public static async updateDoctor(req: Request, res: Response) {
    try {
      const { id } = req.params;
      const {
        fullName,
        email,
        phone,
        specialization,
        bio,
        experienceYears,
        consultationFee,
        workingDays,
        startTime,
        endTime,
        slotDurationMinutes,
        isActive,
      } = req.body;

      const doctorProfile = await prisma.doctorProfile.findUnique({
        where: { id },
        include: { user: true },
      });

      if (!doctorProfile) {
        return res.status(404).json({ error: 'Doctor not found' });
      }

      // Update user info
      if (fullName || email || phone) {
        await prisma.user.update({
          where: { id: doctorProfile.userId },
          data: {
            fullName: fullName || undefined,
            email: email ? email.toLowerCase() : undefined,
            phone: phone || undefined,
          },
        });
      }

      // Update doctor profile
      const updated = await prisma.doctorProfile.update({
        where: { id },
        data: {
          specialization: specialization || undefined,
          bio: bio !== undefined ? bio : undefined,
          experienceYears: experienceYears ? parseInt(experienceYears, 10) : undefined,
          consultationFee: consultationFee ? parseFloat(consultationFee) : undefined,
          workingDays: workingDays ? (Array.isArray(workingDays) ? JSON.stringify(workingDays) : workingDays) : undefined,
          startTime: startTime || undefined,
          endTime: endTime || undefined,
          slotDurationMinutes: slotDurationMinutes ? parseInt(slotDurationMinutes, 10) : undefined,
          isActive: isActive !== undefined ? isActive : undefined,
        },
        include: { user: true },
      });

      return res.json({ message: 'Doctor updated successfully', doctor: updated });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  }

  /**
   * System metrics & stats
   */
  public static async getSystemMetrics(req: Request, res: Response) {
    try {
      const [
        totalAppointments,
        confirmedAppointments,
        completedAppointments,
        cancelledAppointments,
        totalDoctors,
        totalPatients,
        urgentCasesCount,
        failedNotificationsCount,
        recentNotifications,
      ] = await Promise.all([
        prisma.appointment.count(),
        prisma.appointment.count({ where: { status: 'CONFIRMED' } }),
        prisma.appointment.count({ where: { status: 'COMPLETED' } }),
        prisma.appointment.count({
          where: {
            status: { in: ['CANCELLED_BY_PATIENT', 'CANCELLED_BY_DOCTOR_LEAVE'] },
          },
        }),
        prisma.doctorProfile.count({ where: { isActive: true } }),
        prisma.user.count({ where: { role: 'PATIENT' } }),
        prisma.appointment.count({ where: { aiUrgency: 'High' } }),
        prisma.notificationLog.count({ where: { status: 'FAILED' } }),
        prisma.notificationLog.findMany({
          take: 15,
          orderBy: { createdAt: 'desc' },
        }),
      ]);

      return res.json({
        metrics: {
          totalAppointments,
          confirmedAppointments,
          completedAppointments,
          cancelledAppointments,
          totalDoctors,
          totalPatients,
          urgentCasesCount,
          failedNotificationsCount,
        },
        recentNotifications,
      });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  }

  /**
   * Get all notification logs
   */
  public static async getNotifications(req: Request, res: Response) {
    try {
      const { status } = req.query;
      const whereClause: any = {};
      if (status && typeof status === 'string' && status !== 'ALL') {
        whereClause.status = status;
      }

      const notifications = await prisma.notificationLog.findMany({
        where: whereClause,
        orderBy: { createdAt: 'desc' },
        take: 50,
      });

      return res.json({ notifications });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  }

  /**
   * Retry a specific failed notification
   */
  public static async retryNotification(req: Request, res: Response) {
    try {
      const { id } = req.params;
      const notif = await prisma.notificationLog.findUnique({ where: { id } });

      if (!notif) {
        return res.status(404).json({ error: 'Notification not found' });
      }

      const result = await EmailService.sendEmail({
        to: notif.recipientEmail,
        recipientRole: notif.recipientRole as any,
        type: notif.type as any,
        subject: notif.subject,
        html: notif.body,
      });

      if (result.success) {
        await prisma.notificationLog.update({
          where: { id },
          data: { status: 'SENT', sentAt: new Date() },
        });
      }

      return res.json({
        message: result.success ? 'Notification resent successfully' : 'Retry attempted but failed',
        result,
      });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  }
}
