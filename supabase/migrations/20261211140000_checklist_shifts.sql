-- 조를 직접 만들기(2026-12-11 대표 지시) — 지금까지 조는 오픈 · 미들 · 마감 셋으로 코드와 CHECK 에 박혀 있었다.
--   · finance.checklist_shifts: 지점별 조. key 는 항목 · 기록 표의 shift_type 값(글자 그대로)이고 name 이 화면에 보이는 이름.
--   · crew_rule: 담당 지정(CREW_ASSIGNMENT)을 켰을 때 근무표에서 누구를 이 조로 볼지 — open=여는 사람, close=닫는 사람, middle=그 밖, all=그날 근무자 모두.
--   · 지운 조는 deleted_at 만 찍는다 — 지난 기록에 이름이 남아야 한다.
--   · shift_type 의 CHECK 는 값 목록 대신 글자 형식만 본다. RLS 는 정책 없이 닫아 service role 로만 읽고 쓴다.
create table if not exists finance.checklist_shifts (
  store text not null check (store in ('pangyo', 'yangjae')),
  key text not null check (key ~ '^[a-z0-9_]{1,24}$'),
  name text not null check (char_length(name) between 1 and 12),
  crew_rule text not null default 'all' check (crew_rule in ('open', 'middle', 'close', 'all')),
  sort_order int not null default 0,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (store, key)
);
alter table finance.checklist_shifts enable row level security;

insert into finance.checklist_shifts (store, key, name, crew_rule, sort_order)
select s.store, v.key, v.name, v.key, v.ord
from (values ('pangyo'), ('yangjae')) as s(store)
cross join (values ('open', '오픈', 0), ('middle', '미들', 1), ('close', '마감', 2)) as v(key, name, ord)
on conflict do nothing;

alter table finance.checklist_items drop constraint if exists checklist_items_shift_type_check;
alter table finance.checklist_items add constraint checklist_items_shift_type_check check (shift_type ~ '^[a-z0-9_]{1,24}$');
alter table finance.checklist_runs drop constraint if exists checklist_runs_shift_type_check;
alter table finance.checklist_runs add constraint checklist_runs_shift_type_check check (shift_type ~ '^[a-z0-9_]{1,24}$');
alter table finance.checklist_crew_overrides drop constraint if exists checklist_crew_overrides_shift_type_check;
alter table finance.checklist_crew_overrides add constraint checklist_crew_overrides_shift_type_check check (shift_type ~ '^[a-z0-9_]{1,24}$');
alter table finance.checklist_takeovers drop constraint if exists checklist_takeovers_shift_type_check;
alter table finance.checklist_takeovers add constraint checklist_takeovers_shift_type_check check (shift_type ~ '^[a-z0-9_]{1,24}$');
