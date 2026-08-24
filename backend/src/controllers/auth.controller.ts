import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { prisma } from '../prisma';
import { ENV } from '../config/env';
import { AuthenticatedRequest } from '../middleware/auth.middleware';

export class AuthController {
  public static async register(req: Request, res: Response) {
    try {
      const { email, password, fullName, phone, role } = req.body;

      if (!email || !password || !fullName) {
        return res.status(400).json({ error: 'Email, password, and full name are required.' });
      }

      const existing = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
      if (existing) {
        return res.status(400).json({ error: 'User with this email already exists.' });
      }

      const passwordHash = await bcrypt.hash(password, 10);
      const userRole = role && ['PATIENT', 'DOCTOR', 'ADMIN'].includes(role) ? role : 'PATIENT';

      const user = await prisma.user.create({
        data: {
          email: email.toLowerCase(),
          passwordHash,
          fullName,
          phone,
          role: userRole,
        },
      });

      // If user is a DOCTOR, automatically generate a DoctorProfile
      if (userRole === 'DOCTOR') {
        await prisma.doctorProfile.create({
          data: {
            userId: user.id,
            specialization: req.body.specialization || 'General Medicine',
            bio: req.body.bio || 'Experienced medical professional dedicated to patient care.',
            experienceYears: req.body.experienceYears || 5,
            consultationFee: req.body.consultationFee || 50,
            startTime: req.body.startTime || '09:00',
            endTime: req.body.endTime || '17:00',
            slotDurationMinutes: req.body.slotDurationMinutes || 30,
          },
        });
      }

      const token = jwt.sign(
        { id: user.id, email: user.email, role: user.role },
        ENV.JWT_SECRET,
        { expiresIn: '7d' }
      );

      return res.status(201).json({
        message: 'Account created successfully',
        token,
        user: {
          id: user.id,
          email: user.email,
          fullName: user.fullName,
          role: user.role,
        },
      });
    } catch (err: any) {
      console.error('Register error:', err);
      return res.status(500).json({ error: err.message || 'Internal server error during registration.' });
    }
  }

  public static async login(req: Request, res: Response) {
    try {
      const { email, password } = req.body;

      if (!email || !password) {
        return res.status(400).json({ error: 'Email and password are required.' });
      }

      const user = await prisma.user.findUnique({
        where: { email: email.toLowerCase() },
        include: { doctorProfile: true },
      });

      if (!user) {
        return res.status(401).json({ error: 'Invalid email or password.' });
      }

      const isMatch = await bcrypt.compare(password, user.passwordHash);
      if (!isMatch) {
        return res.status(401).json({ error: 'Invalid email or password.' });
      }

      const token = jwt.sign(
        { id: user.id, email: user.email, role: user.role },
        ENV.JWT_SECRET,
        { expiresIn: '7d' }
      );

      return res.json({
        message: 'Login successful',
        token,
        user: {
          id: user.id,
          email: user.email,
          fullName: user.fullName,
          role: user.role,
          phone: user.phone,
          doctorProfile: user.doctorProfile,
        },
      });
    } catch (err: any) {
      console.error('Login error:', err);
      return res.status(500).json({ error: 'Internal server error during login.' });
    }
  }

  public static async getMe(req: AuthenticatedRequest, res: Response) {
    try {
      const user = await prisma.user.findUnique({
        where: { id: req.user!.id },
        select: {
          id: true,
          email: true,
          fullName: true,
          phone: true,
          role: true,
          doctorProfile: true,
          createdAt: true,
        },
      });

      if (!user) {
        return res.status(404).json({ error: 'User not found' });
      }

      return res.json({ user });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  }

  public static async getDemoAccounts(req: Request, res: Response) {
    return res.json({
      admin: { email: 'admin@caresync.health', password: 'Password123!', role: 'ADMIN', name: 'Dr. Sarah Connor (Clinic Admin)' },
      doctor: { email: 'dr.smith@caresync.health', password: 'Password123!', role: 'DOCTOR', name: 'Dr. John Smith (Cardiology)' },
      doctor2: { email: 'dr.patel@caresync.health', password: 'Password123!', role: 'DOCTOR', name: 'Dr. Priya Patel (Dermatology)' },
      patient: { email: 'patient.alice@gmail.com', password: 'Password123!', role: 'PATIENT', name: 'Alice Johnson' },
      patient2: { email: 'patient.bob@gmail.com', password: 'Password123!', role: 'PATIENT', name: 'Bob Williams' },
    });
  }
}
