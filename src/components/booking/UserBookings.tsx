import { useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowLeft, Calendar, Clock, Scissors, CalendarPlus, RefreshCw, XCircle, Star, User } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import { api, ApiError } from '../../api/client';
import { useNavigate } from 'react-router-dom';
import RescheduleModal from './RescheduleModal';

interface UserBooking {
  id: string;
  appointmentTime: string;
  status: string;
  totalPriceMyr: number;
  staffName?: string | null;
  createdAt?: string;
  service: {
    name: string;
    durationMinutes: number;
  };
}

// RFC 5545 TEXT escaping (BK-057) — without this, a service name containing
// CRLF can inject arbitrary lines (new VEVENT properties, even a second
// event) into the exported .ics file.
function escapeICSText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\r|\n/g, '\\n');
}

function generateICS(booking: UserBooking) {
  const startObj = new Date(booking.appointmentTime);
  const endObj = new Date(startObj.getTime() + (booking.service.durationMinutes || 30) * 60000);
  const formatDate = (date: Date) => date.toISOString().replace(/-|:|\.\d+/g, '');

  const icsContent = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Hyecuts Studio//Booking//EN',
    'BEGIN:VEVENT',
    `UID:${booking.id}@hyecuts.com`,
    `DTSTAMP:${formatDate(new Date())}`,
    `DTSTART:${formatDate(startObj)}`,
    `DTEND:${formatDate(endObj)}`,
    `SUMMARY:${escapeICSText(booking.service.name || 'Appointment')} at Hyecuts`,
    `DESCRIPTION:Your appointment for ${escapeICSText(booking.service.name || 'Service')} (${String(booking.service.durationMinutes || 30)} mins) at The Studio by Hyecuts.`,
    `LOCATION:3361 Jalan Sungai Penchala, Kuala Lumpur`,
    'END:VEVENT',
    'END:VCALENDAR'
  ].join('\r\n');

  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `hyecuts-appointment-${booking.id}.ics`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.URL.revokeObjectURL(url);
}

