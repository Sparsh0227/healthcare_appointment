# CareSync: Healthcare Appointment & Follow-up Manager

> A production-grade healthcare appointment platform featuring separate role-based portals for **Patients**, **Doctors**, and **Administrators**, AI-powered pre-visit triage and post-visit summaries, concurrency-safe booking with slot holds, automated leave conflict management, email notifications, medication reminders, and Google Calendar synchronization.

---

## 🌟 Key Features

1. **Role-Based Portals**:
   - **Patient Portal**: Search doctors by specialization, reserve slots with real-time countdown holds, submit intake symptoms with instant AI pre-triage, view prescriptions, and download calendar invites.
   - **Doctor Portal**: Chronological appointment queue with AI urgency badges (`High`, `Medium`, `Low`) & suggested diagnostic inquiries, interactive consultation notes submission, live AI patient summary generation, and leave management.
   - **Admin Portal**: Doctor profile management (specializations, working hours, slot duration, fees), metrics dashboard, leave conflict resolution center, and notification retry queue.
2. **Concurrency & Double-Booking Prevention**:
   - Atomic check-and-set transactions (`prisma.$transaction`) prevent race conditions under high simultaneous booking attempts.
   - 5-minute temporary slot hold mechanism with live UI countdown and automatic background expiration reapers.
3. **Doctor Leave Management & Conflict Resolution**:
   - Automatic detection of conflicting bookings upon leave application.
   - Atomic status transition to `CANCELLED_BY_DOCTOR_LEAVE` and automated patient email alerts with 1-click reschedule links.
4. **AI & LLM Integration (Graceful Resilience)**:
   - **Pre-Visit Analysis Prompt**: `"Analyse these symptoms and return: urgency level (Low / Medium / High), chief complaint, and three suggested questions for the doctor. Symptoms: <symptoms>"`
   - **Post-Visit Summary Prompt**: `"Convert these clinical notes into a patient-friendly summary with medication schedule and follow-up steps: <notes>"`
   - Resilient clinical heuristic fallback engine ensures zero breakage even without API keys or during LLM downtime.
5. **Background Automation & Notification Engine**:
   - `node-cron` workers for medication reminders based on prescription dosage frequency (`ONCE_DAILY`, `TWICE_DAILY`, `THRICE_DAILY`, `EVERY_8_HOURS`).
   - Exponential backoff email retry queue for failed deliveries.
   - 24-hour and 1-hour appointment reminder dispatchers.
6. **Google Calendar & Universal iCalendar**:
   - Google Calendar API OAuth 2.0 event creation, update on reschedule, and deletion on cancellation.
   - 1-click direct Google Calendar web links and RFC 5545 `.ics` downloads.

---

## 🛠️ Technology Stack

- **Backend**: Node.js, Express, TypeScript, Prisma ORM, SQLite / PostgreSQL, Nodemailer, Google APIs, `@google/generative-ai`, `ical-generator`, `node-cron`, Jest.
- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS, Lucide Icons, Date-fns, React Router 6.

---

## 🚀 Quick Setup Guide

### 1. Prerequisites
- Node.js (v18 or higher)
- npm or yarn

### 2. Backend Setup
```bash
cd backend
npm install
cp .env.example .env
npx prisma generate
npx prisma db push
npm run prisma:seed
npm run dev
```
The backend will start at `http://localhost:5000`.

### 3. Frontend Setup
```bash
cd frontend
npm install
npm run dev
```
The frontend will start at `http://localhost:5173`.

---

## 🔑 Demo Accounts (1-Click Login Enabled)

For instant evaluation, demo accounts are pre-seeded in the database and accessible via the top-right **Role Switcher** dropdown:

| Role | Email | Password | Name |
| :--- | :--- | :--- | :--- |
| **Admin** | `admin@caresync.health` | `Password123!` | Dr. Sarah Connor |
| **Doctor** | `dr.smith@caresync.health` | `Password123!` | Dr. John Smith (Cardiology) |
| **Doctor** | `dr.patel@caresync.health` | `Password123!` | Dr. Priya Patel (Dermatology) |
| **Patient** | `patient.alice@gmail.com` | `Password123!` | Alice Johnson |
| **Patient** | `patient.bob@gmail.com` | `Password123!` | Bob Williams |

---

## ⚙️ Environment Configuration (`.env.example`)

```env
PORT=5000
NODE_ENV=development
DATABASE_URL="file:./dev.db"
JWT_SECRET=your_super_secret_jwt_key
JWT_EXPIRES_IN=7d

# LLM API Keys (Optional - Intelligent fallback runs out of the box)
GEMINI_API_KEY=your_gemini_api_key_here
OPENAI_API_KEY=your_openai_api_key_here

# Email Service (Nodemailer / Ethereal / SendGrid)
SMTP_HOST=smtp.ethereal.email
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=
SMTP_PASS=
EMAIL_FROM="CareSync Health" <appointments@caresync.health>

# Google Calendar OAuth 2.0
GOOGLE_CLIENT_ID=your_google_client_id
GOOGLE_CLIENT_SECRET=your_google_client_secret
GOOGLE_REDIRECT_URI=http://localhost:5000/api/auth/google/callback
GOOGLE_REFRESH_TOKEN=your_google_refresh_token

FRONTEND_URL=http://localhost:5173
SLOT_HOLD_MINUTES=5
```

---

## 📅 Google Calendar API Setup (OAuth 2.0)

