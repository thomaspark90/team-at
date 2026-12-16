-- 주간 · 월간 업무를 정한 요일에 못 하고 나중에 한 기록(2026-12-16 대표 지시)
--   · 주간 · 월간 업무는 checklist_items(frequency weekly · monthly)에 요일 · 조 · 시간과 함께 저장하고, 정한 날 그 조 체크리스트에 뜬다.
--   · 그날 장이 이미 제출됐거나 기한이 지났으면 그 기록(미완료)은 그대로 두고, 나중에 한 사실만 여기에 남긴다.
--   · 업무와 하기로 한 날마다 한 줄(unique).
-- RLS 켜고 정책 없음 — API(service role)만 접근. 권한 판정은 lib/checklist/period-store.ts.
create table if not exists finance.checklist_late_checks (
  id bigserial primary key,
  item_id bigint not null references finance.checklist_items(id),
  due_on date not null,
  photo_path text,
  photo_taken_at timestamptz,
  photo_deleted_at timestamptz,
  done_by uuid references auth.users(id) on delete set null,
  done_by_name text not null,
  done_by_staff_id bigint references finance.schedule_staff(id) on delete set null,
  done_at timestamptz not null default now(),
  unique (item_id, due_on)
);
comment on table finance.checklist_late_checks is '주간 · 월간 업무를 정한 날 뒤에 한 기록. 그날 제출 기록(checklist_checks)은 바꾸지 않는다.';

alter table finance.checklist_late_checks enable row level security;
grant all on table finance.checklist_late_checks to service_role;
grant usage, select on sequence finance.checklist_late_checks_id_seq to service_role;
