-- 체크리스트 공용 태블릿 · 이름 선택 · 항목 제안 (2026-12-11 대표 지시)
--   1) 공용 기기(지점별) — 명부에 연결되지 않은 매장 공용 계정이 그 지점 체크리스트를 쓴다. 체크 전에 근무자 이름을 고른다.
--   2) 체크마다 고른 근무자(명부 id)를 남긴다 — done_by 는 로그인 계정(공용 기기), done_by_name 은 고른 사람 이름.
--   3) 항목 제안 — 근무자가 항목에 건의를 남기면 그 지점 관리 담당·운영진이 항목 관리 화면에서 반영·보류한다.

-- 1) 공용 기기 — 이메일 기준(checklist_managers 와 같은 방식). RLS 는 정책 없이 닫아 service role 로만 읽고 쓴다.
create table if not exists finance.checklist_devices (
  email text not null,
  store text not null check (store in ('pangyo', 'yangjae')),
  created_at timestamptz not null default now(),
  primary key (email, store)
);
alter table finance.checklist_devices enable row level security;

-- 2) 체크한 근무자(공용 기기에서 고른 사람). 개인 계정 체크는 비워 둔다.
alter table finance.checklist_checks add column if not exists done_by_staff_id bigint references finance.schedule_staff(id) on delete set null;

-- 3) 항목 제안
create table if not exists finance.checklist_suggestions (
  id bigserial primary key,
  item_id bigint not null references finance.checklist_items(id) on delete cascade,
  store text not null check (store in ('pangyo', 'yangjae')),
  body text not null check (char_length(body) between 1 and 500),
  by_user uuid,
  by_name text not null,
  by_staff_id bigint references finance.schedule_staff(id) on delete set null,
  status text not null default 'open' check (status in ('open', 'accepted', 'dismissed')),
  handled_by_name text,
  handled_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists checklist_suggestions_store_status on finance.checklist_suggestions (store, status, created_at desc);
alter table finance.checklist_suggestions enable row level security;
