# 간편 계정 · 매니저 교육 — 운영 메모 (2026-09-07)

## 간편 계정 (이름 + 숫자 6자리)
- **가입 신청(기본 경로)**: 로그인 화면 › "가입 신청"(`/signup`, 2026-12-16) — 일하는 지점 + 성 포함 한글·영문 2~12자 + 본인이 정한 6자리 → `POST /api/simple-signup`(PUBLIC_API). `profiles.status='pending'` 으로 생성되며 로그인은 막힌다. 대표가 `/settings` › 간편 계정 › **승인 대기**에서 역할·지점을 지정해 승인(`status='active'`)하면 열린다. 거절 = 계정 삭제. 승인 대기 상한 50건(도배 방어).
- 발급(대표가 직접): `/settings` › 간편 계정. 이름·역할(스탭/매니저)·지점. 발급 직후 뜨는 6자리는 **그 자리에서 본인에게 전달** — 저장하지 않는다.
- 첫 로그인은 `/account/pin` 으로 보내져 본인이 새 6자리를 정한다. 잊으면 설정에서 **비밀번호 초기화**(새 6자리 발급).
- 로그인 화면(`/`)의 이름 · 비밀번호 폼(주 행동 — 구글 로그인은 글자 버튼) → `POST /api/simple-login`(PUBLIC_API). 5회 연속 실패 → 10분 잠금(`profiles.locked_until`).
- 내부 구조: Supabase 이메일/비밀번호 계정. 이메일은 `acct-<랜덤>@team-at.space`(팀 도메인이라 미들웨어 허용 통과, 구글 로그인 불가).
  저장 비밀번호 = `sha256(SIMPLE_LOGIN_PEPPER : 이메일 : PIN)` — **`SIMPLE_LOGIN_PEPPER` env 를 바꾸면 모든 간편 계정이 로그인 불가**(전원 초기화 필요). Vercel production 과 `.env.local` 에 동일 값.
- 발급 기본 권한: 가든 섹션 + 교육·커피 추출 이론 탭(`garden_tab_access`, `SIMPLE_ACCOUNT_TABS`). 넓히려면 페이지 접근 권한에서 토글.
- 삭제: 설정 › 간편 계정 › 삭제 — auth 계정과 프로필·요청·일정·기록이 함께 지워진다.

## 직원 명부 통합 · 퇴사 처리 (2026-11-06)
- 정본: `finance.schedule_staff`(화면 스케줄 › 직원 명부 `/garden/schedule/staff`, 운영진). 2026-12-16 메뉴 「스케줄」을 「인사」로 바꿨고 주소와 권한 키(`schedule`)는 그대로다. 계정은 필요한 사람만 `user_id` 로 연결한다. 전원 계정을 만들지 않는다.
- 스케줄·발주·추출 평가의 스탭 선택지 = 재직자. 교육 지점 근무자는 계정(FK)이 필요해 등록할 때 명부 후보에서 고르고, 등록·승인·발급하면 자동 연결된다.
- 재직 끄기 = `profiles.status='left'` + auth 차단 + 세션 폐기(`finance.revoke_user_sessions`). 다시 켜면 복구. 기록은 남고 이름은 `이름(퇴사)`로 보인다(`profileMap`, `staffLabel`). 삭제는 잘못 만든 계정에만.
- 이름 변경은 어느 쪽에서 해도 양쪽에 반영. 기록 원본은 고치지 않고 표시만 맞춘다(소진 → 김소진). 이전 드롭다운 명단은 blob 에 보관만 한다.

## 가입 승인 위임 (2026-11-06)
- 운영진(`schedule_editors`)과 대표가 `/garden/schedule/staff` › 가입 신청 대기에서 지점을 골라 승인·거절한다(`/api/garden-schedule/staff/signups`). 역할은 스탭 고정, 대기 중인 신청만 처리 가능.
- 대표는 설정 › 계정에서 역할을 지정해 승인할 수도 있다. 매니저 역할·페이지 권한은 대표만.
- **본인 확인(2026-12-15)**: 공개 가입이라 이름 사칭이 가능하다. 두 승인 화면 모두 "본인에게 확인했어요"를 체크해야 승인되고, API 도 `identityConfirmed: true` 가 없으면 400(`lib/account/identity-check.ts`). 누가 확인했는지는 저장하지 않는다.
- **신청 지점(2026-12-16)**: 신청자가 고른 지점을 `profiles.stores` 에 담아 두고 승인 화면에 미리 골라 놓는다. 실제 지점은 승인할 때 정해지고, 명부의 기본 지점과 다르면 화면에 알린다.
- 신청 알림은 대표 + 운영진 이메일로 간다(내부 이메일 계정 제외).
- 명부 대조: 정확히 같은 이름=일치, 퇴사자와 같으면 승인 시 재직 복귀, 없으면 승인 시 명부에 추가.

## 역할 (`finance.profile_roles`, 2026-09-09)
- 설정 › 간편 계정 › **역할 관리**에서 대표가 추가·이름 변경·삭제. 기본 역할 스탭(`staff`)·매니저(`manager`)는 삭제 불가, 사용 중인 역할도 삭제 불가.
- 역할의 의미는 **교육 운영(can_manage)** 하나뿐: 켜짐 → 매니저 화면(출근 일정·집계·교육함 기록), 꺼짐 → 스탭 화면(위시리스트)·참석자 후보·전날 알림 대상.
- 코드는 역할 키를 직접 비교하지 않는다(`lib/teaching/access.ts` Actor.manage / manageKeys). 새 역할을 만들어도 코드 수정 불필요.

