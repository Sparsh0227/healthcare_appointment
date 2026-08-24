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
  Plus,
  Trash2,
  FileCheck,
  AlertCircle,
  Stethoscope,
  Activity,
  CheckCircle2,
} from 'lucide-react';
import { format } from 'date-fns';

export const DoctorPortal: React.FC = () => {
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [selectedDate, setSelectedDate] = useState<string>(format(new Date(), 'yyyy-MM-dd'));
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Active Consultation Modal State
  const [activeConsultationApp, setActiveConsultationApp] = useState<Appointment | null>(null);
  const [clinicalDiagnosis, setClinicalDiagnosis] = useState<string>('');
  const [clinicalNotes, setClinicalNotes] = useState<string>('');
  const [prescriptions, setPrescriptions] = useState<
    Array<{ medicineName: string; dosage: string; frequency: string; durationDays: number; instructions: string }>
  >([]);
  const [isGeneratingAi, setIsGeneratingAi] = useState<boolean>(false);
  const [aiPreviewSummary, setAiPreviewSummary] = useState<any | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submitSuccess, setSubmitSuccess] = useState<boolean>(false);

  const fetchDoctorAppointments = async () => {
    setIsLoading(true);
    try {
      const res = await ApiService.getDoctorAppointments();
      setAppointments(res.appointments || []);
    } catch (err) {
      console.error('Failed to load doctor appointments:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchDoctorAppointments();
  }, []);

  const handleOpenConsultation = (app: Appointment) => {
    setActiveConsultationApp(app);
    setClinicalDiagnosis(app.prescription?.clinicalDiagnosis || '');
    setClinicalNotes(app.clinicalNotes || '');
    setPrescriptions(
      app.prescription?.items?.map((item) => ({
        medicineName: item.medicineName,
        dosage: item.dosage,
        frequency: item.frequency,
        durationDays: item.durationDays,
        instructions: item.instructions || '',
      })) || [
        {
          medicineName: '',
          dosage: '500mg',
          frequency: 'TWICE_DAILY',
          durationDays: 5,
          instructions: 'Take after meals',
        },
      ]
    );
    setAiPreviewSummary(
      app.aiPatientSummary
        ? {
            patientFriendlySummary: app.aiPatientSummary,
            followUpSteps: app.aiFollowUpSteps || '',
          }
        : null
    );
    setSubmitSuccess(false);
  };

  const handleAddMedicine = () => {
    setPrescriptions((prev) => [
      ...prev,
      {
        medicineName: '',
        dosage: '1 tablet',
        frequency: 'ONCE_DAILY',
        durationDays: 5,
        instructions: '',
      },
    ]);
  };

  const handleRemoveMedicine = (index: number) => {
    setPrescriptions((prev) => prev.filter((_, i) => i !== index));
  };

  const handleUpdateMedicine = (index: number, field: string, value: any) => {
    setPrescriptions((prev) => {
      const updated = [...prev];
      updated[index] = { ...updated[index], [field]: value };
      return updated;
    });
  };

  // Preview AI Post-Visit Summary on demand
  const handleGenerateAiPreview = async () => {
    if (!clinicalNotes.trim()) {
      alert('Please enter clinical notes before generating the AI patient-friendly summary.');
      return;
    }

    setIsGeneratingAi(true);
    try {
      const rxStr = prescriptions
        .filter((p) => p.medicineName.trim())
        .map((p) => `${p.medicineName} (${p.dosage}), ${p.frequency}, ${p.durationDays} days`)
        .join('; ');

      const preview = await ApiService.previewPostVisit(clinicalNotes, rxStr);
      setAiPreviewSummary(preview);
    } catch (err: any) {
      alert('AI Preview generation error: ' + err.message);
    } finally {
      setIsGeneratingAi(false);
    }
  };

  // Final Submit Post-Visit Notes & Prescription
  const handleSubmitPostVisit = async () => {
    if (!activeConsultationApp) return;
    if (!clinicalNotes.trim()) {
      alert('Please provide clinical notes.');
      return;
    }

    setIsSubmitting(true);
    try {
      const validPrescriptions = prescriptions.filter((p) => p.medicineName.trim().length > 0);

      await ApiService.submitPostVisit(activeConsultationApp.id, {
        clinicalDiagnosis,
        clinicalNotes,
        prescriptions: validPrescriptions,
      });

      setSubmitSuccess(true);
      setTimeout(() => {
        setActiveConsultationApp(null);
        fetchDoctorAppointments();
      }, 1500);
    } catch (err: any) {
      alert(err.message || 'Failed to submit post-visit consultation notes.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-teal-950 to-slate-900 rounded-3xl p-8 text-white shadow-xl mb-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-500/20 border border-teal-400/30 text-teal-300 text-xs font-semibold mb-3">
            <Stethoscope className="w-3.5 h-3.5" />
            Doctor Clinical Portal & AI Triage
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Patient Schedule & Consultation Center</h1>
          <p className="mt-1.5 text-slate-300 text-xs max-w-xl">
            Review AI-analyzed symptom pre-triage with suggested diagnostic questions, record clinical findings, and generate patient-friendly summaries.
          </p>
        </div>

        <div className="flex items-center gap-4 bg-white/5 border border-white/10 p-4 rounded-2xl">
          <div className="text-center">
            <p className="text-2xl font-black text-teal-400">{appointments.filter((a) => a.status === 'CONFIRMED').length}</p>
            <p className="text-[11px] text-slate-400 font-semibold uppercase">Pending Visits</p>
          </div>
          <div className="h-8 w-px bg-white/10" />
          <div className="text-center">
            <p className="text-2xl font-black text-rose-400">{appointments.filter((a) => a.aiUrgency === 'High').length}</p>
            <p className="text-[11px] text-slate-400 font-semibold uppercase">High Urgency</p>
          </div>
        </div>
      </div>

      {/* Appointment Queue */}
      {isLoading ? (
        <div className="flex flex-col items-center justify-center py-20 gap-3 text-slate-400">
          <div className="w-8 h-8 border-3 border-teal-600 border-t-transparent rounded-full animate-spin"></div>
          <p className="text-xs font-semibold">Loading doctor schedule and AI triage insights...</p>
        </div>
      ) : appointments.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-3xl border border-slate-200 p-8">
          <Calendar className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <h3 className="text-base font-bold text-slate-800">No Patient Appointments Scheduled</h3>
          <p className="text-xs text-slate-500 mt-1">When patients book slots, they will appear here with AI pre-triage.</p>
        </div>
      ) : (
        <div className="space-y-4">
          <h2 className="text-sm font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2">
            <Activity className="w-4 h-4 text-teal-600" />
            Patient Queue ({appointments.length})
          </h2>

          <div className="grid grid-cols-1 gap-4">
            {appointments.map((app) => {
              let suggestedQuestions: string[] = [];
              try {
                if (app.aiSuggestedQuestions) suggestedQuestions = JSON.parse(app.aiSuggestedQuestions);
              } catch (e) {}

              const isCompleted = app.status === 'COMPLETED';

              return (
                <div
                  key={app.id}
                  className={`bg-white rounded-3xl border p-6 transition-all shadow-sm ${
                    app.aiUrgency === 'High' ? 'border-rose-300/80 bg-rose-50/10' : 'border-slate-200'
                  }`}
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-100">
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 rounded-2xl bg-teal-50 border border-teal-200 text-teal-800 font-extrabold flex items-center justify-center text-base shrink-0">
                        {app.patient.fullName.charAt(0)}
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-base font-bold text-slate-900">{app.patient.fullName}</h3>
                          <StatusBadge status={app.status} />
                          <UrgencyBadge urgency={app.aiUrgency} />
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {app.patient.email} • {app.patient.phone || 'No phone provided'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-xs text-slate-700 flex items-center gap-2">
                        <Clock className="w-4 h-4 text-slate-400" />
                        <span className="font-bold">
                          {format(new Date(app.startTime), 'EEE, MMM d • hh:mm a')} - {format(new Date(app.endTime), 'hh:mm a')}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleOpenConsultation(app)}
                        className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 shadow-sm ${
                          isCompleted
                            ? 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                            : 'bg-teal-600 hover:bg-teal-700 text-white shadow-teal-600/20'
                        }`}
                      >
                        <Stethoscope className="w-4 h-4" />
                        <span>{isCompleted ? 'Edit Consultation' : 'Conduct Consultation'}</span>
                      </button>
                    </div>
                  </div>

                  {/* AI Pre-Visit Triage Card */}
                  <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Patient Raw Symptoms */}
                    <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 text-xs">
                      <p className="font-bold text-slate-800 mb-1">Patient-Reported Symptoms:</p>
                      <p className="text-slate-600 leading-relaxed">{app.symptoms}</p>
                    </div>

                    {/* AI Diagnostic Triage & Suggested Inquiries */}
                    <div className="p-4 rounded-2xl bg-teal-50/60 border border-teal-200/70 text-xs space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-teal-950 flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5 text-teal-600" />
                          AI Pre-Visit Assessment
                        </span>
                        <span className="text-[11px] text-teal-700 font-bold">
                          Chief Complaint: {app.aiChiefComplaint || 'General Triage'}
                        </span>
                      </div>

                      {suggestedQuestions.length > 0 && (
                        <div>
                          <p className="font-bold text-slate-900 mb-1">Suggested Questions for Doctor:</p>
                          <ul className="list-disc pl-4 space-y-1 text-slate-700">
                            {suggestedQuestions.map((q, i) => (
                              <li key={i}>{q}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Consultation & Prescription Modal */}
      {activeConsultationApp && (
        <Modal
          isOpen={!!activeConsultationApp}
          onClose={() => setActiveConsultationApp(null)}
          title={`Clinical Consultation: ${activeConsultationApp.patient.fullName}`}
          subtitle={`Appointment at ${format(new Date(activeConsultationApp.startTime), 'hh:mm a, MMMM d, yyyy')}`}
          maxWidth="max-w-3xl"
        >
          {submitSuccess ? (
            <div className="py-8 text-center space-y-3">
              <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <h4 className="text-lg font-bold text-slate-900">Consultation Notes Saved!</h4>
              <p className="text-xs text-slate-500">
                AI patient-friendly summary generated and sent via email. Medication reminders scheduled.
              </p>
            </div>
          ) : (
            <div className="space-y-6 text-xs">
              {/* Diagnosis Input */}
              <div>
                <label className="block font-bold text-slate-800 mb-1.5">Clinical Diagnosis</label>
                <input
                  type="text"
                  value={clinicalDiagnosis}
                  onChange={(e) => setClinicalDiagnosis(e.target.value)}
                  placeholder="e.g. Acute Bronchitis, Hypertension Stage 1, Atopic Dermatitis..."
                  className="w-full p-2.5 rounded-xl border border-slate-200 font-medium focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500"
                />
              </div>

              {/* Doctor Clinical Notes */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block font-bold text-slate-800">
                    Doctor's Clinical Notes (Exam findings, treatment plan) *
                  </label>
                  <button
                    type="button"
                    onClick={handleGenerateAiPreview}
                    disabled={isGeneratingAi || !clinicalNotes.trim()}
                    className="text-teal-600 hover:text-teal-700 font-bold text-[11px] flex items-center gap-1 bg-teal-50 px-2 py-1 rounded-lg border border-teal-200"
                  >
                    <Sparkles className="w-3 h-3" />
                    {isGeneratingAi ? 'Synthesizing...' : 'Live Preview AI Patient Summary'}
                  </button>
                </div>
                <textarea
                  rows={4}
                  value={clinicalNotes}
                  onChange={(e) => setClinicalNotes(e.target.value)}
                  placeholder="Enter detailed clinical notes and examination findings..."
                  className="w-full p-3 rounded-xl border border-slate-200 font-medium focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 resize-none"
                />
              </div>

              {/* Prescription Items Section */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <label className="font-bold text-slate-800 flex items-center gap-1.5">
                    <Pill className="w-4 h-4 text-teal-600" />
                    Prescribe Medications (Auto-reminders will be scheduled)
                  </label>
                  <button
                    type="button"
                    onClick={handleAddMedicine}
                    className="text-xs font-bold text-teal-600 hover:text-teal-700 bg-teal-50 px-2.5 py-1 rounded-lg border border-teal-200 flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Medicine
                  </button>
                </div>

                <div className="space-y-2.5">
                  {prescriptions.map((rx, idx) => (
                    <div key={idx} className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                        <div className="sm:col-span-2">
                          <input
                            type="text"
                            placeholder="Medicine name (e.g. Amoxicillin)"
                            value={rx.medicineName}
                            onChange={(e) => handleUpdateMedicine(idx, 'medicineName', e.target.value)}
                            className="w-full p-2 rounded-lg border border-slate-200 bg-white font-medium text-xs"
                          />
                        </div>
                        <div>
                          <input
                            type="text"
                            placeholder="Dosage (e.g. 500mg)"
                            value={rx.dosage}
                            onChange={(e) => handleUpdateMedicine(idx, 'dosage', e.target.value)}
                            className="w-full p-2 rounded-lg border border-slate-200 bg-white font-medium text-xs"
                          />
                        </div>
                        <div className="flex items-center gap-1">
                          <select
                            value={rx.frequency}
                            onChange={(e) => handleUpdateMedicine(idx, 'frequency', e.target.value)}
                            className="w-full p-2 rounded-lg border border-slate-200 bg-white font-medium text-xs"
                          >
                            <option value="ONCE_DAILY">Once Daily</option>
                            <option value="TWICE_DAILY">Twice Daily</option>
                            <option value="THRICE_DAILY">Thrice Daily</option>
                            <option value="EVERY_8_HOURS">Every 8 Hours</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => handleRemoveMedicine(idx)}
                            className="p-2 text-rose-500 hover:bg-rose-50 rounded-lg shrink-0"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <div>
                          <input
                            type="number"
                            min="1"
                            max="90"
                            placeholder="Duration in Days"
                            value={rx.durationDays}
                            onChange={(e) => handleUpdateMedicine(idx, 'durationDays', parseInt(e.target.value, 10))}
                            className="w-full p-2 rounded-lg border border-slate-200 bg-white font-medium text-xs"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <input
                            type="text"
                            placeholder="Special instructions (e.g. Take with food before bedtime)"
                            value={rx.instructions}
                            onChange={(e) => handleUpdateMedicine(idx, 'instructions', e.target.value)}
                            className="w-full p-2 rounded-lg border border-slate-200 bg-white font-medium text-xs"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* AI Patient Summary Live Preview Box */}
              {aiPreviewSummary && (
                <div className="p-4 rounded-2xl bg-teal-50/70 border border-teal-200 space-y-2">
                  <h4 className="font-bold text-teal-900 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-teal-600" />
                    AI Patient Summary Preview:
                  </h4>
                  <p className="text-slate-800 bg-white p-3 rounded-xl border border-teal-100 leading-relaxed">
                    {aiPreviewSummary.patientFriendlySummary}
                  </p>
                  <div className="text-slate-700 bg-white p-3 rounded-xl border border-teal-100 whitespace-pre-line">
                    <strong>Follow-up & Recovery Steps:</strong>
                    <br />
                    {aiPreviewSummary.followUpSteps}
                  </div>
                </div>
              )}

              {/* Action Buttons */}
              <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setActiveConsultationApp(null)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 font-bold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isSubmitting || !clinicalNotes.trim()}
                  onClick={handleSubmitPostVisit}
                  className="px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold flex items-center gap-2 shadow-md shadow-teal-600/25 transition-all"
                >
                  {isSubmitting ? (
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <>
                      <FileCheck className="w-4 h-4" />
                      <span>Submit & Generate Patient Summary</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </Modal>
      )}
    </div>
  );
};
