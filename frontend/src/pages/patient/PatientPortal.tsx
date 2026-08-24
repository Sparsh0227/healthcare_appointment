import React, { useState, useEffect } from 'react';
import { ApiService } from '../../services/api';
import { DoctorProfile } from '../../types';
import { SlotPicker } from '../../components/SlotPicker';
import { Modal } from '../../components/Modal';
import { UrgencyBadge } from '../../components/StatusBadge';
import {
  Search,
  Stethoscope,
  Calendar,
  Sparkles,
  Clock,
  DollarSign,
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Download,
  Info,
} from 'lucide-react';
import { format } from 'date-fns';

export const PatientPortal: React.FC = () => {
  const [doctors, setDoctors] = useState<DoctorProfile[]>([]);
  const [specializations, setSpecializations] = useState<string[]>([]);
  const [selectedSpecialization, setSelectedSpecialization] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Booking Flow State
  const [bookingDoctor, setBookingDoctor] = useState<DoctorProfile | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<{ startTime: string; endTime: string; holdId?: string } | null>(null);
  const [symptoms, setSymptoms] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [bookingSuccessData, setBookingSuccessData] = useState<any | null>(null);
  const [bookingError, setBookingError] = useState<string | null>(null);

  // AI Pre-Visit Preview State
  const [aiPreview, setAiPreview] = useState<{
    urgency: 'Low' | 'Medium' | 'High';
    chiefComplaint: string;
    suggestedQuestions: string[];
  } | null>(null);
  const [isAnalyzingSymptoms, setIsAnalyzingSymptoms] = useState<boolean>(false);

  const fetchDoctors = async () => {
    setIsLoading(true);
    try {
      const [docRes, specRes] = await Promise.all([
        ApiService.listDoctors({
          specialization: selectedSpecialization !== 'All' ? selectedSpecialization : undefined,
          search: searchQuery || undefined,
        }),
        ApiService.getSpecializations(),
      ]);
      setDoctors(docRes.doctors || []);
      setSpecializations(['All', ...(specRes.specializations || [])]);
    } catch (err: any) {
      console.error('Failed to load doctors:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchDoctors();
  }, [selectedSpecialization]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchDoctors();
  };

  // Trigger AI Symptom Preview when user pauses typing
  useEffect(() => {
    if (!symptoms || symptoms.trim().length < 8) {
      setAiPreview(null);
      return;
    }

    const timer = setTimeout(async () => {
      setIsAnalyzingSymptoms(true);
      try {
        const preview = await ApiService.previewPreVisit(symptoms);
        setAiPreview(preview);
      } catch (err) {
        console.warn('AI preview error:', err);
      } finally {
        setIsAnalyzingSymptoms(false);
      }
    }, 600);

    return () => clearTimeout(timer);
  }, [symptoms]);

  const handleOpenBooking = (doctor: DoctorProfile) => {
    setBookingDoctor(doctor);
    setSelectedSlot(null);
    setSymptoms('');
    setAiPreview(null);
    setBookingSuccessData(null);
    setBookingError(null);
  };

  const handleCloseBooking = () => {
    if (selectedSlot?.holdId) {
      ApiService.releaseHold(selectedSlot.holdId).catch(() => {});
    }
    setBookingDoctor(null);
    setSelectedSlot(null);
    setBookingSuccessData(null);
    setBookingError(null);
  };

  const handleConfirmBooking = async () => {
    if (!bookingDoctor || !selectedSlot || !symptoms.trim()) {
      setBookingError('Please select a time slot and describe your symptoms.');
      return;
    }

    setIsSubmitting(true);
    setBookingError(null);

    try {
      const res = await ApiService.bookAppointment({
        doctorId: bookingDoctor.id,
        slotStartTime: selectedSlot.startTime,
        slotEndTime: selectedSlot.endTime,
        symptoms: symptoms.trim(),
        holdId: selectedSlot.holdId,
      });

      setBookingSuccessData(res.appointment);
    } catch (err: any) {
      setBookingError(err.message || 'Failed to complete booking. The slot may have expired.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Hero Header */}
      <div className="bg-gradient-to-r from-teal-800 via-teal-700 to-teal-900 rounded-3xl p-8 sm:p-10 text-white shadow-xl mb-8 relative overflow-hidden">
        <div className="absolute right-0 top-0 w-96 h-96 bg-teal-500/10 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20"></div>
        <div className="relative z-10 max-w-2xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-600/60 border border-teal-400/30 text-teal-100 text-xs font-semibold mb-4">
            <Sparkles className="w-3.5 h-3.5 text-amber-300" />
            AI-Assisted Patient Care & Smart Booking
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight">
            Find the Right Specialist, Book with Confidence
          </h1>
          <p className="mt-3 text-teal-100 text-sm leading-relaxed">
            Share symptoms beforehand for AI pre-triage, reserve doctor slots in real time with concurrency hold locks, and stay synchronized via Google Calendar & email.
          </p>
        </div>
      </div>

      {/* Search & Filter Bar */}
      <div className="bg-white rounded-2xl p-4 sm:p-6 border border-slate-200 shadow-sm mb-8">
        <div className="flex flex-col md:flex-row gap-4 items-center justify-between">
          {/* Search Input */}
          <form onSubmit={handleSearchSubmit} className="w-full md:w-96 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search doctors, specialities, symptoms..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500"
            />
          </form>

          {/* Specialization Filter Pills */}
          <div className="flex items-center gap-2 overflow-x-auto w-full md:w-auto pb-1">
            {specializations.map((spec) => (
              <button
                key={spec}
                onClick={() => setSelectedSpecialization(spec)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
                  selectedSpecialization === spec
                    ? 'bg-teal-600 text-white shadow-sm'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {spec}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Doctors Grid */}
      {isLoading ? (
        <div className="flex flex-col items-center justify-center py-20 gap-3 text-slate-400">
          <div className="w-8 h-8 border-3 border-teal-600 border-t-transparent rounded-full animate-spin"></div>
          <p className="text-xs font-semibold">Loading available specialists...</p>
        </div>
      ) : doctors.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-3xl border border-slate-200 p-8">
          <Stethoscope className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <h3 className="text-base font-bold text-slate-800">No Doctors Found</h3>
          <p className="text-xs text-slate-500 mt-1">Try adjusting your search criteria or specialization filter.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {doctors.map((doctor) => {
            const hasUpcomingLeave = (doctor.leaves || []).length > 0;
            return (
              <div
                key={doctor.id}
                className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm hover:shadow-md hover:border-teal-300 transition-all flex flex-col justify-between group"
              >
                <div>
                  <div className="flex items-start justify-between gap-3 mb-4">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-2xl bg-teal-50 border border-teal-200/80 flex items-center justify-center text-teal-700 font-extrabold text-lg">
                        {doctor.user.fullName.replace('Dr. ', '').charAt(0)}
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-slate-900 group-hover:text-teal-700 transition-colors">
                          {doctor.user.fullName}
                        </h3>
                        <span className="inline-block px-2 py-0.5 rounded-md text-[11px] font-bold bg-teal-50 text-teal-700 border border-teal-200/60 mt-0.5">
                          {doctor.specialization}
                        </span>
                      </div>
                    </div>
                  </div>

                  <p className="text-xs text-slate-600 line-clamp-2 mb-4 leading-relaxed">
                    {doctor.bio || 'Dedicated medical professional with extensive diagnostic and patient care experience.'}
                  </p>

                  <div className="grid grid-cols-2 gap-2 p-3 rounded-2xl bg-slate-50 border border-slate-100 text-xs mb-4">
                    <div className="flex items-center gap-1.5 text-slate-600">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      <span>{doctor.startTime} - {doctor.endTime}</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-slate-600">
                      <DollarSign className="w-3.5 h-3.5 text-slate-400" />
                      <span>${doctor.consultationFee} / session</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-slate-600 col-span-2">
                      <Info className="w-3.5 h-3.5 text-slate-400" />
                      <span>{doctor.experienceYears} Years Experience • {doctor.slotDurationMinutes}m slots</span>
                    </div>
                  </div>

                  {hasUpcomingLeave && (
                    <div className="mb-4 px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] font-medium text-amber-800 flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      <span>Doctor has scheduled leave on selected upcoming dates</span>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => handleOpenBooking(doctor)}
                  className="w-full py-2.5 px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold shadow-sm shadow-teal-600/20 transition-all flex items-center justify-center gap-2"
                >
                  <Calendar className="w-4 h-4" />
                  <span>Book Appointment</span>
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Booking Modal Flow */}
      {bookingDoctor && (
        <Modal
          isOpen={!!bookingDoctor}
          onClose={handleCloseBooking}
          title={bookingSuccessData ? '🎉 Appointment Confirmed!' : `Book with ${bookingDoctor.user.fullName}`}
          subtitle={
            bookingSuccessData
              ? 'Your booking is finalized and synced with calendar & email.'
              : `${bookingDoctor.specialization} • $${bookingDoctor.consultationFee} • ${bookingDoctor.slotDurationMinutes} min slot`
          }
          maxWidth="max-w-2xl"
        >
          {bookingSuccessData ? (
            /* Booking Success View */
            <div className="space-y-6 text-center py-4">
              <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto shadow-inner">
                <CheckCircle2 className="w-10 h-10" />
              </div>

              <div>
                <h4 className="text-xl font-bold text-slate-900">You're all set!</h4>
                <p className="text-xs text-slate-500 mt-1">
                  A confirmation email with an iCalendar invite has been sent to your email.
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-left text-xs space-y-2">
                <div className="flex justify-between py-1 border-b border-slate-200">
                  <span className="text-slate-500">Doctor:</span>
                  <span className="font-bold text-slate-800">{bookingDoctor.user.fullName} ({bookingDoctor.specialization})</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-200">
                  <span className="text-slate-500">Date & Time:</span>
                  <span className="font-bold text-slate-800">
                    {format(new Date(bookingSuccessData.startTime), 'EEEE, MMMM d, yyyy • hh:mm a')}
                  </span>
                </div>
                {bookingSuccessData.aiUrgency && (
                  <div className="flex justify-between py-1 items-center">
                    <span className="text-slate-500">AI Triage Level:</span>
                    <UrgencyBadge urgency={bookingSuccessData.aiUrgency} />
                  </div>
                )}
              </div>

              {/* Action Buttons: Add to Google Calendar & Download .ics */}
              <div className="flex flex-col sm:flex-row gap-3 justify-center">
                {bookingSuccessData.googleCalendarLink && (
                  <a
                    href={bookingSuccessData.googleCalendarLink}
                    target="_blank"
                    rel="noreferrer"
                    className="px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-sm transition-all"
                  >
                    <ExternalLink className="w-4 h-4" />
                    <span>Add to Google Calendar</span>
                  </a>
                )}

                <a
                  href={ApiService.getIcsDownloadUrl(bookingSuccessData.id)}
                  download
                  className="px-4 py-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-800 text-xs font-bold flex items-center justify-center gap-2 transition-all shadow-xs"
                >
                  <Download className="w-4 h-4 text-slate-600" />
                  <span>Download .ics File</span>
                </a>
              </div>

              <button
                type="button"
                onClick={handleCloseBooking}
                className="w-full py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold"
              >
                Close & Return to Dashboard
              </button>
            </div>
          ) : (
            /* Booking Form View */
            <div className="space-y-6">
              {bookingError && (
                <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{bookingError}</span>
                </div>
              )}

              {/* Step 1: Interactive Slot Picker */}
              <SlotPicker
                doctorId={bookingDoctor.id}
                onSlotSelected={(slot) => setSelectedSlot(slot)}
              />

              {/* Step 2: Patient Symptom Form with Live AI Pre-Triage */}
              {selectedSlot && (
                <div className="border-t border-slate-200 pt-5 space-y-4 animate-in fade-in duration-200">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-xs font-bold text-slate-800">
                        Describe Your Symptoms or Reason for Visit *
                      </label>
                      <span className="text-[11px] text-teal-600 font-semibold flex items-center gap-1">
                        <Sparkles className="w-3 h-3" />
                        AI Pre-Visit Triage Enabled
                      </span>
                    </div>
                    <textarea
                      rows={3}
                      value={symptoms}
                      onChange={(e) => setSymptoms(e.target.value)}
                      placeholder="e.g. Mild headache and persistent dry cough for the past 4 days. Worse in the morning..."
                      className="w-full p-3 rounded-xl border border-slate-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 resize-none"
                    />
                  </div>

                  {/* Real-Time AI Symptom Pre-Analysis Card */}
                  {isAnalyzingSymptoms ? (
                    <div className="p-3 rounded-xl bg-teal-50/50 border border-teal-100 flex items-center gap-2 text-xs text-teal-700">
                      <div className="w-3.5 h-3.5 border-2 border-teal-600 border-t-transparent rounded-full animate-spin" />
                      <span>AI is assessing symptoms and generating doctor questions...</span>
                    </div>
                  ) : aiPreview ? (
                    <div className="p-4 rounded-2xl bg-teal-50/60 border border-teal-200/80 text-xs space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-teal-900 flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5 text-teal-600" />
                          AI Pre-Visit Assessment
                        </span>
                        <UrgencyBadge urgency={aiPreview.urgency} />
                      </div>
                      <p className="text-slate-700">
                        <strong className="text-slate-900">Chief Complaint:</strong> {aiPreview.chiefComplaint}
                      </p>
                      <div>
                        <p className="font-bold text-slate-900 mb-1">Doctor's Suggested Diagnostic Questions:</p>
                        <ul className="list-disc pl-4 space-y-1 text-slate-600">
                          {aiPreview.suggestedQuestions.map((q, idx) => (
                            <li key={idx}>{q}</li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  ) : null}

                  {/* Final Confirmation Button */}
                  <button
                    type="button"
                    disabled={isSubmitting || !symptoms.trim()}
                    onClick={handleConfirmBooking}
                    className="w-full py-3 px-4 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-xs font-bold shadow-md shadow-teal-600/25 transition-all flex items-center justify-center gap-2"
                  >
                    {isSubmitting ? (
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Confirm & Schedule Appointment</span>
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          )}
        </Modal>
      )}
    </div>
  );
};
