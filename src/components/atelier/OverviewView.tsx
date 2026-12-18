import { useState, useEffect } from 'react';
import { 
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, 
  PieChart, Pie, BarChart, Bar 
} from 'recharts';
import { api } from '../../api/client';
import type { Reward } from '../../types/loyalty';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import { CHART_SERIES, tokenColor } from '../../styles/tokens';

interface Analytics {
  tierDistribution: Record<string, number>;
  servicePopularity: Record<string, number>;
  totalRedemptions?: number;
  fulfilledRedemptions?: number;
  completedBookings?: number;
  cancelledBookings?: number;
  noShowBookings?: number;
  economyVelocity?: string;
  dailyData: {
    date: string;
    revenue: number;
    appointments: number;
  }[];
}

const COLORS = CHART_SERIES;

export function OverviewView() {
  const { t } = useTranslation();
  const { token } = useAuth();
  const [stats, setStats] = useState({ redemptions: 0, activeRewards: 0, velocity: '0.0x' });
  const [analytics, setAnalytics] = useState<Analytics | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      api.get<Reward[]>('/rewards', { token: token ?? undefined }),
      api.get<Analytics>('/analytics/summary', { token: token ?? undefined })
    ])
    .then(([rewards, summary]) => {
      setStats({
        redemptions: summary.totalRedemptions ?? 0,
        activeRewards: rewards.filter((r) => r.isActive).length,
        velocity: summary.economyVelocity ?? '0.0x',
      });
      setAnalytics(summary);
      setLoading(false);
    })
    .catch((err: unknown) => {
      console.error("Failed to fetch analytics", err);
      setLoading(false);
    });
  }, [token]);

  if (loading) {
    return (
      <div className="space-y-16 animate-pulse">
        <div className="h-20 bg-zinc-100 dark:bg-zinc-800 w-1/3"></div>
        <div className="grid grid-cols-3 gap-px bg-zinc-200 dark:bg-zinc-800 border border-hairline-strong">
          <div className="h-40 bg-surface-card"></div>
          <div className="h-40 bg-surface-card"></div>
          <div className="h-40 bg-surface-card"></div>
        </div>
        <div className="h-96 bg-zinc-50 dark:bg-zinc-900/50"></div>
      </div>
    );
  }

  const tierData = analytics?.tierDistribution ? Object.entries(analytics.tierDistribution).map(([name, value], index) => ({ 
    name: t(`data.tiers.${name}`, { defaultValue: name }), 
    value,
    fill: COLORS[index % COLORS.length]
  })) : [];
  const serviceData = analytics?.servicePopularity ? Object.entries(analytics.servicePopularity).map(([name, value]) => ({ 
    name: t(`data.services.${name}`, { defaultValue: name }), 
    value 
  })) : [];

  return (
    <div className="space-y-16">
      <header>
        <h2 className="font-serif text-4xl md:text-5xl mb-4 font-light tracking-tight text-black dark:text-white">{t('atelier.overview.title')}</h2>
        <p className="text-ink-faint font-sans max-w-md leading-relaxed">{t('atelier.overview.welcome')}</p>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-px bg-zinc-200 dark:bg-zinc-800 border border-hairline-strong">
        {[
          {
            label: t('atelier.overview.total_redemptions'),
            value: stats.redemptions.toString(),
            trend: `${String(analytics?.fulfilledRedemptions ?? 0)} ${t('atelier.history.redeemed')}`,
          },
          {
            label: t('atelier.overview.active_rewards'),
            value: stats.activeRewards.toString(),
            trend: t('atelier.overview.stable'),
          },
          {
            label: t('atelier.overview.economy_velocity'),
            value: stats.velocity,
            trend: `${String(analytics?.completedBookings ?? 0)} ${t('data.status.COMPLETED')}`,
          },
        ].map((stat, i) => (
          <div key={i} className="p-10 bg-surface-card hover:bg-zinc-50 dark:hover:bg-zinc-900 transition-colors group">
            <p className="text-[10px] uppercase tracking-[0.2em] text-ink-faint mb-6 group-hover:text-gold transition-colors">{stat.label}</p>
            <div className="flex justify-between items-end">
              <h3 className="font-serif text-4xl font-light text-black dark:text-white">{stat.value}</h3>
              <span className="text-xs font-medium px-2 py-1 bg-black dark:bg-white text-white dark:text-black rounded-none">{stat.trend}</span>
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-16">
        <div className="bg-surface-card border border-zinc-100 dark:border-zinc-800 p-8 space-y-8">
          <h4 className="text-[10px] uppercase tracking-[0.2em] text-ink-faint font-bold">{t('atelier.overview.revenue_volume')}</h4>
          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={analytics?.dailyData}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="currentColor" className="text-zinc-100 dark:text-zinc-800" />
                <XAxis 
                  dataKey="date" 
                  tick={{fontSize: 10, fill: tokenColor.slate}} 
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(val: string) => val.split('-').slice(1).join('/')}
                />
                <YAxis yAxisId="left" tick={{fontSize: 10, fill: tokenColor.slate}} axisLine={false} tickLine={false} />
                <YAxis yAxisId="right" orientation="right" tick={{fontSize: 10, fill: tokenColor.slate}} axisLine={false} tickLine={false} />
                <Tooltip 
                  contentStyle={{borderRadius: '0', border: `1px solid ${tokenColor.hairlineStrong}`, backgroundColor: tokenColor.surfaceCard, fontFamily: 'Inter'}}
                  itemStyle={{fontSize: '12px', fontWeight: 'bold'}}
                />
                <Line 
                  yAxisId="left"
                  type="monotone" 
                  dataKey="revenue" 
                  stroke={CHART_SERIES[0]}
                  strokeWidth={2}
                  dot={false}
                  activeDot={{ r: 4, stroke: CHART_SERIES[0], strokeWidth: 2, fill: tokenColor.surfaceCard }}
                />
                <Line 
                  yAxisId="right"
                  type="monotone" 
                  dataKey="appointments" 
                  stroke="currentColor" 
                  className="text-black dark:text-white"
                  strokeWidth={2} 
                  dot={false} 
                  activeDot={{ r: 4, stroke: 'currentColor', strokeWidth: 2, fill: tokenColor.surfaceCard }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <div className="bg-surface-card border border-zinc-100 dark:border-zinc-800 p-8 space-y-8">
            <h4 className="text-[10px] uppercase tracking-[0.2em] text-ink-faint font-bold">{t('atelier.overview.tier_distribution')}</h4>
            <div className="h-[200px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={tierData}
                    innerRadius={60}
                    outerRadius={80}
                    paddingAngle={5}
                    dataKey="value"
                    stroke="none"
                  />
                  <Tooltip contentStyle={{borderRadius: '0', border: `1px solid ${tokenColor.hairlineStrong}`}} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-surface-card border border-zinc-100 dark:border-zinc-800 p-8 space-y-8">
            <h4 className="text-[10px] uppercase tracking-[0.2em] text-ink-faint font-bold">{t('atelier.overview.service_popularity')}</h4>
            <div className="h-[200px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={serviceData} layout="vertical">
                  <XAxis type="number" hide />
                  <YAxis 
                    dataKey="name" 
                    type="category" 
                    tick={{fontSize: 10, fill: tokenColor.slate}} 
                    axisLine={false} 
                    tickLine={false}
                    width={80}
                  />
                  <Tooltip contentStyle={{borderRadius: '0', border: `1px solid ${tokenColor.hairlineStrong}`}} cursor={{fill: 'currentColor', className: 'text-zinc-50 dark:text-zinc-900'}} />
                  <Bar dataKey="value" fill={CHART_SERIES[0]} radius={[0, 2, 2, 0]} barSize={12} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
