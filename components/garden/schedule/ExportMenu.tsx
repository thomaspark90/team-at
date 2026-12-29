// 근무표 인쇄 · PDF(인쇄 보기) 링크. 그림으로 받기는 「일 · 주 · 월」 옆 「공유하기」 버튼(ImageExport)으로 옮겼다(2026-12-29).
export default function ExportMenu({ printHref, itemClass }: { printHref: string; itemClass?: string }) { // itemClass — 「⋯」 메뉴 안에서는 메뉴 줄로 그린다
  return <a href={printHref} target="_blank" rel="noreferrer" className={itemClass ?? 'text-caption text-muted-foreground underline underline-offset-2 hover:text-foreground'}>인쇄 · PDF</a>;
}
