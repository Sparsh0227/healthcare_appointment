# Healthcare Appointment & Follow-up Manager: System Design Write-Up

This document provides the architectural specification for concurrency control, scheduling conflict resolution, temporary reservation holds, and resilient notification dispatching in the CareSync Healthcare Platform.

---

## 1. Double-Booking Prevention & Concurrency Control

In medical scheduling systems, simultaneous requests for the identical consultation slot present severe race conditions. To guarantee zero double-booking while sustaining low latency, CareSync combines **database isolation**, **atomic checks**, and **pessimistic transactional boundary locking**.

### Concurrency Mechanism
When a booking request arrives:
1. An interactive ACID transaction (`prisma.$transaction`) is initialized at serializable/read-committed isolation.
2. The transaction executes an overlapping range query across both confirmed appointments (`status = 'CONFIRMED'`) and active unexpired slot holds (`status = 'ACTIVE' AND expiresAt > now()`):
   $$\text{Conflict Condition: } (\text{slotStart} < \text{existingEnd}) \land (\text{slotEnd} > \text{existingStart})$$
3. If an overlapping record exists for the doctor, the transaction aborts instantly and responds with `409 Conflict: Slot already reserved`.
4. If no conflict is found, the appointment is atomically inserted and any active hold held by the requesting patient is converted (`status = 'CONVERTED'`) within the same transaction commit.
5. In distributed deployments, a Redis distributed lock (`SET doctor:{id}:slot:{timestamp} NX PX 5000`) or database composite unique constraint on `(doctorId, startTime, endTime)` prevents concurrent writes across clustered worker instances.

```mermaid
sequenceDiagram
    autonumber
    actor Patient A
    actor Patient B
    participant API as Booking Engine
    participant DB as Transactional DB

    Patient A->>API: Book Slot (10:00 - 10:30)
    Patient B->>API: Book Slot (10:00 - 10:30)
    API->>DB: BEGIN Transaction A
    API->>DB: BEGIN Transaction B
    DB-->>API: Tx A: Slot Available -> Insert Appointment
    DB-->>API: Tx B: Slot Conflict Detected -> Rollback
    API-->>Patient A: 201 Created (Confirmed)
    API-->>Patient B: 409 Conflict (Slot Taken)
```

---

## 2. Slot Hold Mechanism (Temporary TTL Reservation)

To prevent cart abandonment slot locking and provide patients with an undisturbed symptom-intake checkout flow, a temporary **Slot Hold Mechanism** is implemented.

1. **Acquisition**: When a patient clicks a slot, an atomic 5-minute hold record (`SlotHold`) is persisted with `expiresAt = now() + 5 minutes`.
2. **Exclusivity**: While active, other patients querying available slots see the slot as locked/unavailable. The reserving patient sees an active countdown timer.
3. **Hoarding Prevention**: A patient can hold at most one active slot at a time; acquiring a new slot automatically releases previous holds.
4. **State Machine**:
   $$\text{ACTIVE} \xrightarrow{\text{Checkout}} \text{CONVERTED}$$
   $$\text{ACTIVE} \xrightarrow{\text{Cancel}} \text{RELEASED}$$
   $$\text{ACTIVE} \xrightarrow{\text{TTL Expiry}} \text{EXPIRED}$$
5. **Background Reaper**: A scheduled job runs every 60 seconds executing `UPDATE SlotHold SET status = 'EXPIRED' WHERE status = 'ACTIVE' AND expiresAt <= NOW()`.

---

## 3. Doctor Leave Conflict Handling & Patient Notification Cascade

When a clinic administrator or doctor registers absence or emergency leave for a date range $[T_{\text{start}}, T_{\text{end}}]$, the system executes an automated conflict resolution pipeline:

1. **Atomic Range Cancellation**: The leave service transactionally marks all active appointments within the interval as `CANCELLED_BY_DOCTOR_LEAVE` and records the cancellation reason.
2. **Slot Invalidation**: All active slot holds overlapping the leave dates are immediately marked `RELEASED`.
3. **Notification Event Dispatch**: The engine iterates through affected bookings and enqueues high-priority notifications (`DOCTOR_LEAVE_ALERT`).
4. **Calendar Synchronization**: Corresponding Google Calendar events are deleted via the Google Calendar API.
5. **Seamless Re-booking**: The alert email and in-app notification include an encrypted 1-click tokenized reschedule URL allowing affected patients priority re-booking.

---

## 4. Resilient Notification Failure Handling & Retry Engine

Patient notifications (confirmations, leave alerts, medication reminders) are critical and must withstand external provider outages (SMTP downtime, rate limits, network partitions).

```mermaid
flowchart LR
    A[Event Trigger] --> B[Notification Log / Queue]
    B --> C{Dispatch Email}
    C -->|Success| D[Status: SENT]
    C -->|Error| E[Status: FAILED / Increment Retry]
    E --> F{Retry Count < 5?}
    F -->|Yes| G[Exponential Backoff Scheduler]
    G --> C
    F -->|No| H[Dead-Letter / Admin Alert]
```

1. **Idempotent Queueing**: Every notification is persisted to `NotificationLog` with initial status `PENDING` prior to network dispatch.
2. **Asynchronous Dispatch**: Delivery runs out-of-band so client HTTP requests are never blocked by email latency.
3. **Exponential Backoff**: Failed deliveries enter a retry schedule with delay calculated as:
   $$\text{Delay} = \text{Base} \times 2^{\text{retryCount}} \quad (\text{Base} = 1\text{ min}, \text{Max Retries} = 5)$$
4. **Dead-Letter Monitoring**: Notifications exceeding 5 failures transition to `DEAD_LETTER` state, exposing an admin manual retry endpoint and alerting clinic operators.