1. Navigate to the [Google Cloud Console](https://console.cloud.google.com/).
2. Create a new project named **CareSync Health**.
3. Enable the **Google Calendar API** under *APIs & Services > Library*.
4. Go to *APIs & Services > Credentials* and click **Create Credentials > OAuth client ID**.
5. Select **Web application**, add `http://localhost:5000/api/auth/google/callback` to Authorized redirect URIs.
6. Copy the **Client ID** and **Client Secret** into your backend `.env` file.
7. Generate a refresh token with `https://www.googleapis.com/auth/calendar.events` scope and add it as `GOOGLE_REFRESH_TOKEN`.
> *Note: Even without Google OAuth credentials configured, CareSync automatically generates direct 1-click Google Calendar web links and universal `.ics` download files.*

---

## 🧠 LLM Prompts & Fallback Design

### Pre-Visit Triage Prompt
```
Analyse these symptoms and return: urgency level (Low / Medium / High), chief complaint, and three suggested questions for the doctor. Symptoms: <symptoms>
```

### Post-Visit Summary Prompt
```
Convert these clinical notes into a patient-friendly summary with medication schedule and follow-up steps: <notes>
```

### Graceful Fallback Architecture
If the Gemini API key is not provided or if the API experiences network timeouts / rate limits:
- An internal clinical NLP heuristic engine assesses keyword urgency patterns (e.g. cardiac, respiratory, neurological triggers).
- Generates 3 intelligent diagnostic questions tailored to the reported symptoms.
- Converts clinical notes into friendly, plain-language patient summaries.
- System never crashes or fails user requests.

---

## 🗄️ Database Schema & Relational Model

```
User (id, email, passwordHash, fullName, phone, role, createdAt)
  ├── DoctorProfile (id, userId, specialization, bio, experienceYears, consultationFee, workingDays, startTime, endTime, slotDurationMinutes, isActive)
  │     ├── DoctorLeave (id, doctorId, startDate, endDate, reason, status)
  │     ├── SlotHold (id, doctorId, patientId, slotStartTime, slotEndTime, expiresAt, status)
  │     └── Appointment (id, patientId, doctorId, startTime, endTime, status, symptoms, aiUrgency, aiChiefComplaint, aiSuggestedQuestions, clinicalNotes, aiPatientSummary, aiFollowUpSteps, googleCalendarEventId, googleCalendarLink)
  │           └── Prescription (id, appointmentId, clinicalDiagnosis, notes)
  │                 └── PrescriptionItem (id, prescriptionId, medicineName, dosage, frequency, durationDays, instructions)
  │                       └── MedicationReminderLog (id, prescriptionItemId, patientId, scheduledTime, sentAt, status, retryCount)
  └── NotificationLog (id, recipientEmail, recipientRole, type, subject, body, status, retryCount, errorDetails)
```

---

## 📡 API Documentation

### Auth & User
- `POST /api/auth/register` — Register a new patient or user
- `POST /api/auth/login` — Authenticate and receive JWT token
- `GET /api/auth/me` — Fetch current user profile
- `GET /api/auth/demo-accounts` — Retrieve demo account shortcuts

### Doctors & Availability
- `GET /api/doctors` — Search and filter active doctors
- `GET /api/doctors/specializations` — List all medical specialties
- `GET /api/doctors/:id` — Get doctor details
- `GET /api/doctors/:id/slots?date=YYYY-MM-DD` — Compute available slots & holds
- `PUT /api/doctors/profile` — Update doctor schedule and settings (Doctor only)

### Slot Holds & Appointments
- `POST /api/slots/hold` — Place a 5-minute atomic hold on a slot
- `POST /api/slots/release` — Release an active hold
- `POST /api/appointments/book` — Book appointment with AI Pre-visit Triage
- `GET /api/appointments/patient` — Get logged-in patient appointments
- `GET /api/appointments/doctor` — Get doctor's patient queue
- `GET /api/appointments/:id` — Get single appointment details
- `POST /api/appointments/:id/post-visit` — Submit notes, prescription & trigger AI summary
- `POST /api/appointments/:id/cancel` — Cancel appointment and notify
- `GET /api/appointments/:id/ics` — Download RFC 5545 `.ics` invite

### Doctor Leaves
- `POST /api/leaves` — Apply leave and trigger conflict cancellation cascade
- `GET /api/leaves` — List scheduled doctor leaves
- `DELETE /api/leaves/:id` — Cancel a leave record

### Prescriptions & Reminders
- `GET /api/prescriptions/my` — Get active prescriptions and reminder logs
- `POST /api/reminders/trigger-worker` — Manually trigger background reminder worker

### Admin
- `POST /api/admin/doctors` — Create doctor user and profile
- `PUT /api/admin/doctors/:id` — Update doctor profile
- `GET /api/admin/metrics` — View system overview statistics
- `GET /api/admin/notifications` — View notification delivery queue
- `POST /api/admin/notifications/:id/retry` — Retry a failed notification

---

## 🧪 Automated Testing

Execute the backend test suite covering concurrency, leave conflict cascades, and AI resilience:
```bash
cd backend
npm test
```

---

## 🚢 Deployment Guide

### Deploying to Render / Railway / Vercel
1. Set the Root Directory to `backend` for the API service and `frontend` for the UI service.
2. In Backend Environment Variables, configure:
   - `DATABASE_URL` (SQLite file or PostgreSQL connection string)
   - `JWT_SECRET`
   - `FRONTEND_URL` (e.g. `https://your-frontend.vercel.app`)
3. In Frontend, configure `VITE_API_URL` pointing to your deployed backend.
