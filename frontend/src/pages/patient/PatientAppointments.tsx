import React, { useState, useEffect } from 'react';
import { ApiService } from '../../services/api';
import { Appointment } from '../../types';
import { StatusBadge, UrgencyBadge } from '../../components/StatusBadge';
import { Modal } from '../../components/Modal';
import {
  Calendar,
  Clock,
  User as UserIcon,
  Sparkles,
  Pill,
  ExternalLink,
  Download,
  AlertCircle,
  FileText,
} from 'lucide-react';
import { format } from 'date-fns';

export const PatientAppointments: React.FC = () => {
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [selectedAppointment, setSelectedAppointment] = useState<Appointment | null>(null);
  const [cancelReason, setCancelReason] = useState<string>('');
  const [isCancelling, setIsCancelling] = useState<boolean>(false);
  const [isCancelModalOpen, setIsCancelModalOpen] = useState<boolean>(false);

  const fetchAppointments = async () => {
    setIsLoading(true);
    try {
      const res = await ApiService.getPatientAppointments();
      setAppointments(res.appointments || []);
    } catch (err) {
      console.error('Failed to load appointments:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchAppointments();
  }, []);

  const handleCancel = async () => {
    if (!selectedAppointment) return;
    setIsCancelling(true);
    try {
      await ApiService.cancelAppointment(selectedAppointment.id, cancelReason);
      setIsCancelModalOpen(false);
      setSelectedAppointment(null);
      fetchAppointments();
    } catch (err: any) {
      alert(err.message || 'Failed to cancel appointment');
    } finally {
      setIsCancelling(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">My Appointments</h1>
          <p className="text-xs text-slate-500 mt-1">
            Track your consultations, doctor notes, AI summaries, and schedules
          </p>
        </div>
      </div>

      {isLoading ? (
        <div className="flex flex-col items-center justify-center py-20 gap-3 text-slate-400">
          <div className="w-8 h-8 border-3 border-teal-600 border-t-transparent rounded-full animate-spin"></div>
          <p className="text-xs font-semibold">Loading your appointments...</p>
        </div>
      ) : appointments.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-3xl border border-slate-200 p-8">
          <Calendar className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <h3 className="text-base font-bold text-slate-800">No Appointments Booked Yet</h3>
          <p className="text-xs text-slate-500 mt-1">Book your first doctor appointment through the search portal.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {appointments.map((app) => {
            const isConfirmed = app.status === 'CONFIRMED';
            const isCompleted = app.status === 'COMPLETED';

            let suggestedQuestions: string[] = [];
            try {
              if (app.aiSuggestedQuestions) suggestedQuestions = JSON.parse(app.aiSuggestedQuestions);
            } catch (e) {}

            return (
              <div
                key={app.id}
                className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm flex flex-col justify-between hover:shadow-md transition-all"
              >
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <StatusBadge status={app.status} />
                    <UrgencyBadge urgency={app.aiUrgency} />
                  </div>

                  <div className="flex items-center gap-3 mb-4">
                    <div className="w-10 h-10 rounded-xl bg-teal-50 border border-teal-200 text-teal-700 font-bold flex items-center justify-center text-sm">
                      <UserIcon className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-slate-900">Dr. {app.doctor.user.fullName}</h4>
                      <p className="text-xs text-teal-700 font-medium">{app.doctor.specialization}</p>
                    </div>
                  </div>

                  <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100 text-xs space-y-1.5 mb-4">
                    <div className="flex items-center gap-2 text-slate-700 font-medium">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" />
                      <span>{format(new Date(app.startTime), 'EEE, MMM d, yyyy')}</span>
                    </div>
                    <div className="flex items-center gap-2 text-slate-700 font-medium">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      <span>
                        {format(new Date(app.startTime), 'hh:mm a')} - {format(new Date(app.endTime), 'hh:mm a')}
                      </span>
                    </div>
                  </div>

                  {/* Symptoms & AI Chief Complaint */}
                  <div className="text-xs mb-4">
                    <p className="font-bold text-slate-700 mb-1">Your Symptoms:</p>
                    <p className="text-slate-600 line-clamp-2 bg-slate-50/70 p-2.5 rounded-xl border border-slate-100">
                      {app.symptoms}
                    </p>
                  </div>

                  {/* AI Pre-Visit / Post-Visit Preview Button */}
                  <button
                    type="button"
                    onClick={() => setSelectedAppointment(app)}
                    className="w-full mb-2 py-2 px-3 rounded-xl bg-teal-50 hover:bg-teal-100 text-teal-800 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-teal-600" />
                    <span>View AI Summaries & Prescription</span>
                  </button>
                </div>

                {/* Bottom Actions */}
                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {app.googleCalendarLink && (
                      <a
                        href={app.googleCalendarLink}
                        target="_blank"
                        rel="noreferrer"
                        title="Open in Google Calendar"
                        className="p-2 rounded-lg text-slate-400 hover:text-teal-600 hover:bg-teal-50 transition-colors"
                      >
                        <ExternalLink className="w-4 h-4" />
                      </a>
                    )}
                    <a
                      href={ApiService.getIcsDownloadUrl(app.id)}
                      download
                      title="Download .ics Calendar Invite"
                      className="p-2 rounded-lg text-slate-400 hover:text-teal-600 hover:bg-teal-50 transition-colors"
                    >
                      <Download className="w-4 h-4" />
                    </a>
                  </div>

                  {isConfirmed && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedAppointment(app);
                        setIsCancelModalOpen(true);
                      }}
                      className="text-xs font-bold text-rose-600 hover:text-rose-700 hover:bg-rose-50 px-3 py-1.5 rounded-lg transition-colors"
                    >
                      Cancel Slot
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Appointment Detail & AI Summary Modal */}
      {selectedAppointment && !isCancelModalOpen && (
        <Modal
          isOpen={!!selectedAppointment}
          onClose={() => setSelectedAppointment(null)}
          title={`Appointment Details`}
          subtitle={`Dr. ${selectedAppointment.doctor.user.fullName} (${selectedAppointment.doctor.specialization})`}
          maxWidth="max-w-2xl"
        >
          <div className="space-y-5 text-xs">
            {/* Urgency & Status Header */}
            <div className="flex items-center justify-between p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
              <div className="space-y-1">
                <span className="text-slate-500 font-medium">Scheduled Time:</span>
                <p className="font-bold text-slate-900 text-sm">
                  {format(new Date(selectedAppointment.startTime), 'EEEE, MMMM d, yyyy • hh:mm a')}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge status={selectedAppointment.status} />
                <UrgencyBadge urgency={selectedAppointment.aiUrgency} />
              </div>
            </div>

            {/* AI Pre-Visit Section */}
            <div className="p-4 rounded-2xl bg-teal-50/60 border border-teal-200/80 space-y-3">
              <h4 className="font-bold text-teal-900 text-sm flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-teal-600" />
                AI Pre-Visit Intake Summary
              </h4>
              <p className="text-slate-700">
                <strong className="text-slate-900">Chief Complaint:</strong> {selectedAppointment.aiChiefComplaint || 'General Intake'}
              </p>
              {selectedAppointment.aiSuggestedQuestions && (
                <div>
                  <p className="font-bold text-slate-900 mb-1">Doctor's Suggested Diagnostic Inquiries:</p>
                  <ul className="list-disc pl-4 space-y-1 text-slate-600">
                    {JSON.parse(selectedAppointment.aiSuggestedQuestions).map((q: string, idx: number) => (
                      <li key={idx}>{q}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {/* AI Post-Visit Section & Prescription (if Completed) */}
            {selectedAppointment.status === 'COMPLETED' && (
              <div className="p-4 rounded-2xl bg-blue-50/60 border border-blue-200/80 space-y-3">
                <h4 className="font-bold text-blue-900 text-sm flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-blue-600" />
                  AI Patient-Friendly Summary & Follow-up
                </h4>
                {selectedAppointment.aiPatientSummary && (
                  <p className="text-slate-800 leading-relaxed bg-white p-3 rounded-xl border border-blue-100">
                    {selectedAppointment.aiPatientSummary}
                  </p>
                )}
                {selectedAppointment.aiFollowUpSteps && (
                  <div>
                    <p className="font-bold text-slate-900 mb-1">Follow-up Instructions:</p>
                    <div className="bg-white p-3 rounded-xl border border-blue-100 whitespace-pre-line text-slate-700">
                      {selectedAppointment.aiFollowUpSteps}
                    </div>
                  </div>
                )}

                {/* Prescriptions Table */}
                {selectedAppointment.prescription && selectedAppointment.prescription.items.length > 0 && (
                  <div className="mt-4">
                    <p className="font-bold text-slate-900 mb-2 flex items-center gap-1.5">
                      <Pill className="w-4 h-4 text-blue-600" />
                      Prescribed Medications
                    </p>
                    <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
                      <table className="w-full text-left">
                        <thead className="bg-slate-50 border-b border-slate-200">
                          <tr>
                            <th className="p-2.5 font-bold text-slate-600">Medicine</th>
                            <th className="p-2.5 font-bold text-slate-600">Dosage</th>
                            <th className="p-2.5 font-bold text-slate-600">Frequency</th>
                            <th className="p-2.5 font-bold text-slate-600">Duration</th>
                          </tr>
                        </thead>
                        <tbody>
                          {selectedAppointment.prescription.items.map((item) => (
                            <tr key={item.id} className="border-b border-slate-100 last:border-none">
                              <td className="p-2.5 font-bold text-slate-900">{item.medicineName}</td>
                              <td className="p-2.5 text-slate-600">{item.dosage}</td>
                              <td className="p-2.5 text-slate-600">{item.frequency.replace('_', ' ')}</td>
                              <td className="p-2.5 text-slate-600">{item.durationDays} days</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Google Calendar & ICS Buttons */}
            <div className="flex gap-3 justify-end pt-3 border-t border-slate-100">
              {selectedAppointment.googleCalendarLink && (
                <a
                  href={selectedAppointment.googleCalendarLink}
                  target="_blank"
                  rel="noreferrer"
                  className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Google Calendar
                </a>
              )}
              <a
                href={ApiService.getIcsDownloadUrl(selectedAppointment.id)}
                download
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                Download .ics
              </a>
            </div>
          </div>
        </Modal>
      )}

      {/* Cancel Appointment Confirmation Modal */}
      {isCancelModalOpen && selectedAppointment && (
        <Modal
          isOpen={isCancelModalOpen}
          onClose={() => setIsCancelModalOpen(false)}
          title="Cancel Appointment"
          subtitle="Are you sure you want to cancel this booking?"
          maxWidth="max-w-md"
        >
          <div className="space-y-4 text-xs">
            <p className="text-slate-600">
              Your appointment with <strong>Dr. {selectedAppointment.doctor.user.fullName}</strong> on{' '}
              {format(new Date(selectedAppointment.startTime), 'EEEE, MMMM d, yyyy')} will be released.
            </p>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Reason for cancellation (optional):</label>
              <textarea
                rows={2}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="e.g. Rescheduling conflict, feeling better..."
                className="w-full p-2.5 rounded-xl border border-slate-200 focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 resize-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsCancelModalOpen(false)}
                className="px-3.5 py-2 rounded-xl bg-slate-100 text-slate-700 font-bold hover:bg-slate-200"
              >
                Keep Booking
              </button>
              <button
                type="button"
                disabled={isCancelling}
                onClick={handleCancel}
                className="px-4 py-2 rounded-xl bg-rose-600 text-white font-bold hover:bg-rose-700 flex items-center gap-1.5 shadow-sm"
              >
                {isCancelling ? 'Cancelling...' : 'Confirm Cancellation'}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};
