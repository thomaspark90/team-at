-- 업무 시간을 5분 단위로(2026-12-16 대표 지시) — 예전 10분 단위. 기존 값은 모두 그대로 유효하다.
alter table finance.checklist_items drop constraint if exists checklist_items_due_time_check;
alter table finance.checklist_items add constraint checklist_items_due_time_check
  check (due_time is null or due_time ~ '^([01][0-9]|2[0-3]):[0-5][05]$');
