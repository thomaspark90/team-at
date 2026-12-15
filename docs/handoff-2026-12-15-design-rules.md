---
type: handoff
status: open
from: yeonjaepark macmini
created: 2026-12-15 20:40
project_dir: ~/Projects/team-at
repos: [https://github.com/thomaspark90/team-at.git @ main @ (이 노트를 담은 커밋)]
---

# 인계 — 가든 디자인 시스템 결정 전 앱 반영 (2026-12-15)

> 볼트가 맥미니에 없어 노트를 저장소에 둔다(이 저장소는 **공개** — 개인정보·이메일·키를 적지 말 것).
> thomaspark macbook 에서: `cd ~/Projects/team-at && git pull` → 이 파일부터 읽기.

## 1. 목표
결정 시안 `docs/design/garden-ds-2026-12-12/index.html`에서 정한 것을 앱 전체에 빠짐없이 반영한다. 대상은 D1~D7과 「이미 정해진 것」 규칙이다.

## 2. 완료한 것
- **D1~D7은 2026-12-12에 전 화면 적용·배포를 마쳤다**(adcbe08). 정본은 `DESIGN_SYSTEM.md` v2다.
- 토큰 정리도 끝났다:
  - `--line`과 `rounded-surface`를 만들었다.
  - `text-[40px]`·`text-[10px]`·`rounded-[22px]`는 0곳이다.
  - `font-semibold`/`bold`와 `shadow-sm~xl`도 0곳이다.
- 오늘(12-15) 맥미니에서 배포한 것:
  - 5e39268: 운영시간을 가든 설정으로 옮김 · 여는 조 기한 · 가든 설정 화면 v2
  - 0b43b0a: 한 주 = 월~일
  - b30ff68: 스케줄 이미지 읽기 → 확인 화면 → 계획 확정. 기존 계획은 덮어쓰지 않는다.
  - 48420d0: 권한 표 이름 열을 내용 폭으로
- 결정 시안 HTML과 초안 문서를 저장소 `docs/design/garden-ds-2026-12-12/`에 복사했다. 폰트는 `public/fonts`를 가리킨다.

## 3. 결정한 것 (다시 묻지 않기)
- D1 A 요약 면 하나 · D2 A radius 20/26/알약 · D3 A 묶음 위 괘선 · D4 A 알약/밑줄/드롭다운 분담 · D5 B 파스텔 상태색 · D6 B 4단계 램프 · D7 A 하단 고정 알약(Dock)
- 「이미 정해진 것」 규칙:
  - 그림자는 떠 있는 것에만 쓴다.
  - 굵기는 400·500만 쓴다.
  - 닫기는 회색 `×` 하나로, 오른쪽 위에 둔다.
  - 펼침은 아래·위 화살표(`Chevron`)로만 표시한다. `›`는 **다른 화면으로 가는 링크에만** 쓰고, 「접기」 글자는 쓰지 않는다.
  - 더 보기는 `⋯`를 누르면 아래 시트가 열린다.
  - 시트 입력은 작은 라벨 + 밑줄 입력이다.
  - 설명 문구는 지운다.
  - 글자 버튼은 기호나 동사 하나로 쓴다.
  - 순서 바꾸기는 끌어서만 한다.
  - 누르는 자리는 최소 40px, 목록 줄은 48px이다.
  - 용어: 조 · 파트 · 카테고리 · 업무 · 의견 · 기한.
- 대표 지시(12-15): 「의사결정은 묻지 말고 일단 진행」. 디자인 다듬기는 시스템 기준으로 바로 진행해도 된다.

## 4. 진행 중 / 다음 할 일
1. **남은 위반 정리** (12-15 집계, `components`·`app` 의 .tsx 기준):
   - 「접기」 글자 **30곳**: 모두 `Chevron`(위 화살표)으로 바꾼다.
   - `›` **127곳**: 펼침 표시(`<summary>… ›`, 「경고 N건 ›」 등)인 곳만 `Chevron`으로 바꾼다. 다른 화면 링크는 그대로 둔다.
     - 많은 곳: `components/finance`(18파일) · `components/garden`(17) · `components/garden/schedule`(10) · `checklist`(6)
   - 인라인 `fontSize:` **93곳**: 램프 토큰(`text-caption/body/title/display`)으로 바꾼다.
     - 인쇄 조판(`StoryPreview`, `BeanCardPrint`, 네임택)은 예외다.
   - ⋯ 메뉴가 `shadow-lg ring-1` 드롭다운으로 떠 있는 곳은 아래 시트로 바꾼다. 위치는 `grep -rn "shadow-lg" components`로 찾는다.
   - 닫기 버튼이 「닫기」 글자 버튼이거나 동그라미 배경인 대화창은 `CloseLink`/회색 `×`로 바꾼다.
     - 예: `ScheduleBoard` 메모 창, `ShiftEditor`
   - 설명 문단이 긴 화면은 지우거나 한 줄로 줄인다(D 규칙 「설명 문구」).
2. 한 묶음(폴더)씩 커밋한다. 커밋할 때마다 `npx tsc --noEmit -p .`, `npx vitest run`, `npx next build`를 돌린다.
3. 화면 확인: 로컬엔 service key가 없어 데이터 화면이 「서버 설정 누락」으로 뜬다.
   - 임시 `app/zz-preview/page.tsx`에 fetch를 목으로 바꿔 띄우고 오르카 탭으로 본다.
   - **커밋 금지.** 끝나면 지우고 `.next/types/app/zz-preview`도 지운다.
4. `DESIGN_SYSTEM.md`에 남은 다듬기 후보를 반영한다(.ta-chip/.ta-notice-* 프리미티브, fc-index-tab ↔ ta-utab 통합).

## 5. 열린 질문
- 없음(대표가 「묻지 말고 진행」).
- 다만 다음 둘은 끝난 뒤 보고에 꼭 적는다:
  - 가든 현장 화면에서 `ta-seg` 회색 트랙을 아예 없앨지. 초안 문서 §4는 「쓰지 않는다」인데, v2 정본은 `.ta-seg`를 알약으로 쓴다. **v2 정본을 따른다.**
- 12-15 배포분 운영 확인 대기:
  - 가든 설정 화면
  - 근무표 「이미지로 읽기」를 실제 스케줄 이미지로 시험
  - 권한 표 이름 열 폭

## 6. 주의
- **main에 푸시 = 즉시 운영 배포**(Vercel). 배포 감시: `gh api repos/thomaspark90/team-at/commits/<sha>/status`.
- `git add -A` 금지 — 내 파일만 명시적으로 add하고, 커밋 전에 `git diff --cached`를 확인한다.
- prettier 전체 실행 금지. ESLint 설정이 없으니 `next build`로 검사한다.
- 맥미니 작업 폴더는 `~/Projects/team-at-checklist` 워크트리(브랜치 `feat/checklist-fill-alerts`)다. 이 브랜치의 내용은 main과 같다. 맥북은 `~/Projects/team-at` main에서 이어서 하면 된다.
- 맥미니 launchd에 1회용 퇴사 처리 잡이 있다(12/18 00:10 실행 후 스스로 삭제). 맥북에서 할 일은 없다.
- 스케줄 이미지 판독은 `GEMINI_API_KEY`(Vercel 환경변수)를 쓴다. 로컬에서 판독을 시험하려면 키가 필요하다.

## 7. 핵심 파일
- `~/Projects/team-at/DESIGN_SYSTEM.md` — 정본 v2
- `~/Projects/team-at/docs/design/garden-ds-2026-12-12/index.html` · `DESIGN_GARDEN_FIELD.md` — 결정 시안 · 초안
- `~/Projects/team-at/app/globals.css` — `ta-*` 프리미티브, 토큰
- `~/Projects/team-at/components/garden/checklist/Chevron.tsx` · `UnderlineTabs.tsx` · `components/ui/Dock.tsx`
- 오늘 작업: `components/garden/settings/*`, `components/garden/schedule/ScanImport.tsx`, `lib/schedule/scan-match.ts`, `lib/schedule/image-scan.ts`, `app/api/garden-schedule/scan/**`
