-- 업무 시간(2026-12-11 대표 지시) — 「07:00」처럼 업무를 하는 시각. 10분 단위, 비워 둘 수 있다(표시 · 정렬용, 체크를 막지 않는다).
-- 카테고리 안에서는 이 시각 순으로 보이고, 없는 업무는 맨 아래로 간다.
alter table finance.checklist_items add column if not exists due_time text check (due_time is null or due_time ~ '^([01][0-9]|2[0-3]):[0-5]0$');
