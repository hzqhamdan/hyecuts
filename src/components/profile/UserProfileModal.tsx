import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, User, Scissors, ShieldAlert, Check } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import { api, ApiError } from '../../api/client';
import type { LoyaltyProfile } from '../../types/loyalty';
import { firstNonEmpty } from '../../utils/text';
import { formatMalaysianPhone } from '../../utils/phone';

interface UserProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  onExportData: () => void;
  onDeleteAccount: () => void;
  profile?: LoyaltyProfile | null;
  onProfileUpdate?: () => void;
}

type TabType = 'general' | 'hair' | 'security';

export default function UserProfileModal({ isOpen, onClose, onExportData, onDeleteAccount, profile, onProfileUpdate }: UserProfileModalProps) {
  const { t } = useTranslation();
  const { user, token } = useAuth();
  const [activeTab, setActiveTab] = useState<TabType>('general');

  // Avatar handling
  const [avatarPreview, setAvatarPreview] = useState<string | null>(firstNonEmpty(profile?.avatar) ?? null);

  // Form states
  const [formData, setFormData] = useState({
    username: firstNonEmpty(profile?.username, user?.username) ?? 'Client',
    fullName: firstNonEmpty(profile?.fullName) ?? 'Client',
    dob: firstNonEmpty(profile?.dob) ?? '1990-01-01',
    email: firstNonEmpty(profile?.email, user?.username) ?? 'client@hyecuts.com',
    phone: profile?.phone ?? '',
    hairType: firstNonEmpty(profile?.hairType) ?? 'straight',
    hairLength: firstNonEmpty(profile?.hairLength) ?? 'short',
    scalp: firstNonEmpty(profile?.hairScalp) ?? 'normal',
  });

  // Sync the form when the profile prop changes, during render rather than in an effect
  // (https://react.dev/learn/you-might-not-need-an-effect). Starting from undefined means
  // a profile that is already loaded on the first render is applied too, as before.
  const [syncedProfile, setSyncedProfile] = useState<LoyaltyProfile | null | undefined>(undefined);
  if (profile !== syncedProfile) {
    setSyncedProfile(profile);
    if (profile) {
      setFormData({
        username: profile.username || profile.email,
        fullName: profile.fullName || '',
        dob: profile.dob || '1990-01-01',
        email: profile.email,
        phone: profile.phone || '',
        hairType: profile.hairType || 'straight',
        hairLength: profile.hairLength || 'short',
        scalp: profile.hairScalp || 'normal',
      });
      setAvatarPreview(firstNonEmpty(profile.avatar) ?? null);
    }
  }
  
  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 1024 * 1024) {
        alert("Image size must be less than 1MB");
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        setAvatarPreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const [isSaved, setIsSaved] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showPasswordForm, setShowPasswordForm] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [passwordStatus, setPasswordStatus] = useState<{ type: 'idle' | 'saving' | 'success' | 'error'; message?: string }>({ type: 'idle' });
  const savedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (savedTimerRef.current !== null) {
        window.clearTimeout(savedTimerRef.current);
      }
    };
  }, []);

  if (!isOpen) return null;

  const handlePasswordSubmit = async (e: React.SyntheticEvent) => {
    e.preventDefault();
    setPasswordStatus({ type: 'saving' });
    try {
      await api.put('/auth/password', {
        body: { currentPassword, newPassword },
        token: token ?? undefined,
      });
      setCurrentPassword('');
      setNewPassword('');
      setPasswordStatus({
        type: 'success',
        message: t('profile_modal.security.password_updated', { defaultValue: 'Password updated successfully.' }),
      });
    } catch (err) {
      let msg = 'Failed to update password.';
      if (err instanceof ApiError) {
        try {
          const parsed = JSON.parse(err.message) as { message?: string; fieldErrors?: Record<string, string> } | null;
          const firstField = parsed?.fieldErrors ? Object.values(parsed.fieldErrors)[0] : undefined;
          msg = firstField ?? parsed?.message ?? err.message;
        } catch {
          msg = firstNonEmpty(err.message) ?? msg;
        }
      }
      setPasswordStatus({ type: 'error', message: msg });
    }
  };

  const handleSave = async () => {
    // The modal only opens in the lounge, which requires a signed-in user; the guard
    // keeps a missing id from becoming a request to /loyalty/profile/undefined.
    const userId = user?.id;
    if (!userId) return;
    setErrorMessage(null);
    try {
      await api.put(`/loyalty/profile/${userId}`, {
        body: {
          fullName: formData.fullName,
          email: formData.email.trim(),
          dob: formData.dob,
          phone: formData.phone,
          hairProfile: {
            type: formData.hairType,
            length: formData.hairLength,
            scalp: formData.scalp
          },
          avatar: avatarPreview
        },
        token: token ?? undefined
      });
      setIsSaved(true);
      onProfileUpdate?.();
      if (savedTimerRef.current !== null) window.clearTimeout(savedTimerRef.current);
      savedTimerRef.current = window.setTimeout(() => { setIsSaved(false); }, 2000);
    } catch (error: unknown) {
      console.error("Error updating profile", error);
      let msg = "Failed to update profile";
      if (error instanceof Error) {
        try {
          const errorData = JSON.parse(error.message) as { message?: unknown } | null;
          if (typeof errorData?.message === 'string' && errorData.message !== '') msg = errorData.message;
        } catch {
          msg = firstNonEmpty(error.message) ?? msg;
        }
      }
      setErrorMessage(msg);
    }
  };

  const getInitials = (name: string) => {
    return name.trim().slice(0, 2).toUpperCase();
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/90 backdrop-blur-sm p-0 sm:p-12"
      >
        <motion.div
          initial={{ y: 40, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 40, opacity: 0 }}
          className="bg-surface-card text-black dark:text-white w-full max-w-4xl max-h-[95vh] sm:h-[85vh] flex flex-col overflow-hidden shadow-overlay relative border border-hairline sm:rounded-none"
        >
          {/* Close button */}
          <button
            onClick={onClose}
            className="absolute top-4 right-4 z-20 text-zinc-400 hover:text-black dark:hover:text-white transition-colors"
          >
            <X className="w-5 h-5 sm:w-6 sm:h-6" />
          </button>

          {/* Mobile: compact profile row */}
          <div className="sm:hidden flex items-center gap-3 px-5 pt-5 pb-3 bg-neutral-50 dark:bg-zinc-900 border-b border-black/5 dark:border-white/5">
            <div className="relative group cursor-pointer shrink-0">
              <input type="file" accept="image/*" className="hidden" id="avatar-upload-mobile" onChange={handleImageChange} />
              <label htmlFor="avatar-upload-mobile" className="cursor-pointer block relative">
                {avatarPreview ? (
                  <img src={avatarPreview} alt="Avatar" className="w-10 h-10 rounded-full object-cover border border-hairline" />
                ) : (
                  <div className="w-10 h-10 bg-black dark:bg-white text-white dark:text-black flex items-center justify-center font-serif text-sm rounded-full">
                    {getInitials(formData.fullName || formData.username)}
                  </div>
                )}
              </label>
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="font-serif text-base uppercase tracking-tighter truncate">{formData.fullName || formData.username}</h2>
              <div className="text-[9px] uppercase tracking-widest text-ink-muted truncate">{profile?.currentTier ?? t('lounge.tier_label')}</div>
            </div>
          </div>

          {/* Mobile: horizontal tab pills */}
          <nav className="sm:hidden flex gap-1 px-5 py-3 bg-neutral-50 dark:bg-zinc-900 border-b border-black/5 dark:border-white/5 overflow-x-auto">
            {([
              { key: 'general' as TabType, icon: <User className="w-3.5 h-3.5" />, label: t('profile_modal.tabs.general') },
              { key: 'hair' as TabType, icon: <Scissors className="w-3.5 h-3.5" />, label: t('profile_modal.tabs.hair') },
              { key: 'security' as TabType, icon: <ShieldAlert className="w-3.5 h-3.5" />, label: t('profile_modal.tabs.security') },
            ]).map(tab => (
              <button
                key={tab.key}
                onClick={() => { setActiveTab(tab.key); }}
                className={`flex items-center gap-1.5 px-3 py-2 rounded text-[9px] font-bold uppercase tracking-[0.15em] whitespace-nowrap transition-colors ${
                  activeTab === tab.key
                    ? 'bg-black text-white dark:bg-white dark:text-black'
                    : 'text-zinc-500 hover:text-black dark:hover:text-white'
                }`}
              >
                {tab.icon}
                {tab.label}
              </button>
            ))}
          </nav>

          {/* Desktop sidebar + content row */}
          <div className="flex flex-1 flex-col sm:flex-row overflow-hidden">
            {/* Desktop sidebar */}
            <div className="hidden sm:flex sm:w-1/3 bg-neutral-50 dark:bg-zinc-900 border-r border-hairline p-6 lg:p-8 flex-col">
              <div className="mb-8 flex items-center gap-3 lg:gap-4">
                <div className="relative group cursor-pointer shrink-0">
                  <input type="file" accept="image/*" className="hidden" id="avatar-upload" onChange={handleImageChange} />
                  <label htmlFor="avatar-upload" className="cursor-pointer block relative">
                    {avatarPreview ? (
                      <img src={avatarPreview} alt="Avatar" className="w-14 h-14 lg:w-16 lg:h-16 rounded-full object-cover border border-hairline" />
                    ) : (
                      <div className="w-14 h-14 lg:w-16 lg:h-16 bg-black dark:bg-white text-white dark:text-black flex items-center justify-center font-serif text-lg lg:text-xl rounded-full">
                        {getInitials(formData.fullName || formData.username)}
                      </div>
                    )}
                    <div className="absolute inset-0 bg-black/50 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                      <span className="text-white text-[8px] uppercase tracking-widest">Edit</span>
                    </div>
                  </label>
                </div>
                <div className="min-w-0">
                  <h2 className="font-serif text-xl lg:text-2xl uppercase tracking-tighter truncate">{formData.fullName || formData.username}</h2>
                  <div className="text-[10px] uppercase tracking-widest text-ink-muted truncate">{profile?.currentTier ?? t('lounge.tier_label')}</div>
                </div>
              </div>

              <nav className="flex flex-col gap-1.5">
                {([
                  { key: 'general' as TabType, icon: <User className="w-4 h-4" />, label: t('profile_modal.tabs.general') },
                  { key: 'hair' as TabType, icon: <Scissors className="w-4 h-4" />, label: t('profile_modal.tabs.hair') },
                  { key: 'security' as TabType, icon: <ShieldAlert className="w-4 h-4" />, label: t('profile_modal.tabs.security') },
                ]).map(tab => (
                  <button
                    key={tab.key}
                    onClick={() => { setActiveTab(tab.key); }}
                    className={`flex items-center gap-3 text-left p-3 lg:p-4 transition-colors ${
                      activeTab === tab.key
                        ? 'bg-black text-white dark:bg-white dark:text-black'
                        : 'text-zinc-500 hover:bg-black/5 dark:hover:bg-white/5 hover:text-black dark:hover:text-white'
                    }`}
                  >
                    {tab.icon}
                    <span className="text-[10px] font-bold uppercase tracking-[0.2em]">{tab.label}</span>
                  </button>
                ))}
              </nav>
            </div>

            {/* Content Area */}
            <div className="flex-1 p-5 sm:p-8 lg:p-12 overflow-y-auto relative pb-24 sm:pb-8">
              <AnimatePresence mode="wait">
                {activeTab === 'general' && (
                  <motion.div
                    key="general"
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -20 }}
                    transition={{ duration: 0.3 }}
                    className="space-y-6 sm:space-y-8"
                  >
                    <h3 className="font-serif text-2xl sm:text-3xl uppercase tracking-tighter border-b border-hairline pb-3 sm:pb-4">
                      {t('profile_modal.tabs.general')}
                    </h3>

                    <div className="space-y-5 sm:space-y-6">
                      {errorMessage && (
                        <div className="p-3 sm:p-4 bg-red-50 dark:bg-red-900/10 border border-red-200 dark:border-red-900/30 text-red-700 dark:text-red-400 text-xs font-bold text-center">
                          {errorMessage}
                        </div>
                      )}
                      <div className="flex flex-col gap-1.5 sm:gap-2">
                        <label htmlFor="profile-fullname" className="text-[10px] uppercase tracking-widest text-ink-muted font-bold">{t('profile_modal.general.name')}</label>
                        <input
                          id="profile-fullname"
                          type="text"
                          value={formData.fullName}
                          onChange={(e) => { setFormData({ ...formData, fullName: e.target.value }); }}
                          className="bg-transparent border-b border-black/20 dark:border-white/20 py-2 text-sm focus:outline-none focus:border-black dark:focus:border-white transition-colors"
                        />
                      </div>
                      <div className="flex flex-col gap-1.5 sm:gap-2">
                        <label htmlFor="profile-dob" className="text-[10px] uppercase tracking-widest text-ink-muted font-bold">{t('profile_modal.general.dob')}</label>
                        <input
                          id="profile-dob"
                          type="date"
                          value={formData.dob}
                          onChange={(e) => { setFormData({ ...formData, dob: e.target.value }); }}
                          className="bg-transparent border-b border-black/20 dark:border-white/20 py-2 text-sm focus:outline-none focus:border-black dark:focus:border-white transition-colors"
                        />
                      </div>
                      <div className="flex flex-col gap-1.5 sm:gap-2">
                        <label htmlFor="profile-email" className="text-[10px] uppercase tracking-widest text-ink-muted font-bold">{t('profile_modal.general.email')}</label>
                        <input
                          id="profile-email"
                          type="email"
                          value={formData.email}
                          onChange={(e) => { setFormData({ ...formData, email: e.target.value }); }}
                          className="bg-transparent border-b border-black/20 dark:border-white/20 py-2 text-sm focus:outline-none focus:border-black dark:focus:border-white transition-colors"
                        />
                      </div>
                      <div className="flex flex-col gap-1.5 sm:gap-2">
                        <label htmlFor="profile-phone" className="text-[10px] uppercase tracking-widest text-ink-muted font-bold">{t('profile_modal.general.phone')}</label>
                        <div className="flex items-center border-b border-black/20 dark:border-white/20">
                          <span className="text-sm text-ink-faint mr-2">+60</span>
                          <input
                            id="profile-phone"
                            type="tel"
                            value={formData.phone.replace(/^\+60\s?/, '')}
                            onChange={(e) => {
                              setFormData({ ...formData, phone: formatMalaysianPhone(e.target.value) });
                            }}
                            placeholder="12-345 6789"
                            className="bg-transparent py-2 text-sm focus:outline-none w-full transition-colors"
                          />
                        </div>
                      </div>
                    </div>
                  </motion.div>
                )}

                {activeTab === 'hair' && (
                  <motion.div
                    key="hair"
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -20 }}
                    transition={{ duration: 0.3 }}
                    className="space-y-6 sm:space-y-8"
                  >
                    <h3 className="font-serif text-2xl sm:text-3xl uppercase tracking-tighter border-b border-hairline pb-3 sm:pb-4">
                      {t('profile_modal.tabs.hair')}
                    </h3>
                    <p className="text-xs text-ink-muted">
                      {t('profile_modal.hair.description')}
                    </p>

                    <div className="space-y-6 sm:space-y-0 sm:grid sm:grid-cols-2 sm:gap-6 lg:gap-8">
                      <div className="flex flex-col gap-2 sm:gap-3">
                        <label className="text-[10px] uppercase tracking-widest text-ink-muted font-bold">{t('profile_modal.hair.type')}</label>
                        <div className="flex flex-col gap-1.5 sm:gap-2">
                          {['straight', 'wavy', 'curly', 'coily'].map((type) => (
                            <label key={type} className="flex items-center gap-3 cursor-pointer group">
                              <div className={`w-4 h-4 rounded-full border flex items-center justify-center transition-colors shrink-0 ${formData.hairType === type ? 'border-black dark:border-white' : 'border-zinc-300 dark:border-zinc-700 group-hover:border-black/50 dark:group-hover:border-white/50'}`}>
                                {formData.hairType === type && <div className="w-2 h-2 bg-black dark:bg-gold rounded-full" />}
                              </div>
                              <span className="text-sm">{t(`profile_modal.hair.type_options.${type}`)}</span>
                              <input type="radio" name="hairType" value={type} checked={formData.hairType === type} onChange={() => { setFormData({ ...formData, hairType: type }); }} className="hidden" />
                            </label>
                          ))}
                        </div>
                      </div>

                      <div className="flex flex-col gap-2 sm:gap-3">
                        <label className="text-[10px] uppercase tracking-widest text-ink-muted font-bold">{t('profile_modal.hair.length')}</label>
                        <div className="flex flex-col gap-1.5 sm:gap-2">
                          {['short', 'medium', 'long'].map((len) => (
                            <label key={len} className="flex items-center gap-3 cursor-pointer group">
                              <div className={`w-4 h-4 rounded-full border flex items-center justify-center transition-colors shrink-0 ${formData.hairLength === len ? 'border-black dark:border-white' : 'border-zinc-300 dark:border-zinc-700 group-hover:border-black/50 dark:group-hover:border-white/50'}`}>
                                {formData.hairLength === len && <div className="w-2 h-2 bg-black dark:bg-gold rounded-full" />}
                              </div>
                              <span className="text-sm">{t(`profile_modal.hair.length_options.${len}`)}</span>
                              <input type="radio" name="hairLength" value={len} checked={formData.hairLength === len} onChange={() => { setFormData({ ...formData, hairLength: len }); }} className="hidden" />
                            </label>
                          ))}
                        </div>
                      </div>

                      <div className="flex flex-col gap-2 sm:gap-3 sm:col-span-2">
                        <label className="text-[10px] uppercase tracking-widest text-ink-muted font-bold">{t('profile_modal.hair.scalp')}</label>
                        <div className="flex flex-row flex-wrap gap-4 sm:gap-6">
                          {['normal', 'dry', 'oily', 'sensitive'].map((s) => (
                            <label key={s} className="flex items-center gap-3 cursor-pointer group">
                              <div className={`w-4 h-4 rounded-full border flex items-center justify-center transition-colors shrink-0 ${formData.scalp === s ? 'border-black dark:border-white' : 'border-zinc-300 dark:border-zinc-700 group-hover:border-black/50 dark:group-hover:border-white/50'}`}>
                                {formData.scalp === s && <div className="w-2 h-2 bg-black dark:bg-gold rounded-full" />}
                              </div>
                              <span className="text-sm">{t(`profile_modal.hair.scalp_options.${s}`)}</span>
                              <input type="radio" name="scalp" value={s} checked={formData.scalp === s} onChange={() => { setFormData({ ...formData, scalp: s }); }} className="hidden" />
                            </label>
                          ))}
                        </div>
                      </div>
                    </div>
                  </motion.div>
                )}

                {activeTab === 'security' && (
                  <motion.div
                    key="security"
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -20 }}
                    transition={{ duration: 0.3 }}
                    className="space-y-6 sm:space-y-8"
                  >
                    <h3 className="font-serif text-2xl sm:text-3xl uppercase tracking-tighter border-b border-hairline pb-3 sm:pb-4">
                      {t('profile_modal.tabs.security')}
                    </h3>

                    <div className="space-y-6 sm:space-y-8">
                      <div>
                        <h4 className="text-[10px] uppercase tracking-[0.2em] font-bold mb-3 sm:mb-4">{t('profile_modal.security.change_password')}</h4>
                        {!showPasswordForm ? (
                          <button
                            type="button"
                            onClick={() => { setShowPasswordForm(true); setPasswordStatus({ type: 'idle' }); }}
                            className="bg-transparent border border-black/20 dark:border-white/20 text-black dark:text-white hover:bg-black/5 dark:hover:bg-white/5 py-3 px-5 sm:px-6 text-[10px] uppercase tracking-widest transition-colors"
                          >
                            {t('profile_modal.security.change_password')}
                          </button>
                        ) : (
                          <form onSubmit={(e) => { void handlePasswordSubmit(e); }} className="space-y-4 max-w-md border border-hairline p-4">
                            {passwordStatus.type === 'error' && (
                              <div role="alert" className="text-xs text-danger font-bold">{passwordStatus.message}</div>
                            )}
                            {passwordStatus.type === 'success' && (
                              <div className="text-xs text-success font-bold">{passwordStatus.message}</div>
                            )}
                            <div className="flex flex-col gap-1">
                              <label htmlFor="profile-current-password" className="text-[10px] uppercase tracking-widest text-ink-muted font-bold">
                                {t('profile_modal.security.current_password', { defaultValue: 'Current Password' })}
                              </label>
                              <input
                                id="profile-current-password"
                                type="password"
                                value={currentPassword}
                                onChange={(e) => { setCurrentPassword(e.target.value); }}
                                required
                                className="bg-transparent border-b border-black/20 dark:border-white/20 py-2 text-sm focus:outline-none focus:border-black dark:focus:border-white"
                              />
                            </div>
                            <div className="flex flex-col gap-1">
                              <label htmlFor="profile-new-password" className="text-[10px] uppercase tracking-widest text-ink-muted font-bold">
                                {t('profile_modal.security.new_password', { defaultValue: 'New Password' })}
                              </label>
                              <input
                                id="profile-new-password"
                                type="password"
                                minLength={8}
                                maxLength={72}
                                value={newPassword}
                                onChange={(e) => { setNewPassword(e.target.value); }}
                                required
                                className="bg-transparent border-b border-black/20 dark:border-white/20 py-2 text-sm focus:outline-none focus:border-black dark:focus:border-white"
                              />
                            </div>
                            <div className="flex gap-3 pt-2">
                              <button
                                type="submit"
                                disabled={passwordStatus.type === 'saving'}
                                className="bg-black dark:bg-white text-white dark:text-black py-2.5 px-5 text-[10px] uppercase tracking-widest font-bold disabled:opacity-50"
                              >
                                {passwordStatus.type === 'saving'
                                  ? t('login.processing')
                                  : t('profile_modal.security.update_password', { defaultValue: 'Update Password' })}
                              </button>
                              <button
                                type="button"
                                onClick={() => { setShowPasswordForm(false); setPasswordStatus({ type: 'idle' }); }}
                                className="border border-hairline-strong py-2.5 px-4 text-[10px] uppercase tracking-widest text-ink-muted"
                              >
                                {t('atelier.loyalty.cancel')}
                              </button>
                            </div>
                          </form>
                        )}
                      </div>

                      <div className="pt-6 sm:pt-8 border-t border-black/5 dark:border-white/5">
                        <p className="font-sans text-xs text-ink-muted leading-relaxed mb-5 sm:mb-6">
                          {t('profile_modal.security.pdpa_description')}
                        </p>

                        <div className="space-y-3 sm:space-y-4">
                          <button
                            onClick={onExportData}
                            className="w-full text-left p-3 sm:p-4 border border-hairline-strong hover:border-black dark:hover:border-white hover:bg-neutral-50 dark:hover:bg-zinc-900 transition-colors"
                          >
                            <div className="text-[10px] uppercase tracking-widest font-bold mb-1">{t('profile_modal.security.export_data')}</div>
                            <div className="text-xs text-ink-muted">{t('profile_modal.security.export_data_desc')}</div>
                          </button>

                          <button
                            onClick={onDeleteAccount}
                            className="w-full text-left p-3 sm:p-4 border border-red-200 dark:border-red-900/50 hover:bg-red-50 dark:hover:bg-red-900/10 transition-colors group"
                          >
                            <div className="text-[10px] uppercase tracking-widest font-bold text-danger mb-1">{t('profile_modal.security.delete_account')}</div>
                            <div className="text-xs text-danger">{t('profile_modal.security.delete_account_desc')}</div>
                          </button>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Save Button */}
              {activeTab !== 'security' && (
                <div className="fixed sm:absolute bottom-0 left-0 right-0 p-4 sm:p-8 bg-gradient-to-t from-white via-white to-transparent dark:from-studio-black dark:via-studio-black flex justify-end z-10">
                  <button
                    onClick={() => { void handleSave(); }}
                    className="w-full sm:w-auto bg-black dark:bg-white text-white dark:text-black py-3.5 sm:py-4 px-6 sm:px-8 text-[10px] uppercase tracking-[0.2em] font-bold hover:bg-neutral-800 dark:hover:bg-neutral-200 transition-colors flex items-center justify-center gap-2"
                  >
                    {isSaved ? (
                      <>
                        <Check className="w-4 h-4" />
                        {t('profile_modal.general.success')}
                      </>
                    ) : (
                      t('profile_modal.general.save')
                    )}
                  </button>
                </div>
              )}
            </div>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
