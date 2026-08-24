export type Role = 'PATIENT' | 'DOCTOR' | 'ADMIN';

export type AppointmentStatus =
  | 'CONFIRMED'
  | 'COMPLETED'
  | 'CANCELLED_BY_PATIENT'
  | 'CANCELLED_BY_DOCTOR_LEAVE'
  | 'RESCHEDULED';

export type UrgencyLevel = 'Low' | 'Medium' | 'High';

export interface User {
  id: string;
  email: string;
  fullName: string;
  phone?: string;
  role: Role;
  doctorProfile?: DoctorProfile;
}

export interface DoctorProfile {
  id: string;
  userId: string;
  user: {
    id: string;
    fullName: string;
    email: string;
    phone?: string;
  };
  specialization: string;
  bio?: string;
  experienceYears: number;
  consultationFee: number;
  workingDays: string; // JSON string
  startTime: string;
  endTime: string;
  slotDurationMinutes: number;
  isActive: boolean;
  leaves?: DoctorLeave[];
}

export interface DoctorLeave {
  id: string;
  doctorId: string;
  doctor?: DoctorProfile;
  startDate: string;
  endDate: string;
  reason?: string;
  status: 'APPROVED' | 'PENDING' | 'CANCELLED';
  createdAt: string;
}

export interface PrescriptionItem {
  id: string;
  prescriptionId: string;
  medicineName: string;
  dosage: string;
  frequency: string;
  durationDays: number;
  instructions?: string;
  reminders?: MedicationReminderLog[];
}

export interface Prescription {
  id: string;
  appointmentId: string;
  clinicalDiagnosis?: string;
  notes?: string;
  createdAt: string;
  items: PrescriptionItem[];
}

export interface Appointment {
  id: string;
  patientId: string;
  patient: {
    id: string;
    fullName: string;
    email: string;
    phone?: string;
  };
  doctorId: string;
  doctor: DoctorProfile;
  startTime: string;
  endTime: string;
  status: AppointmentStatus;
  symptoms: string;
  aiUrgency?: UrgencyLevel;
  aiChiefComplaint?: string;
  aiSuggestedQuestions?: string; // JSON string
  aiPreVisitRaw?: string;
  clinicalNotes?: string;
  aiPatientSummary?: string;
  aiFollowUpSteps?: string;
  googleCalendarEventId?: string;
  googleCalendarLink?: string;
  cancellationReason?: string;
  createdAt: string;
  prescription?: Prescription;
}

export interface MedicationReminderLog {
  id: string;
  prescriptionItemId: string;
  prescriptionItem?: PrescriptionItem & {
    prescription?: Prescription & {
      appointment?: Appointment;
    };
  };
  patientId: string;
  scheduledTime: string;
  sentAt?: string;
  status: 'PENDING' | 'SENT' | 'FAILED' | 'SKIPPED';
  retryCount: number;
}

export interface NotificationLog {
  id: string;
  recipientEmail: string;
  recipientRole: string;
  type: string;
  subject: string;
  body: string;
  status: 'PENDING' | 'SENT' | 'FAILED';
  retryCount: number;
  errorDetails?: string;
  createdAt: string;
  sentAt?: string;
}

export interface SystemMetrics {
  totalAppointments: number;
  confirmedAppointments: number;
  completedAppointments: number;
  cancelledAppointments: number;
  totalDoctors: number;
  totalPatients: number;
  urgentCasesCount: number;
  failedNotificationsCount: number;
}
