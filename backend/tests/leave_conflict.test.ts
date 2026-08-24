import { PrismaClient } from '@prisma/client';
import { BookingService } from '../src/services/booking.service';
import { LeaveService } from '../src/services/leave.service';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

describe('Doctor Leave Management & Conflict Resolution Cascade', () => {
  let testDoctor: any;
  let testPatient: any;
  let targetSlotStart: Date;
  let targetSlotEnd: Date;
  let bookedAppointment: any;

  beforeAll(async () => {
    const pwd = await bcrypt.hash('TestPwd123!', 10);

    const docUser = await prisma.user.create({
      data: {
        email: `doc.leave.${Date.now()}@caresync.health`,
        passwordHash: pwd,
        fullName: 'Dr. Leave Tester',
        role: 'DOCTOR',
        doctorProfile: {
          create: {
            specialization: 'Pediatrics',
            workingDays: JSON.stringify(['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY']),
            startTime: '08:00',
            endTime: '18:00',
            slotDurationMinutes: 30,
          },
        },
      },
      include: { doctorProfile: true },
    });
    testDoctor = docUser.doctorProfile!;

    testPatient = await prisma.user.create({
      data: {
        email: `patient.leave.${Date.now()}@test.com`,
        passwordHash: pwd,
        fullName: 'Affected Patient',
        role: 'PATIENT',
      },
    });

    targetSlotStart = new Date();
    targetSlotStart.setDate(targetSlotStart.getDate() + 5);
    targetSlotStart.setHours(11, 0, 0, 0);

    targetSlotEnd = new Date(targetSlotStart);
    targetSlotEnd.setMinutes(targetSlotEnd.getMinutes() + 30);

    // Book an appointment for this slot
    const res = await BookingService.bookAppointment({
      doctorId: testDoctor.id,
      patientId: testPatient.id,
      slotStartTime: targetSlotStart,
      slotEndTime: targetSlotEnd,
      symptoms: 'Child has low grade fever and runny nose.',
    });
    bookedAppointment = res.appointment;
  });

  afterAll(async () => {
    await prisma.notificationLog.deleteMany({ where: { recipientEmail: testPatient.email } });
    await prisma.appointment.deleteMany({ where: { doctorId: testDoctor.id } });
    await prisma.doctorLeave.deleteMany({ where: { doctorId: testDoctor.id } });
    await prisma.doctorProfile.deleteMany({ where: { id: testDoctor.id } });
    await prisma.user.deleteMany({
      where: { id: { in: [testDoctor.userId, testPatient.id] } },
    });
    await prisma.$disconnect();
  });

  it('should automatically cancel conflicting appointments and record leave alert notifications when doctor is marked on leave', async () => {
    expect(bookedAppointment).toBeDefined();
    expect(bookedAppointment.status).toBe('CONFIRMED');

    // Doctor applies for leave covering this appointment's date
    const leaveStartDate = new Date(targetSlotStart);
    leaveStartDate.setHours(0, 0, 0, 0);

    const leaveEndDate = new Date(targetSlotStart);
    leaveEndDate.setHours(23, 59, 59, 999);

    const leaveResult = await LeaveService.applyDoctorLeave({
      doctorId: testDoctor.id,
      startDate: leaveStartDate,
      endDate: leaveEndDate,
      reason: 'Emergency Medical Seminar',
    });

    expect(leaveResult.affectedAppointmentsCount).toBeGreaterThanOrEqual(1);

    // Verify appointment status updated to CANCELLED_BY_DOCTOR_LEAVE
    const updatedApp = await prisma.appointment.findUnique({
      where: { id: bookedAppointment.id },
    });

    expect(updatedApp?.status).toBe('CANCELLED_BY_DOCTOR_LEAVE');
    expect(updatedApp?.cancellationReason).toContain('Emergency Medical Seminar');

    // Verify notification log was created for patient
    const notification = await prisma.notificationLog.findFirst({
      where: {
        recipientEmail: testPatient.email,
        type: 'DOCTOR_LEAVE_ALERT',
      },
    });

    expect(notification).toBeDefined();
    expect(notification?.subject).toContain('URGENT: Appointment Cancelled');
  });
});
