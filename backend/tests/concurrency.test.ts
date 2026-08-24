import { PrismaClient } from '@prisma/client';
import { BookingService } from '../src/services/booking.service';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

describe('Double-Booking Prevention & Concurrency Safe Slot Holds', () => {
  let testDoctor: any;
  let patientA: any;
  let patientB: any;
  let patientC: any;

  beforeAll(async () => {
    // Create test doctor and test patients
    const pwd = await bcrypt.hash('TestPwd123!', 10);

    const docUser = await prisma.user.create({
      data: {
        email: `test.doc.${Date.now()}@caresync.health`,
        passwordHash: pwd,
        fullName: 'Dr. Test Concurrency',
        role: 'DOCTOR',
        doctorProfile: {
          create: {
            specialization: 'Cardiology',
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

    patientA = await prisma.user.create({
      data: {
        email: `patient.a.${Date.now()}@test.com`,
        passwordHash: pwd,
        fullName: 'Patient Alpha',
        role: 'PATIENT',
      },
    });

    patientB = await prisma.user.create({
      data: {
        email: `patient.b.${Date.now()}@test.com`,
        passwordHash: pwd,
        fullName: 'Patient Beta',
        role: 'PATIENT',
      },
    });

    patientC = await prisma.user.create({
      data: {
        email: `patient.c.${Date.now()}@test.com`,
        passwordHash: pwd,
        fullName: 'Patient Charlie',
        role: 'PATIENT',
      },
    });
  });

  afterAll(async () => {
    // Cleanup test data
    await prisma.appointment.deleteMany({ where: { doctorId: testDoctor.id } });
    await prisma.slotHold.deleteMany({ where: { doctorId: testDoctor.id } });
    await prisma.doctorProfile.deleteMany({ where: { id: testDoctor.id } });
    await prisma.user.deleteMany({
      where: { id: { in: [testDoctor.userId, patientA.id, patientB.id, patientC.id] } },
    });
    await prisma.$disconnect();
  });

  it('should safely allow Patient A to hold a slot and reject Patient B from holding the same slot', async () => {
    const slotStart = new Date();
    slotStart.setDate(slotStart.getDate() + 3);
    slotStart.setHours(10, 0, 0, 0);

    const slotEnd = new Date(slotStart);
    slotEnd.setMinutes(slotEnd.getMinutes() + 30);

    // Patient A holds slot
    const holdA = await BookingService.holdSlot(testDoctor.id, patientA.id, slotStart, slotEnd);
    expect(holdA.success).toBe(true);
    expect(holdA.holdId).toBeDefined();

    // Patient B attempts to hold the identical slot
    const holdB = await BookingService.holdSlot(testDoctor.id, patientB.id, slotStart, slotEnd);
    expect(holdB.success).toBe(false);
    expect(holdB.message).toContain('currently being held by another patient');
  });

  it('should safely prevent double-booking when multiple patients attempt simultaneous booking on the same slot', async () => {
    const slotStart = new Date();
    slotStart.setDate(slotStart.getDate() + 4);
    slotStart.setHours(14, 0, 0, 0);

    const slotEnd = new Date(slotStart);
    slotEnd.setMinutes(slotEnd.getMinutes() + 30);

    // Run 3 simultaneous booking attempts in parallel using Promise.all
    const bookingPromises = [
      BookingService.bookAppointment({
        doctorId: testDoctor.id,
        patientId: patientA.id,
        slotStartTime: slotStart,
        slotEndTime: slotEnd,
        symptoms: 'Patient A: Chest pain and mild dizziness',
      }),
      BookingService.bookAppointment({
        doctorId: testDoctor.id,
        patientId: patientB.id,
        slotStartTime: slotStart,
        slotEndTime: slotEnd,
        symptoms: 'Patient B: Routine checkup',
      }),
      BookingService.bookAppointment({
        doctorId: testDoctor.id,
        patientId: patientC.id,
        slotStartTime: slotStart,
        slotEndTime: slotEnd,
        symptoms: 'Patient C: Headache and nausea',
      }),
    ];

    const results = await Promise.all(bookingPromises);

    const successfulBookings = results.filter((r) => r.success);
    const failedBookings = results.filter((r) => !r.success);

    // Exactly 1 booking MUST succeed and exactly 2 MUST fail due to concurrency lock
    expect(successfulBookings.length).toBe(1);
    expect(failedBookings.length).toBe(2);

    // Verify DB state has exactly 1 confirmed appointment for that time window
    const confirmedCount = await prisma.appointment.count({
      where: {
        doctorId: testDoctor.id,
        startTime: slotStart,
        endTime: slotEnd,
        status: 'CONFIRMED',
      },
    });
    expect(confirmedCount).toBe(1);
  });
});
