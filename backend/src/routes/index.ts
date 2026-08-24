import { Router } from 'express';
import { AuthController } from '../controllers/auth.controller';
import { DoctorController } from '../controllers/doctor.controller';
import { AppointmentController } from '../controllers/appointment.controller';
import { LeaveController } from '../controllers/leave.controller';
import { PrescriptionController } from '../controllers/prescription.controller';
import { AdminController } from '../controllers/admin.controller';
import { AIController } from '../controllers/ai.controller';
import { authenticateToken, requireRoles } from '../middleware/auth.middleware';

const router = Router();

// --- Auth Routes ---
router.post('/auth/register', AuthController.register);
router.post('/auth/login', AuthController.login);
router.get('/auth/me', authenticateToken as any, AuthController.getMe as any);
router.get('/auth/demo-accounts', AuthController.getDemoAccounts);

// --- Public Doctor Search & Info ---
router.get('/doctors', DoctorController.listDoctors);
router.get('/doctors/specializations', DoctorController.getSpecializations);
router.get('/doctors/:id', DoctorController.getDoctorById);
router.get('/doctors/:id/slots', authenticateToken as any, DoctorController.getAvailableSlots as any);
router.put('/doctors/profile', authenticateToken as any, requireRoles(['DOCTOR']) as any, DoctorController.updateProfile as any);

// --- Slot Hold & Booking ---
router.post('/slots/hold', authenticateToken as any, requireRoles(['PATIENT']) as any, AppointmentController.holdSlot as any);
router.post('/slots/release', authenticateToken as any, AppointmentController.releaseHold as any);
router.post('/appointments/book', authenticateToken as any, requireRoles(['PATIENT']) as any, AppointmentController.bookAppointment as any);

// --- Appointments Management ---
router.get('/appointments/patient', authenticateToken as any, requireRoles(['PATIENT']) as any, AppointmentController.getPatientAppointments as any);
router.get('/appointments/doctor', authenticateToken as any, requireRoles(['DOCTOR', 'ADMIN']) as any, AppointmentController.getDoctorAppointments as any);
router.get('/appointments/:id', authenticateToken as any, AppointmentController.getAppointmentById as any);
router.post('/appointments/:id/post-visit', authenticateToken as any, requireRoles(['DOCTOR', 'ADMIN']) as any, AppointmentController.submitPostVisit as any);
router.post('/appointments/:id/cancel', authenticateToken as any, AppointmentController.cancelAppointment as any);
router.get('/appointments/:id/ics', authenticateToken as any, AppointmentController.downloadIcs as any);

// --- Doctor Leave Management ---
router.post('/leaves', authenticateToken as any, requireRoles(['DOCTOR', 'ADMIN']) as any, LeaveController.applyLeave as any);
router.get('/leaves', authenticateToken as any, LeaveController.listLeaves as any);
router.delete('/leaves/:id', authenticateToken as any, requireRoles(['DOCTOR', 'ADMIN']) as any, LeaveController.cancelLeave as any);

// --- Prescriptions & Medication Reminders ---
router.get('/prescriptions/my', authenticateToken as any, requireRoles(['PATIENT']) as any, PrescriptionController.getPatientPrescriptions as any);
router.post('/reminders/trigger-worker', authenticateToken as any, requireRoles(['ADMIN']) as any, PrescriptionController.triggerReminderWorker as any);

// --- Admin Endpoints ---
router.post('/admin/doctors', authenticateToken as any, requireRoles(['ADMIN']) as any, AdminController.createDoctor);
router.put('/admin/doctors/:id', authenticateToken as any, requireRoles(['ADMIN']) as any, AdminController.updateDoctor);
router.get('/admin/metrics', authenticateToken as any, requireRoles(['ADMIN']) as any, AdminController.getSystemMetrics);
router.get('/admin/notifications', authenticateToken as any, requireRoles(['ADMIN']) as any, AdminController.getNotifications);
router.post('/admin/notifications/:id/retry', authenticateToken as any, requireRoles(['ADMIN']) as any, AdminController.retryNotification);

// --- AI Direct Preview ---
router.post('/ai/pre-visit-preview', AIController.previewPreVisit);
router.post('/ai/post-visit-preview', AIController.previewPostVisit);

export default router;
