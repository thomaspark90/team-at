-- 근무 변동(2026-12-29 대표 지시) — lib/schedule/adjust.ts
--   schedule_adjustments : 추가근무(근무자가 앱에서 남기고 운영진이 승인) · 줄어든 근무(운영진이 표기). 승인 · 운영진 기록은 그날 실제 근무(schedule_shifts actual)로 반영된다.
--   schedule_day_closes  : 운영진이 그날 근무 정리를 끝냈다는 표시(지점 · 날짜).
--   RLS 는 정책 없이 닫아 service role 로만 읽고 쓴다.
create table if not exists finance.schedule_adjustments (
  id bigserial primary key,
  store text not null check (store in ('pangyo', 'yangjae')),
  staff_id bigint not null references finance.schedule_staff(id) on delete restrict,
  work_date date not null,
  kind text not null check (kind in ('overtime', 'early', 'late', 'off')),
  minutes int not null default 0 check (minutes >= 0 and minutes % 30 = 0),
  result_start int, -- 남길 때 계산한 실제 근무(표시용). 쉬었음은 비운다
  result_end int,
  reason text not null default '',
  note text not null default '',
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  source text not null check (source in ('staff', 'editor')),
  requested_by text not null,
  requested_at timestamptz not null default now(),
  decided_by text,
  decided_at timestamptz,
  decision_note text not null default ''
);
create index if not exists schedule_adjustments_day_idx on finance.schedule_adjustments (store, work_date);
create index if not exists schedule_adjustments_staff_idx on finance.schedule_adjustments (staff_id, work_date);
create index if not exists schedule_adjustments_pending_idx on finance.schedule_adjustments (status) where status = 'pending';
create table if not exists finance.schedule_day_closes (
  store text not null check (store in ('pangyo', 'yangjae')),
  work_date date not null,
  closed_by text not null,
  closed_at timestamptz not null default now(),
  primary key (store, work_date)
);
alter table finance.schedule_adjustments enable row level security;
alter table finance.schedule_day_closes enable row level security;
grant all on table finance.schedule_adjustments, finance.schedule_day_closes to service_role;
grant usage, select on sequence finance.schedule_adjustments_id_seq to service_role;
