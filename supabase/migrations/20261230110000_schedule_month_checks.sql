-- 월말 본인 확인(2026-12-29 대표 지시) — lib/schedule/month-check.ts
--   운영진이 「N월 근무 변동, 맞나요?」를 보내면 사람 · 달마다 한 줄. 근무자가 맞아요(ok) · 다른 점이 있어요(differs)로 답한다.
--   digest = 답할 때 본 변동 내역. 그 뒤 내역이 바뀌면 답이 풀리고 다시 확인을 받는다.
--   RLS 는 정책 없이 닫아 service role 로만 읽고 쓴다.
create table if not exists finance.schedule_month_checks (
  staff_id bigint not null references finance.schedule_staff(id) on delete restrict,
  month text not null check (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  requested_by text not null,
  requested_at timestamptz not null default now(),
  answer text check (answer in ('ok', 'differs')),
  answered_at timestamptz,
  digest text not null default '',
  note text not null default '',
  primary key (staff_id, month)
);
create index if not exists schedule_month_checks_differs_idx on finance.schedule_month_checks (month) where answer = 'differs';
alter table finance.schedule_month_checks enable row level security;
grant all on table finance.schedule_month_checks to service_role;
