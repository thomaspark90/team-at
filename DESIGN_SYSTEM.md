# team-at — Design System (v2, 2026-12-12)

> **정본.** 2026-12-12 대표 결정으로 앱 전체(가든 · 회계 · 스탭밀 · 설정)에 적용한다.
> 출발점: 2026-12-11 체크리스트 작업(대표가 하나씩 고른 40여 커밋) + 필터커피 보드 · 아카이브 문법. 결정 시안: 바탕화면 「가든 디자인 시스템 시안 2026-12-12/index.html」.
> 이전 v1(midday 이식 · 소프트 UI 그림자 · 2026-09-09)은 git 기록에 남아 있다. v1 과 부딪히면 v2 가 이긴다.
> 예외(이 시스템 대상 아님): 카페 스토리 출력물 `StoryPreview.tsx`, 원두카드 인쇄 `BeanCardPrint.tsx`(`bc-*`), 네임택 인쇄 조판.

---

## 0. 한 줄 원칙

**흰 바탕 · 검은 글자 · 선과 여백으로 나눈다. 면은 맨 위 요약 하나, 그림자는 떠 있는 것에만, 상태는 파스텔.**

## 1. 결정 (2026-12-12)

| # | 항목 | 결정 |
|---|---|---|
| D1 | 면 | 화면 맨 위 **요약 하나만** 옅은 회색 면(`.ta-surface`). 나머지는 면 없음 |
| D2 | 모서리 | 면 20(`rounded-surface`) · 시트/모달 26(`rounded-sheet`) · **누르는 것은 알약**(`rounded-full`) · 그 밖 작은 음영(hover 배경 · 메뉴 칸 · 이미지)은 12(`rounded-md`) |
| D3 | 구분 | **묶음 위 진한 괘선 하나**(`.ta-panel` = `border-t border-foreground`), 같은 묶음 안 줄 사이는 여백. 예외: 줄 전체가 버튼인 키 큰 줄(보드 원두 줄) · 표는 옅은 선 `border-border`(#eaeaea) |
| D4 | 고르는 컨트롤 | 역할 분담 — **알약**(같은 목록 다르게 보기 · 값 하나 고르기: 조 · 기간 · 브랜드 · 반복) `.ta-seg`/`PillTabs`/`SegmentControl` · **밑줄**(내용 넘기기: 파트 · 국가 · 지점 탭 · 화면 안 하위 페이지) `.ta-utab`/`UnderlineTabs` · **제목 옆 드롭다운**(거의 안 바꾸는 값: 지점) `StoreDropdown` |
| D5 | 색 | **파스텔로 통일.** 상태는 파스텔 모양(칸 · 점 · 원 · 막대) + **검은 글자**. 글자 자체에 색을 칠하지 않는다 |
| D6 | 글자 | **램프 4단만**: 34 `text-display` · 22 `text-title` · 16.5 `text-body` · 12 `text-caption`. 굵기 400 · 500 두 가지. 예외 없음(40px · 11px · 300 폐기) |
| D7 | 주 행동 | **하단 고정 알약**(`<Dock>` + `.ta-fab`) — 화면의 주 행동 하나. 보조는 흰 알약 `.ta-fab-sub` |

## 2. 이미 정해진 것 (2026-12-11 체크리스트에서 확정)

- 닫기 `×` — 회색 글리프 하나, 배경 · 테두리 없음, 제목 줄 오른쪽 위 고정(`CloseLink`).
- 펼침 표시 — 아래 화살표(닫힘) / 위 화살표(열림) 하나(`Chevron`). `›` 는 **다른 화면으로 이동**하는 링크에만.
- 더 보기 — 가운데 높이 점 세 개 `⋯` → 누르면 아래 시트.
- 입력 칸 — 작은 회색 라벨(12) + **밑줄 입력**(`.ta-input` 자체가 밑줄).
- 설명 문구 — 화면 위 안내 · 빈 목록 설명은 최소로. 꼭 필요한 경고만 맨 아래.
- 글자 버튼 — 「+ 설정」 → `+`, 「이름」 → 「수정」처럼 짧게. 회색 → hover 검정.
- 순서 바꾸기 — 끌어서. 위 · 아래 화살표 없음.
- 누르는 자리 — 최소 40px, 목록 줄 48px.
- 용어(가든): 조 · 파트 · 카테고리 · 업무 · 의견 · 기한.

## 3. 토큰 (`app/globals.css`, `tailwind.config.ts`)

### 색
| 토큰 | 값(라이트) | 쓰는 곳 |
|---|---|---|
| `foreground` | `0 0% 7%` | 글자 · 고른 것 · 괘선 |
| `muted-foreground` | `0 0% 38%` | 라벨 · 안 고른 탭 · 보조 |
| `muted` | `40 11% 89%` | 요약 면은 `bg-muted/50`, hover 음영은 `bg-muted/40` |
| `card` | `40 11% 94.5%` | = `bg-muted/50` 과 같은 색(옛 크림 대체) |
| `border` = `line` | `0 0% 91.8%` (#eaeaea) | 표 · 키 큰 눌림 줄 · 상단 바 아래 |
| `popover` | 흰색 | 메뉴 · 시트 |
| `tone-ok` | `158 48% 78%` 민트 | 완료 · 정상 · 받음 |
| `tone-warn` | `42 86% 80%` 버터 | 주의 · 안 함 · 기한 · 대기 |
| `tone-bad` | `8 84% 86%` 복숭아 | 오류 · 삭제 · 음수 |
| `tone-info` | `210 60% 88%` | 안내(드물게) |

**상태 클래스** — `.ta-tone-ok | warn | bad | info`
- `<span>` 에 붙이면 형광펜 칸(파스텔 바탕 + 검은 글자). 짧은 말 · 숫자.
- 그 밖(`p` · `div` · `td` · `button`)에 붙이면 글자 앞 작은 파스텔 점.
- 면이 필요하면 `bg-tone-ok/50` 등 + `text-foreground`. 꽉 찬 상태 원(체크 ✓)은 `bg-tone-ok text-foreground`.
- 진행률은 `progressTone(pct)`(복숭아 → 버터 → 연두 → 민트) — 진행 막대 · 진행 숫자 옆 점에만.
- **금지**: `text-emerald-*` `text-amber-*` `text-red-*` `text-destructive` 같은 글자색 상태. 원시 Tailwind 팔레트(`bg-amber-500` 등).
- **데이터 색**(예외): 차트 카테고리 색(`--chart-cat-*`), 원두 맛 색 막대 — 값 자체가 색인 것. 장식으로 쓰지 않는다.

### 그림자
`shadow-soft` · `shadow-soft-sm` = **none**(남아 있어도 아무것도 안 그림 — 새로 쓰지 말 것). `shadow-inset` = 가는 테두리 한 줄(빈 체크 원 · 눌린 칸). **`shadow-float`** = 떠 있는 것(하단 고정 버튼 · 시트 · 모달 · 드롭다운 · 토스트) 전용. 그 밖 `shadow-sm/md/lg/xl`, 인라인 `boxShadow` 금지.

### 모서리
`rounded-surface`(20) 요약 면 · `rounded-sheet`(26) 시트 · 모달(아래 시트는 `rounded-t-sheet`) · `rounded-full` 버튼 · 칩 · 탭 · 날짜 칸 · `rounded-md`(12) 작은 음영. `rounded-[Npx]` 직접 지정 금지.

### 글자
램프 4단(§1 D6). `text-[Npx]` · 인라인 `fontSize`(램프 밖 값) · `font-semibold`/`font-bold`/`fontWeight: 600+`/`300` 금지. 숫자는 `.tabular`. 큰 숫자 하나(진행률 · KPI)는 `text-display`.

## 4. 프리미티브

| 클래스 / 컴포넌트 | 모양 | 언제 |
|---|---|---|
| `.ta-surface` | 옅은 회색 면 · 반경 20 · `px-5 py-5` | 화면 맨 위 요약 하나(체크리스트 머리 카드 · KPI 묶음) |
| `.ta-panel` | 위 진한 괘선 + `pt-4`, 면 없음 | 페이지 안 묶음(섹션) 하나하나 |
| `.ta-card` | 흰 면 · 반경 26 · `shadow-float` | 모달 · 팝오버 · 화면 가운데 단독 카드(로그인 · 설치 · 공유 링크) |
| `.ta-btn` | 가는 테두리 알약 h-10 | 보조 버튼 |
| `.ta-btn-primary` | 검은 알약 h-10 | 시트 · 모달 안의 확정 버튼(「저장」). 페이지 본문의 주 행동은 Dock 으로 |
| `<Dock>` + `.ta-fab` / `.ta-fab-sub` | 화면 아래 가운데 고정 검은 알약 h-12 / 흰 알약 | **화면의 주 행동 하나**(제출 · 추출 기록 · 업로드 · 저장 · 새로 만들기) |
| `.ta-input` | 밑줄 입력 h-10 (select 는 오른쪽 화살표) | 모든 입력 · 선택 |
| `.ta-seg` · `.ta-seg-item` · `.ta-seg-on` / `SegmentControl` / `PillTabs` | 알약 탭 | D4 알약 역할 |
| `.ta-utabs` · `.ta-utab` · `.ta-utab-on` / `UnderlineTabs` | 밑줄 탭 | D4 밑줄 역할 |
| `.ta-label` | 12 회색 캡션 | 라벨 |
| `.ta-error` | 복숭아 파스텔 칸 + 검은 글자 | 오류 문구 |
| `.ta-tone-*` · `.ta-dot-*` | §3 | 상태 |

## 5. 화면 짜임

1. `PageShell`(전역 바 · 로컬 내비 · 제목 줄). 제목 줄 오른쪽 `actions` 엔 **드롭다운 · 아이콘 · 글자 링크만**. 검은 버튼은 Dock 으로.
2. 맨 위 요약이 있으면 `.ta-surface` 하나.
3. 그 아래 묶음은 `.ta-panel`(위 괘선) — 묶음 사이 `space-y-12~14`.
4. 묶음 안 줄은 여백(`py-3~4`)으로, 선 없이. 표는 머리 아래 · 줄 사이 옅은 선.
5. 주 행동은 `<Dock>`.
6. 상자(테두리 박스: `border border-border rounded-* p-*`)로 묶지 않는다 — 괘선 · 여백 · 요약 면 중 하나로.

## 6. 표

머리: `text-caption text-muted-foreground`, 아래 `border-b border-foreground`(진한 괘선). 줄: `border-t border-border`, `py-2.5`. 금액 열 `text-right tabular`. hover `bg-muted/40`. 합계 줄 `font-medium` + 위 진한 선.

## 7. 내비

전역 바 44px(반투명 · 아래 옅은 선) + 로컬 내비 한 줄(아래 옅은 선). 바를 더 쌓지 않는다.

## 8. 금지 요약

그림자(떠 있는 것 외) · 테두리 상자 · 글자색 상태(초록 · 주황 · 빨강 글자) · 원시 색 팔레트 · 램프 밖 글자 크기 · 600/700/300 굵기 · `rounded-[Npx]` · 한 화면 검은 버튼 둘 이상 · 회색 트랙 세그먼트.