export default function UserBookings() {
  const navigate = useNavigate();
  const { t, i18n } = useTranslation();
  const { user, token } = useAuth();
  const queryClient = useQueryClient();
  const [rescheduleBookingId, setRescheduleBookingId] = useState<string | null>(null);
  const [reviewBookingId, setReviewBookingId] = useState<string | null>(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewedIds, setReviewedIds] = useState<Set<string>>(new Set());
  const [actionError, setActionError] = useState<string | null>(null);
  const USER_ID = user?.id ?? '00000000-0000-0000-0000-000000000000';

  const { data: bookings = [], isLoading } = useQuery<UserBooking[]>({
    queryKey: ['user-bookings', USER_ID],
    queryFn: () =>
      api.get<UserBooking[]>(`/bookings/user/${USER_ID}`, { token: token ?? undefined }),
    enabled: !!user?.id,
  });

  const cancelMutation = useMutation({
    mutationFn: (bookingId: string) =>
      api.put(`/bookings/${bookingId}/cancel`, { token: token ?? undefined }),
    onSuccess: () => {
      setActionError(null);
      void queryClient.invalidateQueries({ queryKey: ['user-bookings', USER_ID] });
    },
    onError: (err: unknown) => {
      const msg = err instanceof ApiError ? err.message : 'Failed to cancel booking.';
      setActionError(msg);
    },
  });

  const reviewMutation = useMutation({
    mutationFn: ({ bookingId, rating, comment }: { bookingId: string; rating: number; comment: string }) =>
      api.post('/reviews', {
        body: { bookingId, rating, comment },
        token: token ?? undefined,
      }),
    onSuccess: (_data, variables) => {
      setReviewedIds((prev) => new Set(prev).add(variables.bookingId));
      setReviewBookingId(null);
      setReviewRating(5);
      setReviewComment('');
      setActionError(null);
    },
    onError: (err: unknown) => {
      const msg = err instanceof ApiError ? err.message : 'Failed to submit review.';
      setActionError(msg);
    },
  });

  const handleCancelClick = (booking: UserBooking) => {
    const apptMs = new Date(booking.appointmentTime).getTime();
    const isWithin24h = apptMs - Date.now() <= 24 * 60 * 60 * 1000;
    const promptText = isWithin24h
      ? t('booking.cancel_confirm_late')
      : t('booking.cancel_confirm_free');
    if (window.confirm(promptText)) {
      cancelMutation.mutate(booking.id);
    }
  };

  const locale = i18n.language === 'ms' ? 'ms-MY' : 'en-MY';

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="min-h-screen bg-surface-card text-black dark:text-studio-white p-4 sm:p-6 md:p-12 font-sans transition-colors duration-500"
    >
      <nav className="flex justify-between items-center max-w-5xl mx-auto mb-10 sm:mb-16">
        <button
          onClick={() => { void navigate('/lounge'); }}
          className="flex items-center gap-2 sm:gap-3 text-[10px] uppercase tracking-[0.2em] text-ink-muted hover:text-black dark:hover:text-white transition-colors font-bold"
        >
          <ArrowLeft className="w-3 h-3" /> <span>{t('nav.return_lounge')}</span>
        </button>
        <div className="font-display text-lg sm:text-xl tracking-tighter uppercase font-medium italic text-black dark:text-white">
          {t('booking.my_appointments')}
        </div>
      </nav>

      <div className="max-w-5xl mx-auto">
        {actionError && (
          <div role="alert" className="mb-6 p-4 border border-red-300 bg-red-50 dark:bg-red-900/10 text-xs text-red-700 dark:text-red-400 font-bold">
            {actionError}
          </div>
        )}

        {isLoading ? (
          <div className="text-center py-20 text-ink-muted text-[10px] uppercase tracking-widest font-bold">
            {t('booking.loading_appointments')}
          </div>
        ) : bookings.length === 0 ? (
          <div className="text-center py-16 sm:py-20 border border-hairline-strong bg-neutral-50 dark:bg-zinc-900/50 transition-colors px-6">
            <Calendar className="w-12 h-12 mx-auto mb-4 text-zinc-300 dark:text-zinc-700" />
            <h2 className="font-display text-xl sm:text-2xl uppercase tracking-tighter mb-2 text-black dark:text-white">{t('booking.no_appointments')}</h2>
            <p className="text-xs sm:text-sm text-ink-muted mb-8 font-light italic">{t('booking.no_appointments_desc')}</p>
            <button
              onClick={() => { void navigate('/booking'); }}
              className="px-8 py-4 bg-black dark:bg-white text-white dark:text-black text-[10px] uppercase tracking-widest font-bold hover:bg-zinc-800 dark:hover:bg-zinc-200 transition-all active:scale-[0.98]"
            >
              {t('booking.book_appointment')}
            </button>
          </div>
        ) : (
          <div className="grid gap-6">
            {bookings.map((booking) => {
              const dateObj = new Date(booking.appointmentTime);
              const dateStr = dateObj.toLocaleDateString(locale, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
              const timeStr = dateObj.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
              const canModify = booking.status === 'PENDING' || booking.status === 'CONFIRMED';

              return (
                <div key={booking.id} className="border border-hairline-strong p-5 sm:p-6 bg-surface-card flex flex-col md:flex-row justify-between items-start md:items-center gap-6 hover:border-black dark:hover:border-white transition-all group">
                  <div className="w-full">
                    <div className="flex items-center gap-2 mb-4">
                      <span className={`text-[9px] sm:text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 border ${
                        booking.status === 'COMPLETED' ? 'border-green-200 text-success bg-green-50 dark:bg-green-900/10' :
                        booking.status === 'CANCELLED' || booking.status === 'NO_SHOW' ? 'border-red-200 text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-900/10' :
                        booking.status === 'CONFIRMED' ? 'border-gold text-gold bg-gold/10' :
                        'border-zinc-200 text-zinc-700 bg-zinc-50 dark:bg-zinc-800 dark:text-zinc-300'
                      }`}>
                        {t(`data.status.${booking.status}`, { defaultValue: booking.status })}
                      </span>
                    </div>
                    <h3 className="font-serif text-2xl sm:text-3xl italic tracking-tight mb-6 text-black dark:text-white group-hover:translate-x-1 transition-transform">
                      {t(`data.services.${booking.service.name}`, { defaultValue: booking.service.name || 'Service' })}
                    </h3>
                    <div className="flex flex-col sm:flex-row flex-wrap gap-4 sm:gap-6 text-[9px] sm:text-[10px] uppercase tracking-widest font-bold text-ink-faint">
                      <div className="flex items-center gap-2">
                        <Calendar className="w-3.5 h-3.5 text-gold" /> {dateStr}
                      </div>
                      <div className="flex items-center gap-2">
                        <Clock className="w-3.5 h-3.5 text-gold" /> {timeStr}
                      </div>
                      <div className="flex items-center gap-2">
                        <Scissors className="w-3.5 h-3.5 text-gold" /> {booking.service.durationMinutes || 0} {t('booking.mins')}
                      </div>
                      {booking.staffName && (
                        <div className="flex items-center gap-2">
                          <User className="w-3.5 h-3.5 text-gold" /> {booking.staffName}
                        </div>
                      )}
                      {booking.createdAt && (
                        <div className="flex items-center gap-2 opacity-60">
                          {t('booking.booked_label')}: {new Date(booking.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="text-left md:text-right w-full md:w-auto border-t md:border-t-0 border-zinc-100 dark:border-zinc-800 pt-5 md:pt-0 flex flex-col sm:flex-row md:flex-col justify-between items-start sm:items-end gap-4">
                    <div>
                      <div className="text-[10px] uppercase tracking-widest text-ink-faint mb-1 font-bold">{t('booking.total')}</div>
                      <div className="font-serif text-2xl sm:text-3xl text-black dark:text-white">RM {booking.totalPriceMyr.toFixed(2)}</div>
                    </div>
                    {canModify && (
                      <div className="flex flex-wrap gap-2 w-full sm:w-auto justify-end">
                        <button
                          onClick={() => { generateICS(booking); }}
                          className="p-3 border border-hairline-strong hover:border-black dark:hover:border-white transition-colors group/cal active:scale-95"
                          title="Add to Calendar"
                        >
                          <CalendarPlus className="w-4 h-4 text-ink-muted group-hover/cal:text-black dark:group-hover/cal:text-white" />
                        </button>
                        <button
                          onClick={() => { setRescheduleBookingId(booking.id); }}
                          className="flex items-center gap-2 px-4 py-3 border border-hairline-strong text-[10px] uppercase tracking-widest font-bold hover:bg-neutral-50 dark:hover:bg-zinc-900 transition-colors text-black dark:text-white active:scale-95"
                          title={t('booking.reschedule_btn')}
                        >
                          <RefreshCw className="w-3 h-3" /> {t('booking.reschedule_btn')}
                        </button>
                        <button
                          onClick={() => { handleCancelClick(booking); }}
                          disabled={cancelMutation.isPending}
                          className="flex items-center gap-2 px-4 py-3 border border-red-200 dark:border-red-900/50 text-[10px] uppercase tracking-widest font-bold text-danger hover:bg-red-50 dark:hover:bg-red-900/10 transition-colors disabled:opacity-50 active:scale-95"
                        >
                          <XCircle className="w-3 h-3" /> {t('booking.cancel_btn')}
                        </button>
                      </div>
                    )}
                    {booking.status === 'COMPLETED' && (
                      <div>
                        {reviewedIds.has(booking.id) ? (
                          <span className="text-[10px] uppercase tracking-widest text-success font-bold">
                            {t('booking.review_submitted')}
                          </span>
                        ) : (
                          <button
                            onClick={() => { setReviewBookingId(booking.id); }}
                            className="flex items-center gap-2 px-4 py-3 border border-hairline-strong text-[10px] uppercase tracking-widest font-bold hover:border-black dark:hover:border-white transition-colors text-black dark:text-white"
                          >
                            <Star className="w-3 h-3 text-gold" /> {t('booking.leave_review')}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <RescheduleModal
        isOpen={!!rescheduleBookingId}
        onClose={() => { setRescheduleBookingId(null); }}
        bookingId={rescheduleBookingId ?? ''}
        token={token}
        onSuccess={() => {
          void queryClient.invalidateQueries({ queryKey: ['user-bookings', USER_ID] });
        }}
      />

      {reviewBookingId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="bg-surface-card border border-hairline w-full max-w-md p-8 space-y-6 shadow-overlay">
            <h3 className="font-serif text-2xl uppercase tracking-tighter">{t('booking.leave_review')}</h3>
            <div className="flex gap-2">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => { setReviewRating(star); }}
                  aria-label={`Rate ${String(star)} stars`}
                  className="p-1 text-gold"
                >
                  <Star className="w-6 h-6" fill={star <= reviewRating ? 'currentColor' : 'none'} />
                </button>
              ))}
            </div>
            <textarea
              value={reviewComment}
              onChange={(e) => { setReviewComment(e.target.value); }}
              rows={4}
              placeholder="Share your experience at The Studio..."
              className="w-full p-3 border border-hairline-strong bg-transparent text-sm focus:outline-none focus:border-black dark:focus:border-white"
            />
            <div className="flex gap-3">
              <button
                onClick={() => {
                  reviewMutation.mutate({
                    bookingId: reviewBookingId,
                    rating: reviewRating,
                    comment: reviewComment,
                  });
                }}
                disabled={!reviewComment.trim() || reviewMutation.isPending}
                className="flex-1 py-3 bg-black dark:bg-white text-white dark:text-black text-[10px] uppercase tracking-widest font-bold disabled:opacity-40"
              >
                {reviewMutation.isPending ? t('login.processing') : t('booking.leave_review')}
              </button>
              <button
                onClick={() => { setReviewBookingId(null); }}
                className="px-5 py-3 border border-hairline-strong text-[10px] uppercase tracking-widest font-bold text-ink-muted"
              >
                {t('atelier.loyalty.cancel')}
              </button>
            </div>
          </div>
        </div>
      )}
    </motion.div>
  );
}
