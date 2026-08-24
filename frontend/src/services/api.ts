const API_BASE = '/api';

export class ApiService {
  private static getToken(): string | null {
    return localStorage.getItem('care_token');
  }

  private static async request<T>(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<T> {
    const token = this.getToken();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string> || {}),
    };

    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const response = await fetch(`${API_BASE}${endpoint}`, {
      ...options,
      headers,
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      const errorMsg = data.error || data.message || `Request failed with status ${response.status}`;
      throw new Error(errorMsg);
    }

    return data;
  }

  // --- Auth ---
  static async register(payload: any) {
    return this.request<{ token: string; user: any }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  static async login(payload: any) {
    return this.request<{ token: string; user: any }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  static async getMe() {
    return this.request<{ user: any }>('/auth/me');
  }

  static async getDemoAccounts() {
    return this.request<any>('/auth/demo-accounts');
  }

  // --- Doctors ---
  static async listDoctors(params: { specialization?: string; search?: string } = {}) {
    const query = new URLSearchParams();
    if (params.specialization) query.append('specialization', params.specialization);
    if (params.search) query.append('search', params.search);
    return this.request<{ doctors: any[] }>(`/doctors?${query.toString()}`);
  }

  static async getDoctorById(id: string) {
    return this.request<{ doctor: any }>(`/doctors/${id}`);
  }

  static async getDoctorSlots(id: string, date: string) {
    return this.request<{
      slots: Array<{ startTime: string; endTime: string; isAvailable: boolean; isHeldByYou: boolean; isHeldByOther: boolean }>;
      doctor: any;
      isDoctorOnLeave: boolean;
      leaveReason?: string;
    }>(`/doctors/${id}/slots?date=${date}`);
  }

  static async getSpecializations() {
    return this.request<{ specializations: string[] }>('/doctors/specializations');
  }

  static async updateDoctorProfile(payload: any) {
    return this.request<{ doctor: any }>('/doctors/profile', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  // --- Slot Hold & Booking ---
  static async holdSlot(doctorId: string, slotStartTime: string, slotEndTime: string) {
    return this.request<{ success: boolean; holdId: string; expiresAt: string; message: string }>('/slots/hold', {
      method: 'POST',
      body: JSON.stringify({ doctorId, slotStartTime, slotEndTime }),
    });
  }

  static async releaseHold(holdId: string) {
    return this.request<{ message: string }>('/slots/release', {
      method: 'POST',
      body: JSON.stringify({ holdId }),
    });
  }

  static async bookAppointment(payload: {
    doctorId: string;
    slotStartTime: string;
    slotEndTime: string;
    symptoms: string;
    holdId?: string;
  }) {
    return this.request<{ success: boolean; appointment: any; message: string }>('/appointments/book', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  // --- Appointments ---
  static async getPatientAppointments() {
    return this.request<{ appointments: any[] }>('/appointments/patient');
  }

  static async getDoctorAppointments(params: { date?: string; status?: string } = {}) {
    const query = new URLSearchParams();
    if (params.date) query.append('date', params.date);
    if (params.status) query.append('status', params.status);
    return this.request<{ appointments: any[] }>(`/appointments/doctor?${query.toString()}`);
  }

  static async getAppointmentById(id: string) {
    return this.request<{ appointment: any }>(`/appointments/${id}`);
  }

  static async submitPostVisit(
    id: string,
    payload: { clinicalNotes: string; clinicalDiagnosis?: string; prescriptions: any[] }
  ) {
    return this.request<{ appointment: any; prescription: any; aiSummary: any }>(
      `/appointments/${id}/post-visit`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  }

  static async cancelAppointment(id: string, reason?: string) {
    return this.request<{ message: string; appointment: any }>(`/appointments/${id}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  }

  static getIcsDownloadUrl(appointmentId: string): string {
    return `${API_BASE}/appointments/${appointmentId}/ics`;
  }

  // --- Leaves ---
  static async applyLeave(payload: { doctorId?: string; startDate: string; endDate: string; reason?: string }) {
    return this.request<{ message: string; leave: any; affectedAppointmentsCount: number }>(
      '/leaves',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  }

  static async listLeaves(doctorId?: string) {
    const query = doctorId ? `?doctorId=${doctorId}` : '';
    return this.request<{ leaves: any[] }>(`/leaves${query}`);
  }

  static async cancelLeave(id: string) {
    return this.request<{ message: string }>(`/leaves/${id}`, {
      method: 'DELETE',
    });
  }

  // --- Prescriptions & Reminders ---
  static async getPatientPrescriptions() {
    return this.request<{ prescriptions: any[]; upcomingReminders: any[] }>('/prescriptions/my');
  }

  static async triggerReminderWorker() {
    return this.request<any>('/reminders/trigger-worker', {
      method: 'POST',
    });
  }

  // --- Admin ---
  static async createDoctorAdmin(payload: any) {
    return this.request<{ doctor: any }>('/admin/doctors', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  static async updateDoctorAdmin(id: string, payload: any) {
    return this.request<{ doctor: any }>(`/admin/doctors/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  static async getAdminMetrics() {
    return this.request<{ metrics: any; recentNotifications: any[] }>('/admin/metrics');
  }

  static async getAdminNotifications(status?: string) {
    const query = status ? `?status=${status}` : '';
    return this.request<{ notifications: any[] }>(`/admin/notifications${query}`);
  }

  static async retryNotification(id: string) {
    return this.request<{ message: string; result: any }>(`/admin/notifications/${id}/retry`, {
      method: 'POST',
    });
  }

  // --- AI Preview ---
  static async previewPreVisit(symptoms: string) {
    return this.request<{
      urgency: 'Low' | 'Medium' | 'High';
      chiefComplaint: string;
      suggestedQuestions: string[];
      isFallback?: boolean;
    }>('/ai/pre-visit-preview', {
      method: 'POST',
      body: JSON.stringify({ symptoms }),
    });
  }

  static async previewPostVisit(clinicalNotes: string, prescriptionDetails?: string) {
    return this.request<{
      patientFriendlySummary: string;
      followUpSteps: string;
      isFallback?: boolean;
    }>('/ai/post-visit-preview', {
      method: 'POST',
      body: JSON.stringify({ clinicalNotes, prescriptionDetails }),
    });
  }
}
