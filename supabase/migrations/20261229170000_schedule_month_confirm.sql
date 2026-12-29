-- 달 단위 스케줄 확정(2026-12-29 대표 지시) — lib/schedule/month-confirm.ts
--   schedule_confirmers     : 홈 「업무」에 「N월 스케줄 확정하기」 버튼이 보이는 계정. focus_home = 홈 「업무」에 이 버튼만 두고 다른 내 차례 항목은 「팀 전체」에서만 본다.
--   schedule_month_confirms : 지점 · 달의 확정 단계. draft = 초안 확정(직원에게 안 보임 · 운영진 검토 대기), confirmed = 확정(그 달 주를 배포).
--   주가 어느 달인지는 그 주 목요일로 정한다(월~일 주에서 날이 더 많은 달). RLS 는 정책 없이 닫아 service role 로만 읽고 쓴다.
create table if not exists finance.schedule_confirmers (
  email text primary key,
  focus_home boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists finance.schedule_month_confirms (
  store text not null check (store in ('pangyo', 'yangjae')),
  month text not null check (month ~ '^\d{4}-\d{2}$'),
  status text not null check (status in ('draft', 'confirmed')),
  drafted_at timestamptz,
  drafted_by text,
  confirmed_at timestamptz,
  confirmed_by text,
  primary key (store, month)
);
alter table finance.schedule_confirmers enable row level security;
alter table finance.schedule_month_confirms enable row level security;
grant all on table finance.schedule_confirmers, finance.schedule_month_confirms to service_role;
