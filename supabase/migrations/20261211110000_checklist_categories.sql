-- 체크리스트 카테고리(2026-12-11 대표 지시) — 체크 화면 헤더의 탭(일반 / 청소 / 기타 …)과 카테고리별 진행률.
--   · 카테고리는 지점별로 관리 담당·운영진이 추가·이름 변경·삭제한다.
--   · 화면에서는 구역 단위로 지정하지만(구역 안 항목 전부가 같은 카테고리), 저장은 항목마다 한다 — 구역은 이름(text)일 뿐 행이 없다.
--   · 카테고리가 지워진 항목(null)은 그 지점의 첫 카테고리로 본다.

create table if not exists finance.checklist_categories (
  id bigserial primary key,
  store text not null check (store in ('pangyo', 'yangjae')),
  name text not null check (char_length(name) between 1 and 20),
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  unique (store, name)
);
alter table finance.checklist_categories enable row level security;

insert into finance.checklist_categories (store, name, sort_order)
select s.store, c.name, c.ord
from (values ('pangyo'), ('yangjae')) as s(store)
cross join (values ('일반', 0), ('청소', 1), ('기타', 2)) as c(name, ord)
on conflict do nothing;

alter table finance.checklist_items add column if not exists category_id bigint references finance.checklist_categories(id) on delete set null;

-- 초안 분류(구역 이름 기준) — 이후 항목 관리 화면에서 구역별로 고친다.
--   청소: 마감의 커피 머신·탬퍼/퍽 트레이·그라인더·위생·홀·바닥·쓰레기/행주·커틀러리
--   기타: 택배·이번 요일 업무·이달 업무
--   일반: 나머지(환경·베이킹·커피 세팅·바 세팅·오픈 홀·낮 업무·퇴근 전·최종 확인)
update finance.checklist_items i
set category_id = c.id
from finance.checklist_categories c
where i.category_id is null
  and c.store = i.store
  and c.name = case
    when i.section like '택배%' or i.section like '이번 요일 업무%' or i.section like '이달 업무%' then '기타'
    when i.shift_type = 'close' and (
      i.section like '커피 머신%' or i.section like '탬퍼%' or i.section like '그라인더%' or i.section like '위생%'
      or i.section like '홀%' or i.section like '바닥%' or i.section like '쓰레기%' or i.section like '커틀러리%'
    ) then '청소'
    else '일반'
  end;
