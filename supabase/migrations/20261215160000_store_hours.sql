-- 운영시간(2026-12-15 대표 지시) — 지점 · 요일별 오픈 준비 · 영업 시작 · 영업 종료 · 마감 종료와 정기 휴무.
-- 체크리스트 설정 화면에서 그 지점 관리 담당 · 운영진이 고친다. weekday: 0=일 … 6=토.
-- 체크 기한은 손으로 정한 요일(checklist_deadlines)이 먼저, 없으면 마감 종료 30분 뒤(lib/checklist/hours.ts).
-- RLS 는 정책 없이 닫아 service role 로만 읽고 쓴다.
create table if not exists finance.store_hours (
  store text not null check (store in ('pangyo', 'yangjae')),
  weekday int not null check (weekday between 0 and 6),
  closed boolean not null default false,
  prep_time text check (prep_time ~ '^([01][0-9]|2[0-3]):[0-5]0$'),
  open_time text check (open_time ~ '^([01][0-9]|2[0-3]):[0-5]0$'),
  close_time text check (close_time ~ '^([01][0-9]|2[0-3]):[0-5]0$'),
  wrap_time text check (wrap_time ~ '^([01][0-9]|2[0-3]):[0-5]0$'),
  updated_by_name text,
  updated_at timestamptz not null default now(),
  primary key (store, weekday),
  check (closed or (prep_time is not null and open_time is not null and close_time is not null and wrap_time is not null))
);
alter table finance.store_hours enable row level security;

-- 초기값(대표 2026-12-15): 판교 평일 · 주말 / 양재천 월 휴무 · 화수목 · 금토일
insert into finance.store_hours (store, weekday, closed, prep_time, open_time, close_time, wrap_time)
values
  ('pangyo', 1, false, '07:00', '08:00', '18:00', '19:00'),
  ('pangyo', 2, false, '07:00', '08:00', '18:00', '19:00'),
  ('pangyo', 3, false, '07:00', '08:00', '18:00', '19:00'),
  ('pangyo', 4, false, '07:00', '08:00', '18:00', '19:00'),
  ('pangyo', 5, false, '07:00', '08:00', '18:00', '19:00'),
  ('pangyo', 6, false, '09:00', '10:00', '18:00', '19:00'),
  ('pangyo', 0, false, '09:00', '10:00', '18:00', '19:00'),
  ('yangjae', 1, true, null, null, null, null),
  ('yangjae', 2, false, '07:00', '08:00', '18:00', '19:00'),
  ('yangjae', 3, false, '07:00', '08:00', '18:00', '19:00'),
  ('yangjae', 4, false, '07:00', '08:00', '18:00', '19:00'),
  ('yangjae', 5, false, '07:00', '08:00', '21:30', '22:00'),
  ('yangjae', 6, false, '07:00', '08:00', '21:30', '22:00'),
  ('yangjae', 0, false, '07:00', '08:00', '21:30', '22:00')
on conflict (store, weekday) do nothing;
