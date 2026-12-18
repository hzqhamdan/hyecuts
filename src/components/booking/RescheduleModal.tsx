import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Calendar, Clock } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { api, ApiError } from '../../api/client';
import { fetchTakenTimes } from '../../api/availability';
import { minuteKey, nextDateForWeekday, toLocalIsoString } from '../../utils/datetime';
import { BUSINESS_HOURS, minutesOfDay, timesForDay } from '../../data/hyecuts';

interface RescheduleModalProps {
  isOpen: boolean;
  onClose: () => void;
  bookingId: string;
  onSuccess: () => void;
  token?: string | null;
}

export default function RescheduleModal({ isOpen, onClose, bookingId, onSuccess, token }: RescheduleModalProps) {
  const { t } = useTranslation();
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [selectedTime, setSelectedTime] = useState<string | null>(null);
  const [bookedTimes, setBookedTimes] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Reset form state whenever the modal opens or switches booking.
  const [trackedKey, setTrackedKey] = useState<string>('');
  const modalKey = isOpen ? bookingId : '';
  if (modalKey !== trackedKey) {
    setTrackedKey(modalKey);
    if (isOpen) {
      setSelectedDate(null);
      setSelectedTime(null);
      setBookedTimes([]);
      setErrorMessage(null);
    }
  }

  useEffect(() => {
    if (!selectedDate || !isOpen) return;
    const date = nextDateForWeekday(selectedDate);
    if (!date) return;

    // The previous day's slots don't apply to this one.
    setBookedTimes([]);
    let stale = false;
    // By calendar date, YYYY-MM-DD (BK-051).
    const day = toLocalIsoString(date).slice(0, 10);
    fetchTakenTimes(day, token ?? undefined).then(taken => {
      if (stale) return;
      const times = timesForDay(selectedDate).filter(time => {
        const minutes = minutesOfDay(time);
        if (minutes === null) return false;
        const at = new Date(date);
        at.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);
        return taken.has(minuteKey(at));
      });
      setBookedTimes(times);
      setSelectedTime(current => (current && times.includes(current) ? null : current));
    }).catch(console.error);
    return () => { stale = true; };
  }, [selectedDate, isOpen, token]);

  if (!isOpen) return null;

  const handleReschedule = async () => {
    if (!selectedDate || !selectedTime) return;

    setLoading(true);
    setErrorMessage(null);
    try {
      // Same date the booked-slot lookup above used.
      const date = nextDateForWeekday(selectedDate);
      if (!date) throw new Error('Invalid day');

      const totalMinutes = minutesOfDay(selectedTime);
      const hours = totalMinutes === null ? 0 : Math.floor(totalMinutes / 60);
      const minutes = totalMinutes === null ? 0 : totalMinutes % 60;
      date.setHours(hours, minutes, 0, 0);

      await api.put(`/bookings/${bookingId}/reschedule`, {
        // Local wall-clock, not toISOString() (BK-016) — the backend parses
        // this into a timezone-naive LocalDateTime, so sending UTC shifted
        // every reschedule by the client's offset.
        body: { newAppointmentTime: toLocalIsoString(date) },
        token: token ?? undefined
      });
      onSuccess();
      onClose();
    } catch (error) {
      console.error('Failed to reschedule', error);
      const message = error instanceof ApiError && error.message
        ? error.message
        : t('booking.reschedule_error', { defaultValue: 'Could not reschedule appointment. Please try another slot.' });
      setErrorMessage(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
      >
        <motion.div
          initial={{ scale: 0.9, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="bg-surface-card w-full max-w-lg p-8 relative"
        >
          <button onClick={onClose} aria-label="Close" className="absolute top-4 right-4 text-zinc-500 hover:text-black dark:hover:text-white">
            <X className="w-6 h-6" />
          </button>

          <h2 className="font-serif text-2xl uppercase tracking-tighter mb-6">
            {t('booking.reschedule_title', { defaultValue: 'Reschedule Appointment' })}
          </h2>

          {errorMessage && (
            <div role="alert" className="mb-4 p-3 border border-red-300 bg-red-50 dark:bg-red-900/10 text-xs text-red-700 dark:text-red-400 font-bold">
              {errorMessage}
            </div>
          )}

          <div className="space-y-6">
            <div>
              <label className="text-[10px] uppercase tracking-widest text-ink-muted font-bold mb-2 block flex items-center gap-2">
                <Calendar className="w-3 h-3" /> {t('booking.reschedule_select_date', { defaultValue: 'Select New Date' })}
              </label>
              <div className="flex gap-2 overflow-x-auto pb-2">
                {BUSINESS_HOURS.map((slot) => (
                  <button
                    key={slot.day}
                    onClick={() => {
                      setSelectedDate(slot.day);
                      // A time picked for another day may be outside this day's hours.
                      if (selectedTime && !timesForDay(slot.day).includes(selectedTime)) setSelectedTime(null);
                    }}
                    className={`p-3 border text-xs uppercase ${selectedDate === slot.day ? 'bg-black text-white dark:bg-white dark:text-black' : 'border-hairline-strong'}`}
                  >
                    {t(`data.days.${slot.day}`, { defaultValue: slot.day })}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-[10px] uppercase tracking-widest text-ink-muted font-bold mb-2 block flex items-center gap-2">
                <Clock className="w-3 h-3" /> {t('booking.reschedule_select_time', { defaultValue: 'Select New Time' })}
              </label>
              <div className="grid grid-cols-4 gap-2">
                {(selectedDate ? timesForDay(selectedDate) : []).map((time) => {
                  const isBooked = bookedTimes.includes(time);
                  return (
                    <button
                      key={time}
                      onClick={() => { if (!isBooked) setSelectedTime(time); }}
                      className={`p-2 border text-[10px] ${
                        isBooked ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-400 cursor-not-allowed' :
                        selectedTime === time ? 'bg-black text-white dark:bg-white dark:text-black' : 'border-hairline-strong'
                      }`}
                      disabled={isBooked}
                    >
                      {time} {isBooked && '(Booked)'}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              onClick={() => { void handleReschedule(); }}
              disabled={!selectedDate || !selectedTime || loading}
              className="w-full py-4 bg-black dark:bg-white text-white dark:text-black text-[10px] uppercase tracking-widest font-bold hover:opacity-90 disabled:opacity-50"
            >
              {loading ? t('login.processing', { defaultValue: 'Processing...' }) : t('booking.reschedule_confirm', { defaultValue: 'Confirm Reschedule' })}
            </button>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
