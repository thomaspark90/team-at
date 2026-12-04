-- 체크리스트 개선(2026-12-04 대표 지시)
--   1) 오픈·마감 사이에 '미들' 장 추가
--   2) 지점별 체크리스트 관리 담당(운영진 외) — 그 지점 항목을 만들고 고치고 보관한다
--   3) 기존 '체크리스트 항목 관리' 화면 권한(전 지점)은 두 지점 관리 담당으로 옮기고 탭 키를 지운다

-- 1) 미들
alter table finance.checklist_items drop constraint if exists checklist_items_shift_type_check;
alter table finance.checklist_items add constraint checklist_items_shift_type_check check (shift_type in ('open', 'middle', 'close'));
alter table finance.checklist_runs drop constraint if exists checklist_runs_shift_type_check;
alter table finance.checklist_runs add constraint checklist_runs_shift_type_check check (shift_type in ('open', 'middle', 'close'));
alter table finance.checklist_crew_overrides drop constraint if exists checklist_crew_overrides_shift_type_check;
alter table finance.checklist_crew_overrides add constraint checklist_crew_overrides_shift_type_check check (shift_type in ('open', 'middle', 'close'));
alter table finance.checklist_takeovers drop constraint if exists checklist_takeovers_shift_type_check;
alter table finance.checklist_takeovers add constraint checklist_takeovers_shift_type_check check (shift_type in ('open', 'middle', 'close'));

-- 2) 지점별 관리 담당 — 이메일 기준(운영진 schedule_editors 와 같은 방식). RLS 는 정책 없이 닫아 service role 로만 읽고 쓴다.
create table if not exists finance.checklist_managers (
  email text not null,
  store text not null check (store in ('pangyo', 'yangjae')),
  created_at timestamptz not null default now(),
  primary key (email, store)
);
alter table finance.checklist_managers enable row level security;

-- 3) 기존 checklist_items 탭 보유자 → 두 지점 관리 담당
insert into finance.checklist_managers (email, store)
select lower(u.email), s.store
from finance.garden_tab_access a
join auth.users u on u.id = a.user_id
cross join (values ('pangyo'), ('yangjae')) as s(store)
where 'checklist_items' = any(a.tabs) and u.email is not null
on conflict do nothing;

update finance.garden_tab_access
set tabs = array_remove(tabs, 'checklist_items')
where 'checklist_items' = any(tabs);
