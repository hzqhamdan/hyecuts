import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Award, X } from 'lucide-react';
import type { Badge, UserBadge } from '../../types/loyalty';

interface BadgeShowcaseProps {
  badges: Badge[];
  userBadges: UserBadge[];
}

const BadgeShowcase = ({ badges, userBadges }: BadgeShowcaseProps) => {
  const { t } = useTranslation();
  const [showAll, setShowAll] = useState(false);

  return (
    <section>
      <div className="flex items-end justify-between mb-10">
        <div>
          <h3 className="font-serif text-3xl md:text-4xl uppercase tracking-tighter mb-2">{t('lounge.archive_title')}</h3>
          <p className="font-sans text-ink-muted text-sm tracking-wide">{t('lounge.archive_subtitle')}</p>
        </div>
        <Award className="w-6 h-6 opacity-40 dark:opacity-60" />
      </div>

      <div className="flex flex-col gap-6">
        <div className="flex flex-wrap gap-3 md:gap-4">
          {badges.slice(0, 5).map(badge => {
            const unlocked = userBadges.some(ub => ub.badgeId === badge.id);
            return (
              <div
                key={badge.id}
                className={`px-4 md:px-6 py-3 md:py-4 border transition-all ${
                  unlocked ? 'border-black dark:border-white text-black dark:text-white bg-surface-card' : 'border-neutral-200 dark:border-zinc-800 text-neutral-400 dark:text-zinc-600 opacity-40 bg-surface-card'
                }`}
              >
                <div className="font-serif text-xs md:text-sm uppercase tracking-widest leading-none">
                  {t(`data.badges.${badge.name}.name`, { defaultValue: badge.name })}
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-2">
          <button
            type="button"
            onClick={() => { setShowAll(true); }}
            className="text-[10px] md:text-xs uppercase tracking-widest text-ink-muted hover:text-black dark:hover:text-white border-b border-transparent hover:border-black dark:hover:border-white transition-colors font-bold"
          >
            {t('lounge.view_collection')}
          </button>
        </div>
      </div>

      {showAll && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="bg-surface-card border border-hairline w-full max-w-2xl max-h-[80vh] overflow-y-auto p-8 relative shadow-overlay">
            <button
              type="button"
              onClick={() => { setShowAll(false); }}
              aria-label="Close"
              className="absolute top-6 right-6 text-ink-muted hover:text-black dark:hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>
            <h3 className="font-serif text-3xl uppercase tracking-tighter mb-2">{t('lounge.archive_title')}</h3>
            <p className="text-xs text-ink-muted mb-8">{t('lounge.archive_subtitle')}</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {badges.map((badge) => {
                const earned = userBadges.find((ub) => ub.badgeId === badge.id);
                return (
                  <div
                    key={badge.id}
                    className={`p-5 border ${earned ? 'border-gold bg-gold/5' : 'border-hairline opacity-50'}`}
                  >
                    <div className="flex justify-between items-start gap-2 mb-2">
                      <span className="font-serif text-base uppercase tracking-tight text-black dark:text-white">
                        {t(`data.badges.${badge.name}.name`, { defaultValue: badge.name })}
                      </span>
                      <span className="text-[9px] uppercase tracking-widest font-bold text-ink-faint">
                        {badge.category}
                      </span>
                    </div>
                    <p className="text-xs text-ink-muted">
                      {t(`data.badges.${badge.name}.description`, { defaultValue: badge.description })}
                    </p>
                    {earned && (
                      <p className="text-[9px] uppercase tracking-widest text-gold font-bold mt-3">
                        Unlocked {new Date(earned.earnedAt).toLocaleDateString()}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

export default BadgeShowcase;
