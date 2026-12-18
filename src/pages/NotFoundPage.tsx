import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft } from 'lucide-react';

export default function NotFoundPage() {
  const navigate = useNavigate();
  const { t } = useTranslation();

  return (
    <div className="min-h-screen bg-surface-card text-black dark:text-studio-white flex flex-col items-center justify-center px-6 text-center font-sans">
      <span className="font-mono text-xs uppercase tracking-[0.4em] text-gold mb-4 font-bold">404</span>
      <h1 className="font-serif text-4xl sm:text-5xl uppercase tracking-tighter mb-4">
        {t('not_found.title', { defaultValue: 'Page Not Found' })}
      </h1>
      <p className="text-sm text-ink-muted max-w-md mb-10 italic">
        {t('not_found.subtitle', { defaultValue: 'The requested destination does not exist within The Studio.' })}
      </p>
      <button
        onClick={() => { void navigate('/'); }}
        className="inline-flex items-center gap-3 px-8 py-4 bg-black dark:bg-white text-white dark:text-black text-[10px] uppercase tracking-widest font-bold hover:opacity-90 transition-opacity"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        {t('not_found.return_home', { defaultValue: 'Return Home' })}
      </button>
    </div>
  );
}
