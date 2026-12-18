import { motion, AnimatePresence } from 'framer-motion';
import { Check, X, Star, MessageSquare, ShieldCheck, User } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { api } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import type { ReviewItem } from '../../types/loyalty';
import { firstNonEmpty } from '../../utils/text';

export function ReviewQueue() {
  const { t } = useTranslation();
  const { token } = useAuth();
  const queryClient = useQueryClient();

  const { data: reviews = [], isLoading } = useQuery<ReviewItem[]>({
    queryKey: ['pending-reviews', token],
    queryFn: () => api.get<ReviewItem[]>('/reviews/pending', { token: token ?? undefined }),
  });

  const moderateMutation = useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: 'approve' | 'reject' }) =>
      api.put<ReviewItem>(`/reviews/${id}/${decision}`, { token: token ?? undefined }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['pending-reviews', token] });
    },
  });

  return (
    <div className="space-y-16">
      <header>
        <h2 className="font-serif text-5xl mb-4 font-light text-black dark:text-white">{t('atelier.nav.reviews', { defaultValue: 'Review Queue' })}</h2>
        <p className="text-ink-faint font-sans uppercase tracking-widest text-[11px]">{t('atelier.reviews.subtitle', { defaultValue: 'Post-Service Feedback & Asset Validation' })}</p>
      </header>

      <div className="space-y-px bg-zinc-200 dark:bg-zinc-800 border border-hairline-strong">
        <AnimatePresence mode="popLayout">
          {isLoading ? (
            <div className="p-20 bg-surface-card text-center text-ink-faint uppercase tracking-widest text-xs">
              {t('lounge.retrieving_assets')}
            </div>
          ) : reviews.length === 0 ? (
            <motion.div
              initial={{ opacity: 0 }} animate={{ opacity: 1 }}
              className="p-20 bg-surface-card text-center text-ink-faint uppercase tracking-widest text-xs"
            >
              {t('atelier.reviews.no_pending', { defaultValue: 'No pending reviews for validation.' })}
            </motion.div>
          ) : (
            reviews.map(review => (
              <motion.div
                key={review.id}
                layout
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 20 }}
                className="p-10 bg-surface-card flex flex-col md:flex-row gap-12 group hover:bg-zinc-50 dark:hover:bg-zinc-900 transition-colors"
              >
                <div className="flex-1 space-y-8">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 rounded-full bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center text-ink-faint">
                        <User size={24} />
                      </div>
                      <div>
                        <h3 className="font-serif text-xl italic text-black dark:text-white">
                          {firstNonEmpty(review.user.fullName, review.user.email) ?? 'Member'}
                        </h3>
                        <p className="text-[10px] text-ink-faint uppercase tracking-tight font-bold">{review.user.email}</p>
                      </div>
                    </div>
                    <div className="flex gap-1 text-gold">
                      {Array.from({ length: 5 }, (_, i) => (
                        <Star key={i} size={14} fill={i < review.rating ? 'currentColor' : 'none'} />
                      ))}
                    </div>
                  </div>

                  <div className="relative">
                    <MessageSquare className="absolute -left-8 top-0 text-zinc-100 dark:text-zinc-900" size={48} />
                    <p className="relative z-10 text-zinc-600 dark:text-zinc-400 font-sans leading-relaxed italic">
                      "{review.comment}"
                    </p>
                  </div>

                  <div className="flex items-center gap-4 text-[10px] uppercase tracking-widest text-ink-faint font-bold">
                    <span className="flex items-center gap-2"><ShieldCheck size={12} className="text-gold" /> {t('atelier.reviews.pending_validation', { defaultValue: 'Pending Validation' })}</span>
                    <span>•</span>
                    <span>{new Date(review.createdAt).toLocaleDateString()}</span>
                  </div>
                </div>

                <div className="flex md:flex-col justify-center gap-4">
                  <button
                    onClick={() => { moderateMutation.mutate({ id: review.id, decision: 'approve' }); }}
                    disabled={moderateMutation.isPending}
                    className="w-full md:w-48 py-4 bg-black dark:bg-white text-white dark:text-black text-[10px] uppercase tracking-widest font-bold hover:bg-zinc-800 dark:hover:bg-zinc-200 transition-all flex items-center justify-center gap-3 disabled:opacity-50"
                  >
                    <Check size={14} /> {t('atelier.reviews.approve', { defaultValue: 'Approve (+25 pts)' })}
                  </button>
                  <button
                    onClick={() => { moderateMutation.mutate({ id: review.id, decision: 'reject' }); }}
                    disabled={moderateMutation.isPending}
                    className="w-full md:w-48 py-4 border border-hairline-strong text-ink-faint text-[10px] uppercase tracking-widest font-bold hover:border-red-200 dark:hover:border-red-900 hover:text-danger transition-all flex items-center justify-center gap-3 disabled:opacity-50"
                  >
                    <X size={14} /> {t('atelier.reviews.reject', { defaultValue: 'Reject' })}
                  </button>
                </div>
              </motion.div>
            ))
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
