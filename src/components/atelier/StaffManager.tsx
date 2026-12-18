import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { User, Clock, Plus, X, Save, ShieldCheck, Trash2 } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { TEAM_MEMBERS, BUSINESS_HOURS } from '../../data/hyecuts';
import { api } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import type { StaffMember } from '../../types/loyalty';

interface StaffProfile {
  id: string;
  name: string;
  role: string;
  schedule: Record<string, string>;
  isActive: boolean;
}

const DEFAULT_SCHEDULE: Record<string, string> = BUSINESS_HOURS.reduce<Record<string, string>>((acc, curr) => {
  acc[curr.day] = curr.hours;
  return acc;
}, {});

function parseSchedule(json: string | null): Record<string, string> {
  if (!json) return { ...DEFAULT_SCHEDULE };
  try {
    const parsed = JSON.parse(json) as Record<string, string>;
    return { ...DEFAULT_SCHEDULE, ...parsed };
  } catch {
    return { ...DEFAULT_SCHEDULE };
  }
}

const FALLBACK_STAFF: StaffProfile[] = TEAM_MEMBERS.map((m, idx) => ({
  id: `staff-${String(idx)}`,
  name: m.name,
  role: m.role,
  schedule: { ...DEFAULT_SCHEDULE },
  isActive: true,
}));

