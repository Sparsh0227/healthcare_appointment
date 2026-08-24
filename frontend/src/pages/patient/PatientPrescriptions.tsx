import React, { useState, useEffect } from 'react';
import { ApiService } from '../../services/api';
import { Pill, Clock, Calendar, AlertCircle, CheckCircle2, User as UserIcon } from 'lucide-react';
import { format } from 'date-fns';

export const PatientPrescriptions: React.FC = () => {
  const [prescriptions, setPrescriptions] = useState<any[]>([]);
  const [upcomingReminders, setUpcomingReminders] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const fetchData = async () => {
    setIsLoading(true);
    try {
      const res = await ApiService.getPatientPrescriptions();
      setPrescriptions(res.prescriptions || []);
      setUpcomingReminders(res.upcomingReminders || []);
    } catch (err) {
      console.error('Failed to load prescriptions:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="mb-8">
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">Medications & Reminders</h1>
        <p className="text-xs text-slate-500 mt-1">
          Active prescriptions and automated background dosage reminder schedule
        </p>
      </div>

      {isLoading ? (
        <div className="flex flex-col items-center justify-center py-20 gap-3 text-slate-400">
          <div className="w-8 h-8 border-3 border-teal-600 border-t-transparent rounded-full animate-spin"></div>
          <p className="text-xs font-semibold">Loading medication schedule...</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Prescriptions List */}
          <div className="lg:col-span-2 space-y-6">
            <h2 className="text-sm font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2">
              <Pill className="w-4 h-4 text-teal-600" />
              Doctor Prescriptions ({prescriptions.length})
            </h2>

            {prescriptions.length === 0 ? (
              <div className="text-center py-12 bg-white rounded-3xl border border-slate-200 p-8">
                <Pill className="w-12 h-12 text-slate-300 mx-auto mb-3" />
                <h3 className="text-base font-bold text-slate-800">No Prescriptions on File</h3>
                <p className="text-xs text-slate-500 mt-1">
                  Once your doctor completes a consultation and issues a prescription, it will appear here.
                </p>
              </div>
            ) : (
              prescriptions.map((rx) => (
                <div
                  key={rx.id}
                  className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-4"
                >
                  <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                    <div>
                      <span className="text-[11px] font-bold text-teal-700 uppercase tracking-wider bg-teal-50 px-2 py-0.5 rounded-md">
                        Diagnosis
                      </span>
                      <h3 className="text-base font-bold text-slate-900 mt-1">
                        {rx.clinicalDiagnosis || 'General Prescription'}
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Prescribed by Dr. {rx.appointment?.doctor?.user?.fullName} on{' '}
                        {format(new Date(rx.createdAt), 'MMM d, yyyy')}
                      </p>
                    </div>
                  </div>

                  {/* Medicines List */}
                  <div className="space-y-3">
                    {rx.items.map((item: any) => (
                      <div
                        key={item.id}
                        className="p-4 rounded-2xl bg-slate-50 border border-slate-100 flex items-start justify-between gap-4"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-slate-900 text-xs">{item.medicineName}</span>
                            <span className="px-2 py-0.5 rounded-full bg-teal-100 text-teal-800 text-[10px] font-bold">
                              {item.dosage}
                            </span>
                          </div>
                          <p className="text-xs text-slate-600">
                            Frequency: <strong>{item.frequency.replace(/_/g, ' ')}</strong> for{' '}
                            <strong>{item.durationDays} days</strong>
                          </p>
                          {item.instructions && (
                            <p className="text-[11px] text-slate-500 italic">Note: {item.instructions}</p>
                          )}
                        </div>

                        <div className="text-right shrink-0">
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-teal-700 bg-teal-50 border border-teal-200 px-2 py-0.5 rounded-lg">
                            <CheckCircle2 className="w-3 h-3 text-teal-600" />
                            Auto-Reminders Active
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Upcoming Reminder Logs Queue */}
          <div className="space-y-4">
            <h2 className="text-sm font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2">
              <Clock className="w-4 h-4 text-sky-600" />
              Upcoming Dose Schedule
            </h2>

            <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm">
              {upcomingReminders.length === 0 ? (
                <div className="text-center py-8 text-slate-400">
                  <Clock className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                  <p className="text-xs font-medium">No pending dose reminders scheduled</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {upcomingReminders.map((rem: any) => (
                    <div
                      key={rem.id}
                      className="p-3 rounded-2xl bg-sky-50/60 border border-sky-100 flex items-start gap-3"
                    >
                      <div className="w-8 h-8 rounded-xl bg-sky-100 text-sky-700 flex items-center justify-center font-bold shrink-0 mt-0.5">
                        <Pill className="w-4 h-4" />
                      </div>
                      <div className="text-xs space-y-0.5">
                        <p className="font-bold text-slate-900">
                          {rem.prescriptionItem?.medicineName} ({rem.prescriptionItem?.dosage})
                        </p>
                        <p className="text-[11px] text-sky-800 font-medium">
                          Scheduled: {format(new Date(rem.scheduledTime), 'EEE, MMM d • hh:mm a')}
                        </p>
                        <p className="text-[10px] text-slate-400">
                          Dr. {rem.prescriptionItem?.prescription?.appointment?.doctor?.user?.fullName}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="mt-6 pt-4 border-t border-slate-100">
                <div className="p-3 rounded-xl bg-slate-50 text-[11px] text-slate-500 space-y-1">
                  <p className="font-bold text-slate-700">🔔 Background Reminders:</p>
                  <p>Our automated background worker dispatches email reminders to you on your scheduled times.</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
