-- 체크리스트 고도화(2026-12-15 대표 지시)
--   1) 지난 날 목록 고정 — 업무를 고치기 직전에 어제까지의 날짜별 업무 목록을 checklist_runs.items_snapshot 에 남긴다.
--      frozen_through = 이 날짜까지 고정을 마쳤다. 그날 행이 없으면 할 업무가 없던 날이다. (lib/checklist/freeze.ts)
--   2) 알림 — 기한 30분 전(before) · 미제출(missed). 같은 지점 · 날짜 · 종류는 한 번만 보낸다. (lib/checklist/alert-run.ts)
-- RLS 는 정책 없이 닫아 service role 로만 읽고 쓴다.
create table if not exists finance.checklist_freeze (
  store text primary key check (store in ('pangyo', 'yangjae')),
  frozen_through date not null,
  updated_at timestamptz not null default now()
);
alter table finance.checklist_freeze enable row level security;

create table if not exists finance.checklist_alerts (
  store text not null check (store in ('pangyo', 'yangjae')),
  work_date date not null,
  kind text not null check (kind in ('before', 'missed')),
  sent_at timestamptz not null default now(),
  primary key (store, work_date, kind)
);
alter table finance.checklist_alerts enable row level security;
