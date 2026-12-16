-- 주간 · 월간 체크리스트(2026-12-16 대표 지시)
--   · 요일에 묶지 않고 그 주(월~일) · 그 달 안에 한 번 하면 되는 업무. 제출 없이 체크하면 바로 완료.
--   · 오픈 · 마감 체크리스트(checklist_items · runs · checks)와 섞지 않으려고 표를 따로 둔다. 기존 표는 건드리지 않는다.
--   · 업무 하나에 기간마다 체크 한 줄(unique). period_start = 그 주 월요일 또는 그 달 1일.
-- RLS 켜고 정책 없음 — API(service role)만 접근. 권한 판정은 lib/checklist/period-store.ts.
create table if not exists finance.checklist_period_tasks (
  id bigserial primary key,
  store text not null check (store in ('pangyo', 'yangjae')),
  period text not null check (period in ('week', 'month')),
  label text not null,
  detail text not null default '',
  photo_required boolean not null default false,
  sort_order int not null default 0,
  created_by_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  deleted_by_name text
);
comment on table finance.checklist_period_tasks is '주간 · 월간 업무. 지우면 행은 남기고 목록에서만 뺀다(지난 기록이 참조).';
create index if not exists checklist_period_tasks_store_idx on finance.checklist_period_tasks (store, period, sort_order);

create table if not exists finance.checklist_period_checks (
  id bigserial primary key,
  task_id bigint not null references finance.checklist_period_tasks(id),
  period_start date not null,
  photo_path text,
  photo_taken_at timestamptz,
  photo_deleted_at timestamptz,
  done_by uuid references auth.users(id) on delete set null,
  done_by_name text not null,
  done_by_staff_id bigint references finance.schedule_staff(id) on delete set null,
  done_at timestamptz not null default now(),
  unique (task_id, period_start)
);
comment on table finance.checklist_period_checks is '주간 · 월간 업무를 누가 언제 했는지. 기간마다 한 줄.';

alter table finance.checklist_period_tasks enable row level security;
alter table finance.checklist_period_checks enable row level security;
grant all on table finance.checklist_period_tasks, finance.checklist_period_checks to service_role;
grant usage, select on sequence finance.checklist_period_tasks_id_seq, finance.checklist_period_checks_id_seq to service_role;
