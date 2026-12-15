'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

// 하단 고정 행동(2026-12-12 디자인 시스템 D7-A) — 화면의 주 행동 하나를 화면 아래 가운데 검은 알약으로 띄운다.
// 안에는 <button className="ta-fab"> (주 행동, 하나) 와 필요하면 <button className="ta-fab-sub"> (보조, 흰 알약) 를 넣는다.
// body 로 포털해서 transform 이 걸린 조상 안에서도 화면 기준으로 고정된다. 본문 아래 여백은 globals.css(body:has(.ta-dock))가 준다.
export default function Dock({ children }: { children: ReactNode }) {
  const [el, setEl] = useState<HTMLElement | null>(null);
  useEffect(() => setEl(document.body), []);
  if (!el) return null;
  return createPortal(<div className="ta-dock">{children}</div>, el);
}
