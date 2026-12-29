-- 근무표 시트 → 앱 계획 동기화(2026-12-29 대표 지시).
-- 운영진이 지점별 구글 시트('YY년M월' 탭)에 월 근무표를 쓰면, 맥미니가 하루 한 번 /api/garden-schedule/sheet-sync 를 호출해 계획에 반영한다.
-- 시트가 기준 — 앱에서 고친 계획도 시트 값으로 바뀐다. 실제 근무(kind=actual)는 건드리지 않는다.

create table if not exists finance.schedule_sheet_sources (
  store text primary key check (store in ('pangyo', 'yangjae')),
  spreadsheet_id text not null,
  enabled boolean not null default true,
  updated_at timestamptz not null default now()
);
comment on table finance.schedule_sheet_sources is '지점별 근무표 구글 시트. 링크 공개(뷰어)여야 서버가 읽는다. 달마다 같은 파일에 탭이 늘어난다.';

insert into finance.schedule_sheet_sources (store, spreadsheet_id) values
  ('pangyo', '1MG7SiWtS357k7C34khz94n90BFTIoQ5E4W-2PtjCnrA'),
  ('yangjae', '1-GLZJgSthIjdviy6EPUYgxwDyDOGuLrja-Ftrs41T0E')
on conflict do nothing;

create table if not exists finance.schedule_sheet_sync_runs (
  id bigserial primary key,
  ran_at timestamptz not null default now(),
  store text not null,
  ok boolean not null,
  summary text not null,
  detail jsonb
);
comment on table finance.schedule_sheet_sync_runs is '시트 동기화 실행 기록 — 바뀐 칸 · 추가한 명부 · 확인할 것.';
create index if not exists schedule_sheet_sync_runs_ran_idx on finance.schedule_sheet_sync_runs (ran_at desc);

alter table finance.schedule_sheet_sources enable row level security;
alter table finance.schedule_sheet_sync_runs enable row level security;
grant all on table finance.schedule_sheet_sources, finance.schedule_sheet_sync_runs to service_role;
grant usage, select on sequence finance.schedule_sheet_sync_runs_id_seq to service_role;

notify pgrst, 'reload schema';
