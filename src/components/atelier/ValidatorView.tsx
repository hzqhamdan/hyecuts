import React, { useState } from 'react';
import { ValidatorFocusMode } from './ValidatorFocusMode';
import { api, ApiError } from '../../api/client';
import { useAuth } from '../../context/AuthContext';

export function ValidatorView() {
  const { token } = useAuth();
  const [code, setCode] = useState('');
  const [state, setState] = useState<'idle' | 'granted' | 'denied'>('idle');
  const [detail, setDetail] = useState<string | null>(null);

  const handleValidate = (e: React.SyntheticEvent) => {
    e.preventDefault();
    if (!code.trim()) return;
    setDetail(null);

    void (async () => {
      try {
        const fulfilled = await api.post<{ id: string; reward?: { title?: string } }>(
          '/admin/redemptions/validate',
          {
            body: { code: code.trim() },
            token: token ?? undefined,
          }
        );
        setState('granted');
        setDetail(
          fulfilled.reward?.title
            ? `${fulfilled.id} — ${fulfilled.reward.title}`
            : fulfilled.id
        );
        setCode('');
      } catch (err) {
        setState('denied');
        let msg = 'Invalid or expired voucher code.';
        if (err instanceof ApiError) {
          try {
            const parsed = JSON.parse(err.message) as { message?: string } | null;
            if (parsed?.message) msg = parsed.message;
            else if (err.message) msg = err.message;
          } catch {
            if (err.message) msg = err.message;
          }
        }
        setDetail(msg);
      }
    })();
  };

  return (
    <div className="space-y-6">
      <ValidatorFocusMode
        code={code}
        setCode={(next) => {
          setCode(next);
          if (state !== 'idle') setState('idle');
        }}
        state={state}
        onValidate={handleValidate}
      />
      {detail && (
        <p
          role={state === 'denied' ? 'alert' : 'status'}
          className={`text-center text-xs uppercase tracking-widest font-bold ${
            state === 'granted' ? 'text-success' : 'text-danger'
          }`}
        >
          {detail}
        </p>
      )}
    </div>
  );
}
