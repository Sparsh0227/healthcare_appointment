import React, { useState, useEffect } from 'react';
import { ApiService } from '../../services/api';
import { SystemMetrics, NotificationLog, DoctorProfile } from '../../types';
import { Modal } from '../../components/Modal';
import {
  ShieldCheck,
  Users,
  Calendar,
  AlertTriangle,
  Mail,
  RefreshCw,
  Plus,
  Stethoscope,
  Activity,
  CheckCircle2,
  XCircle,
  Clock,
} from 'lucide-react';
import { format } from 'date-fns';

export const AdminPortal: React.FC = () => {
  const [metrics, setMetrics] = useState<SystemMetrics | null>(null);
  const [notifications, setNotifications] = useState<NotificationLog[]>([]);
  const [doctors, setDoctors] = useState<DoctorProfile[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRetryingWorker, setIsRetryingWorker] = useState<boolean>(false);

  // New Doctor Modal
  const [isCreateDoctorOpen, setIsCreateDoctorOpen] = useState<boolean>(false);
  const [doctorForm, setDoctorForm] = useState({
    fullName: '',
    email: '',
    password: 'Password123!',
    phone: '',
    specialization: 'General Medicine',
    bio: '',
    experienceYears: 5,
    consultationFee: 60,
    startTime: '09:00',
    endTime: '17:00',
    slotDurationMinutes: 30,
  });
  const [isSavingDoctor, setIsSavingDoctor] = useState<boolean>(false);
  const [doctorError, setDoctorError] = useState<string | null>(null);

  const fetchAdminData = async () => {
    setIsLoading(true);
    try {
      const [metRes, docRes] = await Promise.all([
        ApiService.getAdminMetrics(),
        ApiService.listDoctors(),
      ]);
      setMetrics(metRes.metrics);
      setNotifications(metRes.recentNotifications || []);
      setDoctors(docRes.doctors || []);
    } catch (err) {
      console.error('Failed to load admin data:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchAdminData();
  }, []);

  const handleCreateDoctor = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingDoctor(true);
    setDoctorError(null);
    try {
      await ApiService.createDoctorAdmin(doctorForm);
      setIsCreateDoctorOpen(false);
      setDoctorForm({
        fullName: '',
        email: '',
        password: 'Password123!',
        phone: '',
        specialization: 'General Medicine',
        bio: '',
        experienceYears: 5,
        consultationFee: 60,
        startTime: '09:00',
        endTime: '17:00',
        slotDurationMinutes: 30,
      });
      fetchAdminData();
    } catch (err: any) {
      setDoctorError(err.message || 'Failed to create doctor profile.');
    } finally {
      setIsSavingDoctor(false);
    }
  };

  const handleRetryNotification = async (id: string) => {
    try {
      await ApiService.retryNotification(id);
      fetchAdminData();
    } catch (err: any) {
      alert('Retry error: ' + err.message);
    }
  };

  const handleTriggerBackgroundWorker = async () => {
    setIsRetryingWorker(true);
    try {
      const res = await ApiService.triggerReminderWorker();
      alert(`Worker completed! Dispatched ${res.medicationRemindersDispatched} reminder(s), cleaned ${res.expiredHoldsCleaned} hold(s).`);
      fetchAdminData();
    } catch (err: any) {
      alert('Failed to run worker: ' + err.message);
    } finally {
      setIsRetryingWorker(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Admin Hero */}
      <div className="bg-gradient-to-r from-slate-900 via-rose-950 to-slate-900 rounded-3xl p-8 text-white shadow-xl mb-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-rose-500/20 border border-rose-400/30 text-rose-300 text-xs font-semibold mb-3">
            <ShieldCheck className="w-3.5 h-3.5" />
            System Administration & Operations
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Clinic Governance & Metrics</h1>
          <p className="mt-1 text-slate-300 text-xs max-w-xl">
            Oversee doctor capacity, configure slot durations, resolve leave impacts, and monitor notification delivery queues.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleTriggerBackgroundWorker}
            disabled={isRetryingWorker}
            className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold flex items-center gap-2 transition-all"
          >
            <RefreshCw className={`w-4 h-4 ${isRetryingWorker ? 'animate-spin' : ''}`} />
            <span>Run Background Workers</span>
          </button>

          <button
            type="button"
            onClick={() => setIsCreateDoctorOpen(true)}
            className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-2 shadow-lg shadow-rose-600/30 transition-all"
          >
            <Plus className="w-4 h-4" />
            <span>New Doctor Profile</span>
          </button>
        </div>
      </div>

      {/* Metrics Cards */}
      {metrics && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
          <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-sm">
            <div className="flex items-center justify-between text-slate-500 text-xs font-medium mb-2">
              <span>Total Appointments</span>
              <Calendar className="w-4 h-4 text-teal-600" />
            </div>
            <p className="text-2xl font-black text-slate-900">{metrics.totalAppointments}</p>
            <span className="text-[11px] text-teal-700 font-bold mt-1 inline-block">
              {metrics.confirmedAppointments} Confirmed
            </span>
          </div>

          <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-sm">
            <div className="flex items-center justify-between text-slate-500 text-xs font-medium mb-2">
              <span>Active Doctors</span>
              <Stethoscope className="w-4 h-4 text-sky-600" />
            </div>
            <p className="text-2xl font-black text-slate-900">{metrics.totalDoctors}</p>
            <span className="text-[11px] text-sky-700 font-bold mt-1 inline-block">
              Across 5+ Specialties
            </span>
          </div>

          <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-sm">
            <div className="flex items-center justify-between text-slate-500 text-xs font-medium mb-2">
              <span>High Urgency Cases</span>
              <AlertTriangle className="w-4 h-4 text-rose-600" />
            </div>
            <p className="text-2xl font-black text-rose-600">{metrics.urgentCasesCount}</p>
            <span className="text-[11px] text-rose-700 font-bold mt-1 inline-block">
              AI Triage Flagged
            </span>
          </div>

          <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-sm">
            <div className="flex items-center justify-between text-slate-500 text-xs font-medium mb-2">
              <span>Failed Notifications</span>
              <Mail className="w-4 h-4 text-amber-600" />
            </div>
            <p className="text-2xl font-black text-slate-900">{metrics.failedNotificationsCount}</p>
            <span className="text-[11px] text-amber-700 font-bold mt-1 inline-block">
              Auto-Retry Enabled
            </span>
          </div>
        </div>
      )}

      {/* Main Sections: Doctors & Notification Queue */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Doctors Management */}
        <div className="lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2">
              <Stethoscope className="w-4 h-4 text-teal-600" />
              Doctor Directory & Schedules ({doctors.length})
            </h2>
          </div>

          <div className="space-y-3">
            {doctors.map((doc) => (
              <div
                key={doc.id}
                className="p-5 rounded-3xl bg-white border border-slate-200 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-slate-900 text-sm">{doc.user.fullName}</h3>
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-teal-50 text-teal-700 border border-teal-200">
                      {doc.specialization}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">
                    {doc.user.email} • {doc.user.phone || 'No phone'}
                  </p>
                  <div className="flex items-center gap-3 text-slate-600 text-xs pt-1">
                    <span>
                      Hours: <strong>{doc.startTime} - {doc.endTime}</strong>
                    </span>
                    <span>•</span>
                    <span>
                      Slot: <strong>{doc.slotDurationMinutes} mins</strong>
                    </span>
                    <span>•</span>
                    <span>
                      Fee: <strong>${doc.consultationFee}</strong>
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`px-3 py-1 rounded-full text-xs font-bold ${
                      doc.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {doc.isActive ? 'Active' : 'Inactive'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Notification Queue & Retries */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2">
              <Mail className="w-4 h-4 text-amber-600" />
              Notification Queue ({notifications.length})
            </h2>
            <button
              onClick={fetchAdminData}
              className="text-xs text-slate-500 hover:text-slate-800 flex items-center gap-1 font-semibold"
            >
              <RefreshCw className="w-3 h-3" /> Refresh
            </button>
          </div>

          <div className="bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-3 max-h-[600px] overflow-y-auto">
            {notifications.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-6">No notification logs recorded.</p>
            ) : (
              notifications.map((n) => {
                const isSent = n.status === 'SENT';
                const isFailed = n.status === 'FAILED';

                return (
                  <div
                    key={n.id}
                    className={`p-3 rounded-2xl border text-xs space-y-1.5 ${
                      isSent
                        ? 'bg-emerald-50/40 border-emerald-100'
                        : isFailed
                        ? 'bg-rose-50/60 border-rose-200'
                        : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-800 text-[11px] truncate max-w-[170px]">
                        {n.subject}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          isSent
                            ? 'bg-emerald-100 text-emerald-800'
                            : isFailed
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {n.status}
                      </span>
                    </div>

                    <p className="text-[11px] text-slate-500">To: {n.recipientEmail}</p>

                    <div className="flex items-center justify-between text-[10px] text-slate-400 pt-1 border-t border-slate-100">
                      <span>{format(new Date(n.createdAt), 'MMM d • hh:mm a')}</span>
                      {isFailed && (
                        <button
                          type="button"
                          onClick={() => handleRetryNotification(n.id)}
                          className="font-bold text-rose-600 hover:text-rose-700 underline"
                        >
                          Retry Now (Count: {n.retryCount})
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Create Doctor Modal */}
      {isCreateDoctorOpen && (
        <Modal
          isOpen={isCreateDoctorOpen}
          onClose={() => setIsCreateDoctorOpen(false)}
          title="Create Doctor Profile"
          subtitle="Configure working hours, slot duration, and specialty"
          maxWidth="max-w-xl"
        >
          {doctorError && (
            <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs">
              {doctorError}
            </div>
          )}

          <form onSubmit={handleCreateDoctor} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Doctor Full Name *</label>
                <input
                  type="text"
                  required
                  placeholder="Dr. Gregory House"
                  value={doctorForm.fullName}
                  onChange={(e) => setDoctorForm({ ...doctorForm, fullName: e.target.value })}
                  className="w-full p-2.5 rounded-xl border border-slate-200"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Email Address *</label>
                <input
                  type="email"
                  required
                  placeholder="dr.house@caresync.health"
                  value={doctorForm.email}
                  onChange={(e) => setDoctorForm({ ...doctorForm, email: e.target.value })}
                  className="w-full p-2.5 rounded-xl border border-slate-200"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Specialization *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Cardiology, Neurology"
                  value={doctorForm.specialization}
                  onChange={(e) => setDoctorForm({ ...doctorForm, specialization: e.target.value })}
                  className="w-full p-2.5 rounded-xl border border-slate-200"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Experience (Years)</label>
                <input
                  type="number"
                  value={doctorForm.experienceYears}
                  onChange={(e) => setDoctorForm({ ...doctorForm, experienceYears: parseInt(e.target.value, 10) })}
                  className="w-full p-2.5 rounded-xl border border-slate-200"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Start Time</label>
                <input
                  type="time"
                  value={doctorForm.startTime}
                  onChange={(e) => setDoctorForm({ ...doctorForm, startTime: e.target.value })}
                  className="w-full p-2.5 rounded-xl border border-slate-200"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">End Time</label>
                <input
                  type="time"
                  value={doctorForm.endTime}
                  onChange={(e) => setDoctorForm({ ...doctorForm, endTime: e.target.value })}
                  className="w-full p-2.5 rounded-xl border border-slate-200"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Slot Duration</label>
                <select
                  value={doctorForm.slotDurationMinutes}
                  onChange={(e) => setDoctorForm({ ...doctorForm, slotDurationMinutes: parseInt(e.target.value, 10) })}
                  className="w-full p-2.5 rounded-xl border border-slate-200 bg-white"
                >
                  <option value={15}>15 mins</option>
                  <option value={30}>30 mins</option>
                  <option value={45}>45 mins</option>
                  <option value={60}>60 mins</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Consultation Fee ($)</label>
              <input
                type="number"
                value={doctorForm.consultationFee}
                onChange={(e) => setDoctorForm({ ...doctorForm, consultationFee: parseFloat(e.target.value) })}
                className="w-full p-2.5 rounded-xl border border-slate-200"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Doctor Bio</label>
              <textarea
                rows={2}
                value={doctorForm.bio}
                onChange={(e) => setDoctorForm({ ...doctorForm, bio: e.target.value })}
                placeholder="Background and clinical expertise..."
                className="w-full p-2.5 rounded-xl border border-slate-200 resize-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsCreateDoctorOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 font-bold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSavingDoctor}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold"
              >
                {isSavingDoctor ? 'Creating...' : 'Save Doctor'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};
