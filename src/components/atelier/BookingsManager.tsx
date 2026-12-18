import { useState } from 'react';
import { User, Clock, Calendar, CheckCircle2, UserX, XCircle, Check } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import type { Booking } from '../../types/loyalty';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';

import { api } from '../../api/client';
import { firstNonEmpty } from '../../utils/text';

// A guest booking has no user, so its name and email are the ones the guest
// gave when booking.
function customerName(booking: Booking): string {
  return firstNonEmpty(booking.user?.fullName, booking.user?.email, booking.guestName) ?? '';
}

function customerEmail(booking: Booking): string {
  return firstNonEmpty(booking.user?.email, booking.guestEmail) ?? '';
}

export function BookingsManager() {
  const { t } = useTranslation();
  const { token } = useAuth();
  const queryClient = useQueryClient();
  const [busyBookingId, setBusyBookingId] = useState<string | null>(null);

  const { data: bookings = [], isLoading } = useQuery<Booking[]>({
    queryKey: ['bookings', token],
    queryFn: () =>
      api.get<Booking[]>('/bookings/all', { token: token ?? undefined })
  });

  const transitionMutation = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'confirm' | 'complete' | 'no-show' | 'cancel' }) => {
      setBusyBookingId(id);
      return api.put(`/bookings/${id}/${action}`, { token: token ?? undefined });
    },
    onSettled: () => {
      setBusyBookingId(null);
      void queryClient.invalidateQueries({ queryKey: ['bookings', token] });
    }
  });

  const activeBookings = bookings.filter((b) => b.status === 'PENDING' || b.status === 'CONFIRMED');
  const completedBookings = bookings.filter((b) => b.status === 'COMPLETED').slice(0, 5);

  return (
    <div className="space-y-16">
      <header>
        <h2 className="font-serif text-5xl mb-4 font-light text-black dark:text-white">{t('atelier.bookings.active_title')}</h2>
        <p className="text-ink-faint font-sans uppercase tracking-widest text-[11px]">{t('atelier.bookings.management_subtitle')}</p>
      </header>

      <div className="grid grid-cols-1 gap-px bg-zinc-200 dark:bg-zinc-800 border border-hairline-strong">
        {isLoading ? (
          <div className="p-20 bg-surface-card text-center text-ink-faint uppercase tracking-widest text-xs">{t('atelier.bookings.accessing')}</div>
        ) : activeBookings.length === 0 ? (
          <div className="p-20 bg-surface-card text-center text-ink-faint uppercase tracking-widest text-xs">{t('atelier.bookings.no_pending')}</div>
        ) : (
          activeBookings.map(booking => {
            const isBusy = busyBookingId === booking.id;
            return (
              <div key={booking.id} className="p-10 bg-surface-card flex flex-col md:flex-row justify-between items-start md:items-center gap-8 group hover:bg-zinc-50 dark:hover:bg-zinc-900 transition-all">
                <div className="flex items-center gap-8">
                  <div className="p-4 bg-zinc-100 dark:bg-zinc-800 rounded-full text-ink-faint">
                    <User size={24} />
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center gap-3">
                      <h4 className="font-serif text-2xl italic text-black dark:text-white">{customerName(booking)}</h4>
                      <span className={`text-[9px] uppercase tracking-widest px-2 py-0.5 border font-bold ${
                        booking.status === 'CONFIRMED' ? 'border-gold text-gold' : 'border-hairline text-ink-faint'
                      }`}>
                        {t(`data.status.${booking.status}`, { defaultValue: booking.status })}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-4 text-[10px] uppercase tracking-widest text-ink-faint font-bold">
                      <span className="flex items-center gap-1"><Clock size={12} /> {new Date(booking.appointmentTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                      <span className="flex items-center gap-1"><Calendar size={12} /> {new Date(booking.appointmentTime).toLocaleDateString()}</span>
                      {booking.staffName && (
                        <span>{t('atelier.bookings.staff', { defaultValue: 'Barber' })}: {booking.staffName}</span>
                      )}
                      {booking.createdAt && (
                        <span className="ml-2 pl-4 border-l border-hairline-strong text-ink-faint">
                          {t('atelier.bookings.booked_at', { defaultValue: 'Booked' })}: {new Date(booking.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-black dark:text-white font-bold uppercase tracking-[0.2em] mt-2">{t(`data.services.${booking.service.name}`, { defaultValue: booking.service.name })}</p>
                  </div>
                </div>

                <div className="flex flex-col items-end gap-4 w-full md:w-auto">
                  <div className="text-right">
                    <span className="text-[10px] uppercase tracking-widest text-ink-faint block mb-1">{t('atelier.bookings.total_fee')}</span>
                    <span className="font-serif text-2xl text-black dark:text-white">RM {booking.totalPriceMyr.toString()}</span>
                  </div>
                  <div className="flex flex-wrap gap-2 w-full md:w-auto justify-end">
                    {booking.status === 'PENDING' && (
                      <button
                        onClick={() => { transitionMutation.mutate({ id: booking.id, action: 'confirm' }); }}
                        disabled={isBusy}
                        className="px-4 py-3 border border-hairline-strong text-black dark:text-white text-[10px] uppercase tracking-widest font-bold hover:border-black dark:hover:border-white transition-all flex items-center gap-1.5 disabled:opacity-50"
                      >
                        <Check size={13} /> {t('atelier.bookings.confirm', { defaultValue: 'Confirm' })}
                      </button>
                    )}
                    <button
                      onClick={() => { transitionMutation.mutate({ id: booking.id, action: 'complete' }); }}
                      disabled={isBusy}
                      className="px-6 py-3 bg-black dark:bg-white text-white dark:text-black text-[10px] uppercase tracking-widest font-bold hover:bg-zinc-800 dark:hover:bg-zinc-200 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      <CheckCircle2 size={14} /> {isBusy ? t('atelier.bookings.completing') : t('atelier.bookings.complete_award')}
                    </button>
                    <button
                      onClick={() => { transitionMutation.mutate({ id: booking.id, action: 'no-show' }); }}
                      disabled={isBusy}
                      className="px-4 py-3 border border-hairline-strong text-ink-muted hover:text-danger hover:border-red-300 text-[10px] uppercase tracking-widest font-bold transition-all flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <UserX size={13} /> {t('atelier.bookings.no_show', { defaultValue: 'No-Show' })}
                    </button>
                    <button
                      onClick={() => { transitionMutation.mutate({ id: booking.id, action: 'cancel' }); }}
                      disabled={isBusy}
                      className="px-4 py-3 border border-hairline-strong text-ink-muted hover:text-danger hover:border-red-300 text-[10px] uppercase tracking-widest font-bold transition-all flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <XCircle size={13} /> {t('atelier.bookings.cancel', { defaultValue: 'Cancel' })}
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      <div className="mt-24">
        <h3 className="font-serif text-2xl italic mb-8 text-black dark:text-white">{t('atelier.bookings.completed_today')}</h3>
        <div className="space-y-4">
          {completedBookings.map(b => (
            <div key={b.id} className="p-6 border border-zinc-100 dark:border-zinc-800 flex justify-between items-center opacity-60">
              <div className="flex items-center gap-4">
                <CheckCircle2 size={16} className="text-success" />
                <span className="text-xs font-bold uppercase tracking-widest text-black dark:text-white">{customerEmail(b)}</span>
                <span className="text-xs text-ink-faint">— {t(`data.services.${b.service.name}`, { defaultValue: b.service.name })}</span>
              </div>
              <span className="font-mono text-[10px] text-ink-faint">{new Date(b.appointmentTime).toLocaleTimeString()}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
