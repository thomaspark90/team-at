-- 체크 마감 시각(2026-12-11 대표 지시) — 지점 · 요일별. 그날 이 시각(KST)이 지나면 담당 · 관리 담당 · 운영진 누구도 체크 · 제출할 수 없다.
-- 그 지점 체크리스트 관리 담당(또는 운영진)이 항목 관리 화면에서 고친다. 행이 없는 요일은 자정까지.
-- weekday: 0=일 … 6=토. RLS 는 정책 없이 닫아 service role 로만 읽고 쓴다.
create table if not exists finance.checklist_deadlines (
  store text not null check (store in ('pangyo', 'yangjae')),
  weekday int not null check (weekday between 0 and 6),
  close_time text not null check (close_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  updated_by_name text,
  updated_at timestamptz not null default now(),
  primary key (store, weekday)
);
alter table finance.checklist_deadlines enable row level security;

-- 초기값: 판교 매일 19:00 / 양재천 화·수·목 19:00, 금·토·일 22:00(월 정기 휴무)
insert into finance.checklist_deadlines (store, weekday, close_time)
select 'pangyo', d, '19:00' from generate_series(0, 6) as d
on conflict do nothing;
insert into finance.checklist_deadlines (store, weekday, close_time)
values ('yangjae', 2, '19:00'), ('yangjae', 3, '19:00'), ('yangjae', 4, '19:00'), ('yangjae', 5, '22:00'), ('yangjae', 6, '22:00'), ('yangjae', 0, '22:00')
on conflict do nothing;
