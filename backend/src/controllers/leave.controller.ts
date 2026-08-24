import { Response } from 'express';
import { prisma } from '../prisma';
import { LeaveService } from '../services/leave.service';
import { AuthenticatedRequest } from '../middleware/auth.middleware';

export class LeaveController {
  /**
   * Apply leave for a doctor (Doctor or Admin)
   */
  public static async applyLeave(req: AuthenticatedRequest, res: Response) {
    try {
      let { doctorId, startDate, endDate, reason } = req.body;

      // If called by DOCTOR, doctorId is inferred
      if (req.user!.role === 'DOCTOR') {
        doctorId = req.user!.doctorId;
        if (!doctorId) {
          const profile = await prisma.doctorProfile.findUnique({
            where: { userId: req.user!.id },
          });
          if (!profile) return res.status(403).json({ error: 'Doctor profile not found' });
          doctorId = profile.id;
        }
      }

      if (!doctorId || !startDate || !endDate) {
        return res.status(400).json({ error: 'doctorId, startDate, and endDate are required' });
      }

      const start = new Date(startDate);
      const end = new Date(endDate);

      if (end < start) {
        return res.status(400).json({ error: 'End date cannot be before start date' });
      }

      const result = await LeaveService.applyDoctorLeave({
        doctorId,
        startDate: start,
        endDate: end,
        reason,
      });

      return res.status(201).json({
        message: `Leave applied successfully. ${result.affectedAppointmentsCount} existing appointment(s) were automatically cancelled and patients notified.`,
        leave: result.leave,
        affectedAppointmentsCount: result.affectedAppointmentsCount,
        affectedAppointments: result.affectedAppointments,
      });
    } catch (err: any) {
      console.error('Apply leave error:', err);
      return res.status(500).json({ error: err.message });
    }
  }

  /**
   * List leaves for a doctor or all leaves
   */
  public static async listLeaves(req: AuthenticatedRequest, res: Response) {
    try {
      const { doctorId } = req.query;
      const whereClause: any = {};

      if (req.user!.role === 'DOCTOR') {
        whereClause.doctorId = req.user!.doctorId;
      } else if (doctorId && typeof doctorId === 'string') {
        whereClause.doctorId = doctorId;
      }

      const leaves = await prisma.doctorLeave.findMany({
        where: whereClause,
        include: {
          doctor: { include: { user: { select: { fullName: true, email: true } } } },
        },
        orderBy: { startDate: 'desc' },
      });

      return res.json({ leaves });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  }

  /**
   * Delete / Cancel a leave
   */
  public static async cancelLeave(req: AuthenticatedRequest, res: Response) {
    try {
      const { id } = req.params;

      const leave = await prisma.doctorLeave.findUnique({
        where: { id },
        include: { doctor: true },
      });

      if (!leave) {
        return res.status(404).json({ error: 'Leave record not found' });
      }

      if (req.user!.role === 'DOCTOR' && leave.doctor.userId !== req.user!.id) {
        return res.status(403).json({ error: 'Cannot cancel leave for another doctor' });
      }

      await prisma.doctorLeave.delete({ where: { id } });

      return res.json({ message: 'Leave cancelled successfully' });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  }
}
