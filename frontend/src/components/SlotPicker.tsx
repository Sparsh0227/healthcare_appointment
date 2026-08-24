import React, { useState, useEffect } from 'react';
import { format, addDays } from 'date-fns';
import { Calendar, Clock, AlertCircle, CheckCircle2, Lock } from 'lucide-react';
import { ApiService } from '../services/api';

interface SlotPickerProps {
  doctorId: string;
  onSlotSelected: (slot: { startTime: string; endTime: string; holdId?: string }) => void;
  onHoldExpired?: () => void;
}

export const SlotPicker: React.FC<SlotPickerProps> = ({
  doctorId,
  onSlotSelected,
  onHoldExpired,
}) => {
  const [selectedDate, setSelectedDate] = useState<string>(format(addDays(new Date(), 1), 'yyyy-MM-dd'));
  const [slots, setSlots] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isOnLeave, setIsOnLeave] = useState<boolean>(false);
  const [leaveReason, setLeaveReason] = useState<string>('');
  const [selectedSlot, setSelectedSlot] = useState<any | null>(null);
  const [holdId, setHoldId] = useState<string | null>(null);
  const [holdTimeLeft, setHoldTimeLeft] = useState<number | null>(null);
  const [holdError, setHoldError] = useState<string | null>(null);

  // Generate next 7 days for quick tab selection
  const nextDays = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(new Date(), i + 1);
    return {
      dateStr: format(d, 'yyyy-MM-dd'),
      dayName: format(d, 'EEE'),
      dayNum: format(d, 'd'),
      month: format(d, 'MMM'),
    };
  });

  const fetchSlots = async (date: string) => {
    setIsLoading(true);
    setHoldError(null);
    try {
      const res = await ApiService.getDoctorSlots(doctorId, date);
      setSlots(res.slots || []);
      setIsOnLeave(res.isDoctorOnLeave || false);
      setLeaveReason(res.leaveReason || '');
    } catch (err: any) {
      console.error('Failed to load slots:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (doctorId && selectedDate) {
      fetchSlots(selectedDate);
    }
  }, [doctorId, selectedDate]);

  // Hold Timer effect
  useEffect(() => {
    let interval: any;
    if (holdTimeLeft !== null && holdTimeLeft > 0) {
      interval = setInterval(() => {
        setHoldTimeLeft((prev) => (prev !== null && prev > 1 ? prev - 1 : 0));
      }, 1000);
    } else if (holdTimeLeft === 0) {
      setHoldError('Your 5-minute slot hold has expired. Please select a slot again.');
      setSelectedSlot(null);
      setHoldId(null);
      if (onHoldExpired) onHoldExpired();
      fetchSlots(selectedDate);
    }
    return () => clearInterval(interval);
  }, [holdTimeLeft]);

  const handleSelectSlot = async (slot: any) => {
    if (!slot.isAvailable && !slot.isHeldByYou) return;

    setHoldError(null);
    try {
      // Trigger atomic slot hold on backend
      const res = await ApiService.holdSlot(doctorId, slot.startTime, slot.endTime);
      if (res.success) {
        setSelectedSlot(slot);
        setHoldId(res.holdId);
        setHoldTimeLeft(5 * 60); // 5 minutes in seconds
        onSlotSelected({
          startTime: slot.startTime,
          endTime: slot.endTime,
          holdId: res.holdId,
        });
      }
    } catch (err: any) {
      setHoldError(err.message || 'Slot is currently unavailable or being reserved by someone else.');
      fetchSlots(selectedDate);
    }
  };

  const formatCountdown = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  };

  return (
    <div className="space-y-5">
      {/* Date Selector Tabs */}
      <div>
        <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
          Select Appointment Date
        </label>
        <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
          {nextDays.map((d) => {
            const isSelected = selectedDate === d.dateStr;
            return (
              <button
                key={d.dateStr}
                type="button"
                onClick={() => {
                  setSelectedDate(d.dateStr);
                  setSelectedSlot(null);
                }}
                className={`flex flex-col items-center justify-center p-2.5 rounded-xl border text-center transition-all ${
                  isSelected
                    ? 'border-teal-600 bg-teal-50/70 text-teal-900 ring-2 ring-teal-500/20 shadow-sm'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                }`}
              >
                <span className="text-xs font-medium text-slate-500">{d.dayName}</span>
                <span className="text-base font-bold my-0.5">{d.dayNum}</span>
                <span className="text-[10px] text-slate-400 font-medium">{d.month}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Doctor Leave Alert */}
      {isOnLeave && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          <div className="text-xs">
            <p className="font-bold">Doctor is unavailable on this date</p>
            <p className="mt-0.5 text-rose-700">{leaveReason || 'Doctor is on scheduled leave.'} Please choose another date.</p>
          </div>
        </div>
      )}

      {/* Hold Timer Alert */}
      {selectedSlot && holdTimeLeft !== null && holdTimeLeft > 0 && (
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-medium">
            <Clock className="w-4 h-4 text-amber-600 animate-spin" />
            <span>Slot held for you: <strong className="text-amber-800">{format(new Date(selectedSlot.startTime), 'hh:mm a')}</strong></span>
          </div>
          <div className="px-2.5 py-1 rounded-md bg-amber-200/80 font-mono text-xs font-bold text-amber-900">
            Expires in {formatCountdown(holdTimeLeft)}
          </div>
        </div>
      )}

      {/* Hold Error Banner */}
      {holdError && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{holdError}</span>
        </div>
      )}

      {/* Time Slots Grid */}
      <div>
        <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
          Available Time Slots
        </label>

        {isLoading ? (
          <div className="flex items-center justify-center py-10 text-slate-400 gap-2">
            <div className="w-5 h-5 border-2 border-teal-500 border-t-transparent rounded-full animate-spin"></div>
            <span className="text-xs">Loading available slots...</span>
          </div>
        ) : slots.length === 0 && !isOnLeave ? (
          <div className="text-center py-8 bg-slate-50 rounded-xl border border-dashed border-slate-200">
            <Calendar className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            <p className="text-xs font-medium text-slate-500">No available slots for this day. Doctor may not be scheduled.</p>
          </div>
        ) : (
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
            {slots.map((slot) => {
              const isSelected = selectedSlot?.startTime === slot.startTime;
              const formattedTime = format(new Date(slot.startTime), 'hh:mm a');
              const isUnavailable = !slot.isAvailable && !slot.isHeldByYou;

              return (
                <button
                  key={slot.startTime}
                  type="button"
                  disabled={isUnavailable}
                  onClick={() => handleSelectSlot(slot)}
                  className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs font-semibold transition-all ${
                    isSelected
                      ? 'bg-teal-600 text-white shadow-md shadow-teal-500/25 ring-2 ring-teal-600'
                      : isUnavailable
                      ? 'bg-slate-100 text-slate-400 border border-slate-200/80 cursor-not-allowed line-through opacity-60'
                      : 'bg-white border border-slate-200 text-slate-800 hover:border-teal-400 hover:bg-teal-50/50 shadow-sm'
                  }`}
                >
                  {isUnavailable && <Lock className="w-3 h-3 text-slate-400" />}
                  {isSelected && <CheckCircle2 className="w-3.5 h-3.5 text-white" />}
                  <span>{formattedTime}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
