import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Sparkles, Scissors, Gift, CalendarCheck, Award } from 'lucide-react';
import type { BenefitsSummary } from '../../types/loyalty';

interface BenefitsPanelProps {
  benefits: BenefitsSummary | null;
  onClaimBeardTrim: () => Promise<void>;
  onClaimBirthdayBonus: () => Promise<void>;
}

const BenefitsPanel = ({ benefits, onClaimBeardTrim, onClaimBirthdayBonus }: BenefitsPanelProps) => {
  const { t } = useTranslation();
  const [busyAction, setBusyAction] = useState<'beard' | 'birthday' | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  if (!benefits) return null;

  const handleBeardTrim = async () => {
    setBusyAction('beard');
    setFeedback(null);
    try {
      await onClaimBeardTrim();
      setFeedback('Monthly complimentary beard trim claimed.');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to claim benefit.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleBirthday = async () => {
    setBusyAction('birthday');
    setFeedback(null);
    try {
      await onClaimBirthdayBonus();
      setFeedback(`+${String(benefits.birthdayBonusPoints)} birthday bonus points awarded.`);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to claim birthday bonus.');
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <section className="mt-16 pt-12 border-t border-hairline">
      <div className="flex items-end justify-between mb-8">
        <div>
          <h3 className="font-serif text-2xl md:text-3xl uppercase tracking-tighter mb-1">
            {t('lounge.benefits_title', { defaultValue: 'Tier Privileges' })}
          </h3>
          <p className="font-sans text-ink-muted text-sm tracking-wide">
            {t('lounge.benefits_subtitle', { defaultValue: 'Active perks unlocked by your status' })}
          </p>
        </div>
        <Sparkles className="w-5 h-5 text-gold" />
      </div>

      {feedback && (
        <div role="status" className="mb-6 p-3 border border-gold/40 bg-gold/5 text-xs font-medium text-black dark:text-white">
          {feedback}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="p-5 border border-hairline bg-surface-card flex items-start gap-4">
          <Award className="w-4 h-4 text-gold mt-0.5 shrink-0" />
          <div>
            <p className="text-[10px] uppercase tracking-widest font-bold text-black dark:text-white">
              Points Multiplier
            </p>
            <p className="text-xs text-ink-muted mt-1">
              {benefits.insiderBonusPercent > 0
                ? `+${String(benefits.insiderBonusPercent)}% bonus points on every completed service`
                : 'Earn 1 point per MYR spent (unlock +10% at Insider)'}
            </p>
          </div>
        </div>

        <div className="p-5 border border-hairline bg-surface-card flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <Scissors className="w-4 h-4 text-gold mt-0.5 shrink-0" />
            <div>
              <p className="text-[10px] uppercase tracking-widest font-bold text-black dark:text-white">
                Monthly Beard Trim
              </p>
              <p className="text-xs text-ink-muted mt-1">
                {benefits.canRedeemBeardTrim
                  ? 'Complimentary beard trim ready to claim this month.'
                  : benefits.lastBeardTrimRedeemed
                    ? `Claimed on ${benefits.lastBeardTrimRedeemed}`
                    : 'Unlocked at Artisan tier and above.'}
              </p>
            </div>
          </div>
          {benefits.canRedeemBeardTrim && (
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => { void handleBeardTrim(); }}
              className="px-3 py-2 bg-black dark:bg-white text-white dark:text-black text-[9px] uppercase tracking-widest font-bold whitespace-nowrap disabled:opacity-50"
            >
              {busyAction === 'beard' ? t('login.processing') : t('lounge.claim_benefit', { defaultValue: 'Claim Privilege' })}
            </button>
          )}
        </div>

        <div className="p-5 border border-hairline bg-surface-card flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <Gift className="w-4 h-4 text-gold mt-0.5 shrink-0" />
            <div>
              <p className="text-[10px] uppercase tracking-widest font-bold text-black dark:text-white">
                Birthday Bonus (+{benefits.birthdayBonusPoints} pts)
              </p>
              <p className="text-xs text-ink-muted mt-1">
                {benefits.canRedeemBirthdayBonus
                  ? 'Your birthday month bonus is ready to claim!'
                  : 'Available during your birth month at Connoisseur tier and above.'}
              </p>
            </div>
          </div>
          {benefits.canRedeemBirthdayBonus && (
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => { void handleBirthday(); }}
              className="px-3 py-2 bg-black dark:bg-white text-white dark:text-black text-[9px] uppercase tracking-widest font-bold whitespace-nowrap disabled:opacity-50"
            >
              {busyAction === 'birthday' ? t('login.processing') : t('lounge.claim_benefit', { defaultValue: 'Claim Privilege' })}
            </button>
          )}
        </div>

        <div className="p-5 border border-hairline bg-surface-card flex items-start gap-4">
          <CalendarCheck className="w-4 h-4 text-gold mt-0.5 shrink-0" />
          <div>
            <p className="text-[10px] uppercase tracking-widest font-bold text-black dark:text-white">
              Priority Booking & Patron Perk
            </p>
            <p className="text-xs text-ink-muted mt-1">
              {benefits.canRedeemQuarterlyService
                ? 'Active Patron quarterly complimentary voucher ready in your portfolio.'
                : benefits.hasPriorityBooking
                  ? 'Priority booking access active.'
                  : 'Priority access unlocks at Connoisseur; quarterly service at Patron.'}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
};

export default BenefitsPanel;