## 지점 근무자 명부 (2026-09-09)
- 교육 탭(운영 권한) › **지점 근무자**: 이름·지점만으로 등록 → `profiles.roster_only=true`(auth 계정은 내부 이메일로 생성, 비밀번호는 아무도 모름). 즉시 교육 대상 선택지·지점 집계에 포함.
- **세부 정보 편집**: 대표가 설문(탈리) 결과를 대신 옮긴다 — 배우고 싶은 것 체크 + ①②③ 순위(`teaching_wishes.priority`) + 메모(`teaching_notes`). 일정 카드에 교육 대상별로 "이름 · ①주제 · ②주제 …"로 보인다.
- 본인 로그인이 필요해지면 설정 › 간편 계정 › **로그인 열기(비밀번호 발급)** → `simple_login=true, roster_only=false`.
- 명부 등록 계정 삭제는 명부에서(가입·발급 계정은 설정에서). API: `/api/garden-teaching/staff`.

## 시간 칸별 참여 인원 (2026-09-09)
- 일정 카드의 시간 칸마다 참여 스탭을 고른다(`teaching_shift_slot_trainees`). 대표만 편집(칸 옆 이름 칩), 티칭 스태프는 이름만 본다.
- 일정의 교육 대상 = 일정 단위 지정 ∪ 칸 지정. 헤더 "→ 이름들"·세부 정보·전날 20시 푸시 모두 이 합집합 기준. 둘 다 비면 지점 스탭 전원.

## 교육 코멘트 (2026-09-09)
- `teaching_slot_comments`(shift·hour·참여 스탭 1행): 진행 단계(1 처음 접함·2 연습 필요·3 혼자 가능)·다룬 주제·코멘트·작성자.
- **쓰기**: 대표 + 그 일정의 티칭 스태프 본인(`PUT /api/garden-teaching/shifts/comments`). 참여 인원(칸 지정 ∪ 일정 지정)에게만.
- **읽기**: 대표 + `profiles.can_view_comments`(설정 › 간편 계정 › 코멘트 열람 체크) + 자기 일정의 티칭 스태프. 그 외엔 API 가 comments 를 비운다.
- **받음 연결**: 다룬 주제마다 `teaching_sessions`(+attendee) 생성, id 는 `session_ids` 에 보관 → 코멘트 수정·삭제 시 갈아 끼움. 집계 '최근 교육 기록'에도 뜬다.
- 운영 권한 계정은 지난 2주 일정을 '지난 2주 일정 펼치기'로 열어 교육 뒤에 코멘트를 남긴다. 명부의 인원별 카드에 최근 코멘트 5건이 누적 표시된다.

## 탈리 설문 자동 반영 (2026-09-10)
- 탈리 폼 Integrations › Webhooks: URL `https://team-at-apps.vercel.app/api/garden-teaching/survey/ingest`, Signing secret = Vercel `TALLY_WEBHOOK_SECRET`(`.env.local` 에도 동일값). 헤더 `tally-signature`(base64 HMAC-SHA256)로 검증, 불일치는 401.
- 적재: `finance.teaching_survey_responses`(submission_id 멱등). 파서 `lib/teaching/survey-parse.ts`(폼 라벨 '이름' / '1.' 체크박스 / '2-1.'~'2-3.' 드롭다운 / '3.' 장문 기준 — 라벨을 바꾸면 tests/teaching-survey.test.ts 부터 깨진다). 지점은 `STORE_SURVEYS[store].formId` 로 판정.
- 자동 반영 `lib/teaching/survey-apply.ts`: 같은 이름의 활성 스탭 프로필에 위시(응답 주제 전체)·①②③·메모(설문 날짜+직접 추가+자유 서술) 덮어쓰기, 없으면 명부(roster_only) 신규 등록. 운영 권한 이름과 겹치면 반영 안 함(응답은 남고 화면에 '명부에 반영' 버튼).
- 교육 탭 '설문 결과'는 이 테이블을 읽는다(`/api/garden-teaching/survey`). 정적 상수 `survey-results.ts` 는 삭제.

## 교육 탭 (`/garden/teaching`)
- 역할은 `finance.profiles.role` → `profile_roles.key`. 대표(OWNER)·finance admin 은 항상 관리 화면.
- 구글 팀 계정이 처음 열면 이름·지점 등록(스탭). 매니저로 올리려면 설정 › 간편 계정에서 역할 변경.
- 주제 목록은 `lib/teaching/topics.ts` 상수 — key 는 저장 키라 바꾸지 말고, 뺄 땐 `retired: true`.
- '받음' 판정: 위시 `requested_at` 이후에 참석한 교육 기록(`teaching_sessions` + attendees)이 있으면 받음. 재요청은 `requested_at` 갱신.
- 출근 전날 알림: 크론 `/api/cron/teaching-reminder` 매일 11:00 UTC(20:00 KST). 해당 지점 스탭 + 매니저 본인에게 웹 푸시(이메일 없음). 스탭은 교육 탭에서 '이 기기에서 알림 켜기'를 한 번 눌러야 받는다.
- 테이블은 전부 `finance.*`, RLS 켜고 정책 없음 — API(service role)만 접근. 권한 판정은 `lib/teaching/access.ts`.
