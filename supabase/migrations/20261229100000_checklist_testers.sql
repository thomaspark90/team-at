-- 체크리스트 시험 체크 명단(2026-12-29 대표 지시)
--   명단에 든 계정은 지정된 지점에서 조 · 기한 · 날짜 · 사진 잠금 없이 체크 · 제출해 본다(lib/checklist/trial.ts).
--   이메일 기준(checklist_managers · checklist_devices 와 같은 방식). RLS 는 정책 없이 닫아 service role 로만 읽고 쓴다.
--   시험이 끝나면 행을 지운다 — 행이 없으면 규칙은 전과 같다.
create table if not exists finance.checklist_testers (
  email text not null,
  store text not null check (store in ('pangyo', 'yangjae')),
  created_at timestamptz not null default now(),
  primary key (email, store)
);
alter table finance.checklist_testers enable row level security;
