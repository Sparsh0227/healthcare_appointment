import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Starting Database Seeding...');

  // Clean existing records in reverse order
  await prisma.medicationReminderLog.deleteMany();
  await prisma.prescriptionItem.deleteMany();
  await prisma.prescription.deleteMany();
  await prisma.appointment.deleteMany();
  await prisma.slotHold.deleteMany();
  await prisma.doctorLeave.deleteMany();
  await prisma.doctorProfile.deleteMany();
  await prisma.notificationLog.deleteMany();
  await prisma.user.deleteMany();

  const defaultPasswordHash = await bcrypt.hash('Password123!', 10);

  // 1. Create Admin User
  const adminUser = await prisma.user.create({
    data: {
      email: 'admin@caresync.health',
      passwordHash: defaultPasswordHash,
      fullName: 'Dr. Sarah Connor',
      phone: '+1 (555) 019-2831',
      role: 'ADMIN',
    },
  });
  console.log('✅ Created Admin user:', adminUser.email);

  // 2. Create Doctors
  const doctorsData = [
    {
      email: 'dr.smith@caresync.health',
      fullName: 'Dr. John Smith, MD',
      phone: '+1 (555) 234-5678',
      specialization: 'Cardiology',
      bio: 'Board-certified cardiologist with over 14 years of experience in cardiovascular medicine, arrhythmias, and hypertension management.',
      experienceYears: 14,
      consultationFee: 120.0,
      workingDays: JSON.stringify(['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY']),
      startTime: '09:00',
      endTime: '17:00',
      slotDurationMinutes: 30,
    },
    {
      email: 'dr.patel@caresync.health',
      fullName: 'Dr. Priya Patel, MD',
      phone: '+1 (555) 345-6789',
      specialization: 'Dermatology',
      bio: 'Specialist in clinical and cosmetic dermatology, acne treatments, skin cancer screenings, and eczema care.',
      experienceYears: 9,
      consultationFee: 95.0,
      workingDays: JSON.stringify(['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY']),
      startTime: '10:00',
      endTime: '18:00',
      slotDurationMinutes: 30,
    },
    {
      email: 'dr.chen@caresync.health',
      fullName: 'Dr. Michael Chen, MD',
      phone: '+1 (555) 456-7890',
      specialization: 'Pediatrics',
      bio: 'Dedicated pediatrician offering comprehensive pediatric care, newborn care, developmental screenings, and vaccinations.',
      experienceYears: 11,
      consultationFee: 85.0,
      workingDays: JSON.stringify(['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY']),
      startTime: '08:30',
      endTime: '16:30',
      slotDurationMinutes: 30,
    },
    {
      email: 'dr.williams@caresync.health',
      fullName: 'Dr. Emily Williams, MD',
      phone: '+1 (555) 567-8901',
      specialization: 'General Medicine',
      bio: 'Primary care physician focusing on preventative medicine, chronic condition management, and routine health evaluations.',
      experienceYears: 7,
      consultationFee: 75.0,
      workingDays: JSON.stringify(['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY']),
      startTime: '09:00',
      endTime: '17:00',
      slotDurationMinutes: 30,
    },
    {
      email: 'dr.alvarez@caresync.health',
      fullName: 'Dr. Sofia Alvarez, MD',
      phone: '+1 (555) 678-9012',
      specialization: 'Neurology',
      bio: 'Neurologist specializing in headache disorders, migraines, nerve health, and balance evaluation.',
      experienceYears: 16,
      consultationFee: 140.0,
      workingDays: JSON.stringify(['TUESDAY', 'WEDNESDAY', 'THURSDAY']),
      startTime: '10:00',
      endTime: '16:00',
      slotDurationMinutes: 45,
    },
  ];

  const createdDoctors: any[] = [];
  for (const doc of doctorsData) {
    const user = await prisma.user.create({
      data: {
        email: doc.email,
        passwordHash: defaultPasswordHash,
        fullName: doc.fullName,
        phone: doc.phone,
        role: 'DOCTOR',
        doctorProfile: {
          create: {
            specialization: doc.specialization,
            bio: doc.bio,
            experienceYears: doc.experienceYears,
            consultationFee: doc.consultationFee,
            workingDays: doc.workingDays,
            startTime: doc.startTime,
            endTime: doc.endTime,
            slotDurationMinutes: doc.slotDurationMinutes,
          },
        },
      },
      include: { doctorProfile: true },
    });
    createdDoctors.push(user.doctorProfile);
    console.log(`✅ Created Doctor: ${doc.fullName} (${doc.specialization})`);
  }

  // 3. Create Patients
  const patientsData = [
    {
      email: 'patient.alice@gmail.com',
      fullName: 'Alice Johnson',
      phone: '+1 (555) 789-0123',
    },
    {
      email: 'patient.bob@gmail.com',
      fullName: 'Bob Williams',
      phone: '+1 (555) 890-1234',
    },
    {
      email: 'patient.charlie@gmail.com',
      fullName: 'Charlie Davis',
      phone: '+1 (555) 901-2345',
    },
  ];

  const createdPatients: any[] = [];
  for (const p of patientsData) {
    const user = await prisma.user.create({
      data: {
        email: p.email,
        passwordHash: defaultPasswordHash,
        fullName: p.fullName,
        phone: p.phone,
        role: 'PATIENT',
      },
    });
    createdPatients.push(user);
    console.log(`✅ Created Patient: ${p.fullName} (${p.email})`);
  }

  // 4. Create Sample Appointments
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(10, 0, 0, 0);

  const tomorrowEnd = new Date(tomorrow);
  tomorrowEnd.setMinutes(tomorrowEnd.getMinutes() + 30);

  const app1 = await prisma.appointment.create({
    data: {
      patientId: createdPatients[0].id,
      doctorId: createdDoctors[0].id,
      startTime: tomorrow,
      endTime: tomorrowEnd,
      status: 'CONFIRMED',
      symptoms: 'Experiencing sudden chest tightness and palpitations after light jogging. Mild shortness of breath.',
      aiUrgency: 'High',
      aiChiefComplaint: 'Exertional chest tightness with palpitations',
      aiSuggestedQuestions: JSON.stringify([
        'How long does the chest tightness last after stopping activity?',
        'Is there any radiation of pain to your left arm, neck, or jaw?',
        'Do you have a personal or family history of heart disease or hypertension?'
      ]),
      aiPreVisitRaw: 'High urgency triage: Cardiorespiratory symptoms require immediate clinical assessment.',
    },
  });
  console.log('✅ Created sample appointment with AI Pre-visit Triage');

  // Past Completed Appointment with Prescription and Reminders
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 2);
  yesterday.setHours(14, 0, 0, 0);
  const yesterdayEnd = new Date(yesterday);
  yesterdayEnd.setMinutes(yesterdayEnd.getMinutes() + 30);

  const pastApp = await prisma.appointment.create({
    data: {
      patientId: createdPatients[1].id,
      doctorId: createdDoctors[1].id,
      startTime: yesterday,
      endTime: yesterdayEnd,
      status: 'COMPLETED',
      symptoms: 'Dry itchy red patches on elbows and neck for the past 3 weeks.',
      aiUrgency: 'Medium',
      aiChiefComplaint: 'Subacute erythematous pruritic dermatitis',
      aiSuggestedQuestions: JSON.stringify([
        'Have you switched soaps, detergents, or skincare products recently?',
        'Does hot water or stress exacerbate the itching?',
        'Is there any personal or family history of asthma or eczema?'
      ]),
      clinicalNotes: 'Patient presents with mild atopic dermatitis. Prescribed topical hydrocortisone cream and oral antihistamine. Advised gentle fragrance-free moisturizers.',
      aiPatientSummary: 'You have mild eczema (atopic dermatitis), which causes dry, sensitive skin that becomes itchy. Applying your soothing cream and taking the allergy tablet will calm the irritation.',
      aiFollowUpSteps: '• Apply hydrocortisone cream thinly twice daily after bathing.\n• Take Cetirizine 10mg once daily at bedtime if itching persists.\n• Use gentle, fragrance-free lotion within 3 minutes of showering.\n• Schedule a follow-up visit in 2 weeks if the rash does not improve.',
      prescription: {
        create: {
          clinicalDiagnosis: 'Atopic Dermatitis (Mild Eczema)',
          notes: 'Avoid harsh chemical soaps; apply moisturizer generously.',
          items: {
            create: [
              {
                medicineName: 'Hydrocortisone 1% Cream',
                dosage: 'Apply thin layer',
                frequency: 'TWICE_DAILY',
                durationDays: 7,
                instructions: 'Apply to affected areas morning and evening after washing.',
              },
              {
                medicineName: 'Cetirizine 10mg',
                dosage: '1 tablet',
                frequency: 'ONCE_DAILY',
                durationDays: 5,
                instructions: 'Take 1 tablet at bedtime with water.',
              },
            ],
          },
        },
      },
    },
  });
  console.log('✅ Created past completed appointment with full AI summary & prescription');

  console.log('🎉 Seeding completed successfully!');
}

main()
  .catch((e) => {
    console.error('❌ Seeding failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
