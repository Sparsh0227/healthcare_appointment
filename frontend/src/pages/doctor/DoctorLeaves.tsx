import React, { useState, useEffect } from 'react';
import { ApiService } from '../../services/api';
import { DoctorLeave } from '../../types';
import { Calendar, Plus, Trash2, AlertTriangle, CheckCircle2, ShieldAlert } from 'lucide-react';
import { format } from 'date-fns';

export const DoctorLeaves: React.FC = () => {
  const [leaves, setLeaves] = useState<DoctorLeave[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [reason, setReason] = useState<string>('');
  const [isApplying, setIsApplying] = useState<boolean>(false);
  const [impactMessage, setImpactMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const fetchLeaves = async () => {
    setIsLoading(true);
    try {
      const res = await ApiService.listLeaves();
      setLeaves(res.leaves || []);
    } catch (err) {
      console.error('Failed to load leaves:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchLeaves();
  }, []);

  const handleApplyLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!startDate || !endDate) return;

    setIsApplying(true);
    setImpactMessage(null);
    setErrorMessage(null);

    try {
      const res = await ApiService.applyLeave({
        startDate: new Date(startDate).toISOString(),
        endDate: new Date(endDate).toISOString(),
        reason,
      });

      setImpactMessage(res.message);
      setStartDate('');
      setEndDate('');
      setReason('');
      fetchLeaves();
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to apply leave');
    } finally {
      setIsApplying(false);
    }
  };

  const handleCancelLeave = async (id: string) => {
    if (!confirm('Are you sure you want to cancel this leave record?')) return;
    try {
      await ApiService.cancelLeave(id);
      fetchLeaves();
    } catch (err: any) {
      alert(err.message || 'Failed to cancel leave');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="mb-8">
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">Manage Availability & Leaves</h1>
        <p className="text-xs text-slate-500 mt-1">
          Block dates on your schedule. Conflicting patient bookings will be automatically resolved and notified.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Apply Leave Form */}
        <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm h-fit">
          <h2 className="text-sm font-bold text-slate-900 mb-4 flex items-center gap-2">
            <Calendar className="w-4 h-4 text-teal-600" />
            Apply for Scheduled Leave
          </h2>

          {impactMessage && (
            <div className="mb-4 p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>{impactMessage}</span>
            </div>
          )}

          {errorMessage && (
            <div className="mb-4 p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          <form onSubmit={handleApplyLeave} className="space-y-4 text-xs">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Start Date *</label>
              <input
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full p-2.5 rounded-xl border border-slate-200 font-medium focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">End Date *</label>
              <input
                type="date"
                required
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full p-2.5 rounded-xl border border-slate-200 font-medium focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Reason (Optional)</label>
              <textarea
                rows={2}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Medical conference, Annual holiday..."
                className="w-full p-2.5 rounded-xl border border-slate-200 font-medium focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 resize-none"
              />
            </div>

            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900 flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <p>
                <strong>Automatic Conflict Resolution:</strong> All appointments in this timeframe will be cancelled and patients will receive an alert email with 1-click reschedule links.
              </p>
            </div>

            <button
              type="submit"
              disabled={isApplying}
              className="w-full py-2.5 px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold shadow-md shadow-teal-600/20 transition-all flex items-center justify-center gap-2"
            >
              {isApplying ? (
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                <>
                  <Plus className="w-4 h-4" />
                  <span>Apply & Resolve Conflicts</span>
                </>
              )}
            </button>
          </form>
        </div>

        {/* Existing Leaves List */}
        <div className="lg:col-span-2 space-y-4">
          <h2 className="text-sm font-bold text-slate-800 uppercase tracking-wider">
            Scheduled Leave Records ({leaves.length})
          </h2>

          {isLoading ? (
            <div className="flex flex-col items-center justify-center py-20 gap-3 text-slate-400">
              <div className="w-8 h-8 border-3 border-teal-600 border-t-transparent rounded-full animate-spin"></div>
              <p className="text-xs font-semibold">Loading leave schedule...</p>
            </div>
          ) : leaves.length === 0 ? (
            <div className="text-center py-12 bg-white rounded-3xl border border-slate-200 p-8">
              <Calendar className="w-12 h-12 text-slate-300 mx-auto mb-3" />
              <h3 className="text-base font-bold text-slate-800">No Leaves Scheduled</h3>
              <p className="text-xs text-slate-500 mt-1">You are fully available according to your working hours.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {leaves.map((l) => (
                <div
                  key={l.id}
                  className="p-5 rounded-3xl bg-white border border-slate-200 shadow-sm flex items-center justify-between gap-4"
                >
                  <div className="space-y-1 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900 text-sm">
                        {format(new Date(l.startDate), 'MMM d, yyyy')} - {format(new Date(l.endDate), 'MMM d, yyyy')}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                        {l.status}
                      </span>
                    </div>
                    <p className="text-slate-500">{l.reason || 'No specific reason provided'}</p>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleCancelLeave(l.id)}
                    className="p-2 text-rose-500 hover:bg-rose-50 rounded-xl transition-colors shrink-0"
                    title="Delete Leave"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
