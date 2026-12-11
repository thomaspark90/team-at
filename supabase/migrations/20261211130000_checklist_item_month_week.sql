-- 매월 항목의 「몇째 주」(2026-12-11 대표 지시) — 지금까지 매월 항목은 「그 달 첫 ○요일」만 됐다.
-- month_week: 1=첫째 … 4=넷째, 5=마지막 ○요일. frequency='monthly' 일 때만 쓰고, 기존 행은 1(첫째)로 지금과 똑같이 나온다.
alter table finance.checklist_items
  add column if not exists month_week smallint not null default 1 check (month_week between 1 and 5);
