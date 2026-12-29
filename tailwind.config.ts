import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: ['class'],
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: {
    extend: {
      screens: {
        tablet: { raw: '(min-width: 900px) and (pointer: coarse)' }, // 가로로 놓은 매장 태블릿(2026-12-16) — 키보드가 떠도 같은 배치
        short: { raw: '(max-height: 480px)' }, // 키보드가 떠서 낮아진 화면
      },
      colors: {
        border: 'hsl(var(--border))',
        input: 'hsl(var(--input))',
        ring: 'hsl(var(--ring))',
        background: 'hsl(var(--background))',
        foreground: 'hsl(var(--foreground))',
        primary: {
          DEFAULT: 'hsl(var(--primary))',
          foreground: 'hsl(var(--primary-foreground))',
        },
        secondary: {
          DEFAULT: 'hsl(var(--secondary))',
          foreground: 'hsl(var(--secondary-foreground))',
        },
        destructive: {
          DEFAULT: 'hsl(var(--destructive))',
          foreground: 'hsl(var(--destructive-foreground))',
        },
        positive: 'hsl(var(--number-colored))',
        muted: {
          DEFAULT: 'hsl(var(--muted))',
          foreground: 'hsl(var(--muted-foreground))',
        },
        accent: {
          DEFAULT: 'hsl(var(--accent))',
          foreground: 'hsl(var(--accent-foreground))',
        },
        popover: {
          DEFAULT: 'hsl(var(--popover))',
          foreground: 'hsl(var(--popover-foreground))',
        },
        card: {
          DEFAULT: 'hsl(var(--card))',
          foreground: 'hsl(var(--card-foreground))',
        },
        // 파스텔 상태색(2026-12-12 가든 현장 UI D5-B) — 상태는 파스텔 면 + 검은 글자. 글자 자체에 색을 칠하지 않는다.
        tone: {
          ok: 'hsl(var(--tone-ok) / <alpha-value>)',
          warn: 'hsl(var(--tone-warn) / <alpha-value>)',
          bad: 'hsl(var(--tone-bad) / <alpha-value>)',
          info: 'hsl(var(--tone-info) / <alpha-value>)',
        },
        line: 'hsl(var(--line) / <alpha-value>)',
      },
      // 폰트 크기 4단계 램프(2026-09-09 대표 확정) — px 직접 지정(text-[Npx]) 금지, 이 네 토큰만 쓴다.
      // line-height는 건드리지 않는다(기존 text-[Npx]도 font-size만 바꿨음).
      // 2026-09-09 소프트 UI 전환: 제목 두 단계만 키우고 자간을 조여 크기 대비로 위계를 만든다(웨이트는 그대로 400/500).
      fontSize: {
        caption: '12px', // 캡션·라벨·보조
        body: '16.5px', // 본문·UI 기본(버튼·인풋·테이블·탭) — 2026-11-20 대표 지시: 15 → 16.5(1.1배). 캡션·타이틀·디스플레이는 그대로
        title: ['22px', { letterSpacing: '-0.015em' }], // 섹션 타이틀·상단 내비
        display: ['34px', { letterSpacing: '-0.02em' }], // 페이지 타이틀·KPI 큰 숫자
      },
      // 소프트 UI 그림자 — 값은 globals.css 변수(라이트/다크 각각). 보더 대신 이걸로 면을 만든다.
      // 2026-12-12 그림자 폐기(가든 현장 UI) — soft · soft-sm 은 이제 없음(none), inset 은 가는 테두리 한 줄.
      // 그림자가 남는 곳은 떠 있는 것(하단 고정 버튼 · 시트 · 드롭다운 메뉴) 하나뿐: shadow-float.
      boxShadow: {
        soft: 'var(--shadow-soft)',
        'soft-sm': 'var(--shadow-soft-sm)',
        inset: 'var(--shadow-inset)',
        float: 'var(--shadow-float)',
      },
      fontFamily: {
        sans: ['Freesentation', 'system-ui', 'sans-serif'],
        serif: ['Freesentation', 'system-ui', 'sans-serif'],
      },
      // 박스·컨테이너 라운드 전 스케일 통일(2026-08-01 대표 지시, 2026-09-09 소프트 UI 전환으로 10→12px) — full(원형)만 예외.
      // 개별 컴포넌트가 rounded-md/lg/xl/2xl 무엇을 쓰든 같은 값이 나온다.
      borderRadius: {
        DEFAULT: '12px',
        sm: '12px',
        md: '12px',
        lg: '12px',
        xl: '12px',
        '2xl': '12px',
        '3xl': '12px',
        // 2026-12-12 D2-A: 면(요약 카드) 20 · 시트(아래에서 올라오는 창 · 모달) 26 · 누르는 것은 rounded-full.
        surface: '20px',
        sheet: '26px',
      },
    },
  },
  plugins: [],
};

export default config;
