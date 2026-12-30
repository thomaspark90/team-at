import type { CrewKey } from '@/lib/schedule/crews';
import type { ImageColor, ImageFill, ScheduleImage } from '@/lib/schedule/export-image';
import { crewDeep, crewFlat } from './crewColors';

// 근무표 이미지를 캔버스에 칠해 PNG 로 만든다. 무엇을 그릴지는 lib/schedule/export-image 가 정한다. 브라우저 안에서만 만든다(서버 전송 없음).
// 그림은 늘 밝은 바탕이다 — 단톡방에 올라가는 사진이라 앱의 어두운 화면 설정을 따르지 않는다.
const COLOR: Record<ImageColor, string> = { fg: 'hsl(0 0% 7%)', muted: 'hsl(0 0% 38%)', faint: 'hsl(0 0% 7% / 0.22)', red: 'hsl(8 60% 45%)', dim: 'hsl(0 0% 7% / 0.5)', warn: 'hsl(30 70% 38%)' };
const LINE = { fg: 'hsl(0 0% 7%)', line: 'hsl(0 0% 91.8%)' };
const fillOf = (f: ImageFill) => (f === 'rest' ? 'hsl(40 11% 94.5%)' : f === 'warn' ? 'hsl(42 86% 80%)' : crewFlat(f as CrewKey));
// 글자 굵기(2026-12-30 대표 선택): 본문 300 · 제목 · 조 글자 · 내 이름 400 — 앱 화면보다 한 단계 얇게.
// 앱 화면은 300 을 쓰지 않기로 했으므로(globals.css D6-B) 그림 전용 글꼴 이름으로 따로 싣는다 — 앱의 'Freesentation' 에는 300 이 생기지 않는다.
const SHARE_FONT = 'Freesentation Share';
const FONT = `'${SHARE_FONT}', Freesentation, system-ui, -apple-system, 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif`;
const WEIGHT = { normal: 300, bold: 400 };
let fontsReady: Promise<unknown> | null = null;
const loadFonts = () =>
  (fontsReady ??= Promise.all(
    [
      ['300', '/fonts/Freesentation-3Light.woff2'],
      ['400', '/fonts/Freesentation-4Regular.woff2'],
    ].map(async ([weight, url]) => {
      const face = new FontFace(SHARE_FONT, `url(${url}) format('woff2')`, { weight });
      document.fonts.add(await face.load());
    }),
  ).catch(() => {
    fontsReady = null; // 못 실으면 앱 글꼴(400)로 칠하고, 다음에 다시 시도한다
  }));
// iOS 사파리의 캔버스 한도(약 1,677만 화소)를 넘지 않게 — 사람이 아주 많은 달은 그림을 줄인다
const MAX_AREA = 16_000_000;

export async function paintScheduleImage(image: ScheduleImage): Promise<Blob> {
  // 앱 글꼴이 아직 안 실렸으면 기다린다 — 안 그러면 첫 그림만 시스템 글꼴로 나온다
  await Promise.all([loadFonts(), document.fonts.load(`400 40px Freesentation`)]).catch(() => undefined);
  // 2배로 칠한다(가로 2160px) — 카카오톡이 줄여 보내거나 받는 사람이 확대해도 글자가 또렷하게(2026-12-29 대표 지시). 한도를 넘는 그림만 덜 키운다
  const scale = Math.min(2, Math.sqrt(MAX_AREA / (image.width * image.height)));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('이미지를 만들지 못했습니다.');
  ctx.scale(scale, scale);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, image.width, image.height);
  ctx.textBaseline = 'middle';
  for (const op of image.ops) {
    if (op.t === 'rect') {
      ctx.fillStyle = op.deep ? crewDeep(op.fill as CrewKey) : fillOf(op.fill);
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(op.x, op.y, op.w, op.h, op.r);
      else ctx.rect(op.x, op.y, op.w, op.h);
      ctx.fill();
    } else if (op.t === 'line') {
      ctx.fillStyle = LINE[op.color];
      ctx.fillRect(op.x1, op.y - 1, op.x2 - op.x1, op.color === 'fg' ? 3 : 2);
    } else {
      const font = (size: number) => `${op.bold ? WEIGHT.bold : WEIGHT.normal} ${size}px ${FONT}`;
      ctx.font = font(op.size);
      // 칸보다 긴 글자(긴 이름 · 30분 단위 시각)는 칸에 맞게 줄인다
      const w = ctx.measureText(op.text).width;
      if (op.maxW && w > op.maxW) ctx.font = font((op.size * op.maxW) / w);
      ctx.fillStyle = COLOR[op.color];
      ctx.textAlign = op.align;
      ctx.fillText(op.text, op.x, op.y);
    }
  }
  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/png'));
  if (!blob) throw new Error('이미지를 만들지 못했습니다.');
  return blob;
}
