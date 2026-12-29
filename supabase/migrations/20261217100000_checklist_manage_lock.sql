-- 공용 태블릿의 체크리스트 설정 잠금(2026-12-17 대표 지시)
--   · 공용 기기 계정은 그 지점 매니저(관리 담당) · 운영진이 등록한 휴대폰 뒷자리 4자리를 넣어야 설정을 바꿀 수 있다.
--   · 번호는 그대로 두지 않고 서버 비밀값과 섞은 해시만 저장한다(lib/checklist/manage-lock.ts).
--   · 틀린 횟수와 잠긴 시각은 기기(지점)마다 센다 — 5번 틀리면 10분.
-- RLS 켜고 정책 없음 — API(service role)만 접근. 판정은 lib/checklist/access.ts.
create table if not exists finance.checklist_manage_pins (
  email text primary key,
  pin_hash text not null,
  updated_at timestamptz not null default now()
);
comment on table finance.checklist_manage_pins is '공용 태블릿에서 체크리스트 설정을 여는 4자리(해시). 매니저 · 운영진이 자기 계정에서 등록한다.';
alter table finance.checklist_manage_pins enable row level security;
grant all on table finance.checklist_manage_pins to service_role;

alter table finance.checklist_devices
  add column if not exists unlock_failed integer not null default 0,
  add column if not exists unlock_locked_until timestamptz;
