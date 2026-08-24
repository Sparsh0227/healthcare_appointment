import { Request, Response } from 'express';
import { prisma } from '../prisma';
import { BookingService } from '../services/booking.service';
import { AuthenticatedRequest } from '../middleware/auth.middleware';

export class DoctorController {
  /**
   * Search and list all active doctors
   */
  public static async listDoctors(req: Request, res: Response) {
    try {
      const { specialization, search } = req.query;

      const whereClause: any = {
        isActive: true,
      };

      if (specialization && typeof specialization === 'string' && specialization !== 'All') {
        whereClause.specialization = {
          contains: specialization,
        };
      }

      if (search && typeof search === 'string') {
        whereClause.OR = [
          { user: { fullName: { contains: search } } },
          { specialization: { contains: search } },
          { bio: { contains: search } },
        ];
      }

      const doctors = await prisma.doctorProfile.findMany({
        where: whereClause,
        include: {
          user: {
            select: {
              id: true,
              fullName: true,
              email: true,
              phone: true,
            },
          },
          leaves: {
            where: {
              status: 'APPROVED',
              endDate: { gte: new Date() },
            },
          },
        },
        orderBy: { experienceYears: 'desc' },
      });

      return res.json({ doctors });
    } catch (err: any) {
      console.error('List doctors error:', err);
      return res.status(500).json({ error: err.message });
    }
  }

  /**
   * Get single doctor by ID
   */
  public static async getDoctorById(req: Request, res: Response) {
    try {
      const { id } = req.params;

      const doctor = await prisma.doctorProfile.findUnique({
        where: { id },
        include: {
          user: {
            select: {
              id: true,
              fullName: true,
              email: true,
              phone: true,
            },
          },
          leaves: {
            where: {
              status: 'APPROVED',
            },
          },
        },
      });

      if (!doctor) {
        return res.status(404).json({ error: 'Doctor profile not found' });
      }

      return res.json({ doctor });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  }

  /**
   * Fetch available slots for a doctor on a specific date
   */
  public static async getAvailableSlots(req: AuthenticatedRequest, res: Response) {
    try {
      const { id } = req.params;
      const { date } = req.query;

      if (!date || typeof date !== 'string') {
        return res.status(400).json({ error: 'Valid date query parameter (YYYY-MM-DD) is required.' });
      }

      const patientId = req.user?.id;
      const result = await BookingService.getAvailableSlots(id, date, patientId);

      return res.json(result);
    } catch (err: any) {
      console.error('Get available slots error:', err);
      return res.status(500).json({ error: err.message });
    }
  }

  /**
   * Get doctor's unique specializations list
   */
  public static async getSpecializations(req: Request, res: Response) {
    try {
      const doctors = await prisma.doctorProfile.findMany({
        where: { isActive: true },
        select: { specialization: true },
        distinct: ['specialization'],
      });

      const specializations = doctors.map(d => d.specialization);
      return res.json({ specializations });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  }

  /**
   * Update doctor's own profile / settings
   */
  public static async updateProfile(req: AuthenticatedRequest, res: Response) {
    try {
      const doctorId = req.user?.doctorId;
      if (!doctorId) {
        return res.status(403).json({ error: 'Only doctors can update doctor profile' });
      }

      const { bio, specialization, experienceYears, consultationFee, workingDays, startTime, endTime, slotDurationMinutes } = req.body;

      const updated = await prisma.doctorProfile.update({
        where: { id: doctorId },
        data: {
          bio,
          specialization,
          experienceYears: experienceYears ? parseInt(experienceYears, 10) : undefined,
          consultationFee: consultationFee ? parseFloat(consultationFee) : undefined,
          workingDays: workingDays ? (Array.isArray(workingDays) ? JSON.stringify(workingDays) : workingDays) : undefined,
          startTime,
          endTime,
          slotDurationMinutes: slotDurationMinutes ? parseInt(slotDurationMinutes, 10) : undefined,
        },
      });

      return res.json({ message: 'Profile updated successfully', doctor: updated });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  }
}