export function StaffManager() {
  const { t } = useTranslation();
  const { token } = useAuth();
  const queryClient = useQueryClient();

  const { data: apiStaff } = useQuery<StaffMember[]>({
    queryKey: ['staff-roster', token],
    queryFn: () => api.get<StaffMember[]>('/staff', { token: token ?? undefined }),
    retry: false,
  });

  const staff: StaffProfile[] =
    apiStaff && apiStaff.length > 0
      ? apiStaff.map((s) => ({
          id: s.id,
          name: s.name,
          role: s.role,
          schedule: parseSchedule(s.scheduleJson),
          isActive: s.isActive,
        }))
      : FALLBACK_STAFF;

  const [selectedStaff, setSelectedStaff] = useState<StaffProfile | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const [newRole, setNewRole] = useState('Master Barber');

  const createMutation = useMutation({
    mutationFn: () =>
      api.post<StaffMember>('/staff', {
        body: {
          name: newName.trim(),
          role: newRole.trim(),
          scheduleJson: JSON.stringify(DEFAULT_SCHEDULE),
          isActive: true,
        },
        token: token ?? undefined,
      }),
    onSuccess: () => {
      setNewName('');
      setNewRole('Master Barber');
      setIsAdding(false);
      void queryClient.invalidateQueries({ queryKey: ['staff-roster', token] });
    },
  });

  const updateMutation = useMutation({
    mutationFn: (updated: StaffProfile) =>
      api.put<StaffMember>(`/staff/${updated.id}`, {
        body: {
          name: updated.name,
          role: updated.role,
          scheduleJson: JSON.stringify(updated.schedule),
          isActive: updated.isActive,
        },
        token: token ?? undefined,
      }),
    onSuccess: () => {
      setSelectedStaff(null);
      void queryClient.invalidateQueries({ queryKey: ['staff-roster', token] });
    },
  });

  const deactivateMutation = useMutation({
    mutationFn: (id: string) =>
      api.del<StaffMember>(`/staff/${id}`, { token: token ?? undefined }),
    onSuccess: () => {
      setSelectedStaff(null);
      void queryClient.invalidateQueries({ queryKey: ['staff-roster', token] });
    },
  });

  const activeDaysCount = (schedule: Record<string, string>) =>
    Object.values(schedule).filter((h) => h.trim() !== '' && h.toLowerCase() !== 'closed').length;

  return (
    <div className="space-y-16">
      <header className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6">
        <div>
          <h2 className="font-serif text-5xl mb-4 font-light text-black dark:text-white">{t('atelier.nav.staff_manager', { defaultValue: 'Staff Roster' })}</h2>
          <p className="text-ink-faint font-sans uppercase tracking-widest text-[11px]">{t('atelier.staff.subtitle', { defaultValue: 'Team & Availability Roster' })}</p>
        </div>
        <button
          onClick={() => { setIsAdding(true); }}
          className="px-8 py-3 bg-black dark:bg-white text-white dark:text-black text-[10px] uppercase tracking-widest font-bold hover:bg-zinc-800 dark:hover:bg-zinc-200 transition-all flex items-center gap-2"
        >
          <Plus size={14} /> {t('atelier.staff.add_member', { defaultValue: 'Add Specialist' })}
        </button>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
        {staff.map(member => (
          <motion.div
            key={member.id}
            whileHover={{ y: -4 }}
            className="group relative bg-surface-card border border-zinc-100 dark:border-zinc-800 p-10 hover:border-black dark:hover:border-white transition-all cursor-pointer"
            onClick={() => { setSelectedStaff(member); }}
          >
            <div className="absolute top-10 right-10">
              <ShieldCheck size={16} className={member.isActive ? 'text-gold' : 'text-zinc-200 dark:text-zinc-700'} />
            </div>

            <div className="w-16 h-16 rounded-full bg-zinc-50 dark:bg-zinc-900 flex items-center justify-center text-ink-faint mb-8 group-hover:bg-black dark:group-hover:bg-white group-hover:text-white dark:group-hover:text-black transition-colors">
              <User size={32} />
            </div>

            <div className="space-y-2">
              <h3 className="font-serif text-2xl italic text-black dark:text-white">{member.name}</h3>
              <p className="text-[10px] uppercase tracking-widest text-ink-faint font-bold">{t(`data.roles.${member.role}`, { defaultValue: member.role })}</p>
            </div>

            <div className="mt-8 pt-8 border-t border-zinc-50 dark:border-zinc-800 flex justify-between items-center text-[10px] uppercase tracking-widest text-ink-faint">
              <span className="flex items-center gap-2"><Clock size={12} /> {t('atelier.staff.schedule', { defaultValue: 'Schedule' })}</span>
              <span className="text-black dark:text-white font-bold">{activeDaysCount(member.schedule)} {t('data.days.Days', { defaultValue: 'Days' })}</span>
            </div>
          </motion.div>
        ))}
      </div>

      {/* Add Specialist Modal */}
      <AnimatePresence>
        {isAdding && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-6">
            <motion.div
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => { setIsAdding(false); }}
              className="absolute inset-0 bg-black/60 dark:bg-black/80 backdrop-blur-md"
            />
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }}
              className="relative w-full max-w-md bg-surface-card shadow-overlay p-10 space-y-6"
            >
              <button
                onClick={() => { setIsAdding(false); }}
                aria-label="Close"
                className="absolute top-6 right-6 p-2 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-full text-black dark:text-white"
              >
                <X size={18} />
              </button>
              <h3 className="font-serif text-3xl italic text-black dark:text-white">
                {t('atelier.staff.add_member', { defaultValue: 'Add Specialist' })}
              </h3>
              <div className="space-y-4">
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => { setNewName(e.target.value); }}
                  placeholder="Specialist Name"
                  className="w-full p-3 border border-hairline-strong bg-transparent text-sm focus:outline-none focus:border-black dark:focus:border-white"
                />
                <input
                  type="text"
                  value={newRole}
                  onChange={(e) => { setNewRole(e.target.value); }}
                  placeholder="Role (e.g. Master Barber)"
                  className="w-full p-3 border border-hairline-strong bg-transparent text-sm focus:outline-none focus:border-black dark:focus:border-white"
                />
              </div>
              <div className="flex gap-3 pt-2">
                <button
                  onClick={() => { createMutation.mutate(); }}
                  disabled={!newName.trim() || !newRole.trim() || createMutation.isPending}
                  className="flex-1 py-4 bg-black dark:bg-white text-white dark:text-black text-[10px] uppercase tracking-widest font-bold disabled:opacity-40"
                >
                  {createMutation.isPending ? t('login.processing') : t('atelier.staff.save', { defaultValue: 'Save Profile' })}
                </button>
                <button
                  onClick={() => { setIsAdding(false); }}
                  className="px-6 py-4 border border-hairline-strong text-[10px] uppercase tracking-widest text-ink-faint"
                >
                  {t('atelier.loyalty.cancel')}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Edit Specialist Modal */}
      <AnimatePresence>
        {selectedStaff && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-6">
            <motion.div
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => { setSelectedStaff(null); }}
              className="absolute inset-0 bg-black/60 dark:bg-black/80 backdrop-blur-md"
            />
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }}
              className="relative w-full max-w-2xl bg-surface-card shadow-overlay p-12 overflow-y-auto max-h-[90vh]"
            >
              <button
                onClick={() => { setSelectedStaff(null); }}
                aria-label="Close"
                className="absolute top-8 right-8 p-2 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-full transition-all text-black dark:text-white"
              >
                <X size={20} />
              </button>

              <div className="space-y-12">
                <header className="flex items-center gap-8 border-b border-zinc-100 dark:border-zinc-800 pb-12">
                  <div className="w-20 h-24 bg-zinc-50 dark:bg-zinc-900 flex items-center justify-center text-zinc-200 dark:text-zinc-700">
                    <User size={48} />
                  </div>
                  <div className="space-y-2 flex-1">
                    <input
                      type="text"
                      value={selectedStaff.name}
                      onChange={e => { setSelectedStaff({ ...selectedStaff, name: e.target.value }); }}
                      className="font-serif text-4xl italic focus:outline-none w-full bg-transparent text-black dark:text-white border-b border-transparent focus:border-zinc-200"
                    />
                    <input
                      type="text"
                      value={selectedStaff.role}
                      onChange={e => { setSelectedStaff({ ...selectedStaff, role: e.target.value }); }}
                      className="text-[10px] uppercase tracking-[0.3em] text-gold font-bold bg-transparent focus:outline-none w-full"
                    />
                  </div>
                </header>

                <section className="space-y-8">
                  <div className="flex items-center justify-between">
                    <h4 className="text-[10px] uppercase tracking-[0.2em] font-bold text-ink-faint">{t('atelier.staff.availability', { defaultValue: 'Availability Schedule' })}</h4>
                    <button
                      type="button"
                      onClick={() => { setSelectedStaff({ ...selectedStaff, schedule: { ...DEFAULT_SCHEDULE } }); }}
                      className="text-[9px] uppercase tracking-widest text-gold font-bold hover:underline"
                    >
                      {t('atelier.staff.reset_default', { defaultValue: 'Reset to Studio Default' })}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-4">
                    {Object.entries(selectedStaff.schedule).map(([day, hours]) => (
                      <div key={day} className="flex items-center justify-between p-4 bg-zinc-50 dark:bg-zinc-900 border border-zinc-100 dark:border-zinc-800 transition-colors">
                        <span className="text-[10px] uppercase tracking-widest font-bold w-24 text-black dark:text-white">{t(`data.days.${day}`, { defaultValue: day })}</span>
                        <input
                          type="text"
                          value={hours}
                          onChange={e => {
                            const newSched = { ...selectedStaff.schedule };
                            newSched[day] = e.target.value;
                            setSelectedStaff({ ...selectedStaff, schedule: newSched });
                          }}
                          className="flex-1 bg-transparent text-xs text-right focus:outline-none border-b border-transparent focus:border-zinc-300 dark:focus:border-zinc-600 px-2 text-zinc-600 dark:text-zinc-400"
                        />
                      </div>
                    ))}
                  </div>
                </section>

                <div className="pt-8 flex gap-4">
                  <button
                    onClick={() => { updateMutation.mutate(selectedStaff); }}
                    disabled={updateMutation.isPending}
                    className="flex-1 py-4 bg-black dark:bg-white text-white dark:text-black text-[10px] uppercase tracking-widest font-bold hover:bg-zinc-800 dark:hover:bg-zinc-200 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    <Save size={14} /> {t('atelier.staff.save', { defaultValue: 'Save Profile' })}
                  </button>
                  {selectedStaff.isActive && !selectedStaff.id.startsWith('staff-') && (
                    <button
                      onClick={() => { deactivateMutation.mutate(selectedStaff.id); }}
                      disabled={deactivateMutation.isPending}
                      className="px-6 py-4 border border-red-200 dark:border-red-900 text-danger text-[10px] uppercase tracking-widest font-bold flex items-center gap-2"
                    >
                      <Trash2 size={14} /> Deactivate
                    </button>
                  )}
                  <button
                    onClick={() => { setSelectedStaff(null); }}
                    className="px-8 py-4 border border-hairline-strong text-ink-faint text-[10px] uppercase tracking-widest font-bold hover:border-black dark:hover:border-white hover:text-black dark:hover:text-white transition-all"
                  >
                    {t('atelier.loyalty.cancel')}
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
