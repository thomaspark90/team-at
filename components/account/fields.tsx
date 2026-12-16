'use client';

import type { InputHTMLAttributes } from 'react';

// 로그인 · 가입 신청 · 비밀번호 변경이 함께 쓰는 입력 칸 — 작은 라벨 + 밑줄 입력, 틀리면 칸 바로 아래에 문구.
type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'> & { label: string; value: string; onValue: (v: string) => void; error?: string | null };

export function Field({ label, value, onValue, error, className = '', ...rest }: Props) {
  return (
    <label className="block">
      <span className="block text-caption text-muted-foreground">{label}</span>
      <input {...rest} className={`ta-input w-full ${className}`} value={value} aria-invalid={!!error} onChange={(e) => onValue(e.target.value)} />
      {error && <span role="alert" className="ta-error mt-2 block text-body">{error}</span>}
    </label>
  );
}

/** 숫자 6자리 비밀번호 — 숫자만 받고 숫자 자판을 띄운다 */
export function PinField({ onValue, ...rest }: Props) {
  return <Field {...rest} className="tabular" type="password" inputMode="numeric" maxLength={6} onValue={(v) => onValue(v.replace(/\D/g, '').slice(0, 6))} />;
}
