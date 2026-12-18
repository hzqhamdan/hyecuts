import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Ticket, QrCode } from 'lucide-react';
import type { Voucher } from '../../types/loyalty';
import { api } from '../../api/client';

interface VouchersPanelProps {
  vouchers: Voucher[];
  userId: string;
  token?: string | null;
}

interface QrPayload {
  voucherId: string;
  token: string;
  expiresAt: string;
}

const VouchersPanel = ({ vouchers, userId, token }: VouchersPanelProps) => {
  const { t } = useTranslation();
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [qrData, setQrData] = useState<Partial<Record<string, QrPayload>>>({});
  const [loadingQr, setLoadingQr] = useState<string | null>(null);

  const toggleQr = async (voucherId: string) => {
    if (expandedId === voucherId) {
      setExpandedId(null);
      return;
    }
    setExpandedId(voucherId);
    if (qrData[voucherId]) return;
    setLoadingQr(voucherId);
    try {
      const payload = await api.get<QrPayload>(`/rewards/vouchers/${userId}/${voucherId}/qr`, {
        token: token ?? undefined,
      });
      setQrData((prev) => ({ ...prev, [voucherId]: payload }));
    } catch {
      // Fall back to displaying the plain voucher ID if QR endpoint is unavailable
      setQrData((prev) => ({
        ...prev,
        [voucherId]: { voucherId, token: voucherId, expiresAt: '' },
      }));
    } finally {
      setLoadingQr(null);
    }
  };

  if (vouchers.length === 0) return null;

  return (
    <section className="mt-16 pt-12 border-t border-hairline">
      <div className="flex items-end justify-between mb-8">
        <div>
          <h3 className="font-serif text-2xl md:text-3xl uppercase tracking-tighter mb-1">
            {t('lounge.vouchers_title', { defaultValue: 'Active Vouchers' })}
          </h3>
          <p className="font-sans text-ink-muted text-sm tracking-wide">
            {t('lounge.vouchers_subtitle', { defaultValue: 'Present your code or QR at the studio' })}
          </p>
        </div>
        <Ticket className="w-5 h-5 text-gold" />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {vouchers.map((voucher) => {
          const isActive = voucher.status === 'ACTIVE';
          const isOpen = expandedId === voucher.id;
          const qr = qrData[voucher.id];
          return (
            <div
              key={voucher.id}
              className={`p-6 border bg-surface-card transition-colors ${
                isActive ? 'border-hairline-strong' : 'border-hairline opacity-60'
              }`}
            >
              <div className="flex justify-between items-start gap-4 mb-3">
                <div>
                  <span className="font-mono text-[10px] uppercase tracking-widest text-gold font-bold block mb-1">
                    {voucher.id}
                  </span>
                  <h4 className="font-serif text-lg uppercase tracking-tight text-black dark:text-white">
                    {t(`data.rewards.${voucher.reward.title}.title`, { defaultValue: voucher.reward.title })}
                  </h4>
                </div>
                <span className={`text-[9px] uppercase tracking-widest px-2 py-1 border font-bold ${
                  isActive ? 'border-gold text-gold' : 'border-hairline text-ink-faint'
                }`}>
                  {voucher.status}
                </span>
              </div>

              {voucher.expiresAt && (
                <p className="text-[10px] uppercase tracking-widest text-ink-faint mb-4">
                  Expires: {new Date(voucher.expiresAt).toLocaleDateString()}
                </p>
              )}

              {isActive && (
                <div>
                  <button
                    type="button"
                    onClick={() => { void toggleQr(voucher.id); }}
                    className="inline-flex items-center gap-2 text-[10px] uppercase tracking-widest font-bold border border-hairline-strong px-4 py-2 hover:border-black dark:hover:border-white transition-colors"
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    {isOpen
                      ? t('lounge.hide_qr', { defaultValue: 'Hide Code' })
                      : t('lounge.show_qr', { defaultValue: 'Show Code & QR' })}
                  </button>

                  {isOpen && (
                    <div className="mt-4 p-4 bg-neutral-50 dark:bg-zinc-900 border border-hairline text-center space-y-2">
                      {loadingQr === voucher.id ? (
                        <p className="text-[10px] uppercase tracking-widest text-ink-muted">
                          {t('login.processing')}
                        </p>
                      ) : (
                        <>
                          <div className="font-mono text-lg font-bold tracking-[0.25em] text-black dark:text-white">
                            {voucher.id}
                          </div>
                          {qr?.token && qr.token !== voucher.id && (
                            <p className="font-mono text-[9px] text-ink-faint break-all select-all">
                              {qr.token}
                            </p>
                          )}
                          {qr?.expiresAt && (
                            <p className="text-[9px] uppercase tracking-widest text-ink-muted">
                              Valid until {new Date(qr.expiresAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </p>
                          )}
                        </>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
};

export default VouchersPanel;
