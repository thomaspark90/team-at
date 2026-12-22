-- 메뉴 원가 — 포장 할인(2026-12-22 대표 결정).
--   · 메뉴에 적는 판매가(sale_price)는 매장(홀) 기준이다. 포장 판매가 = 매장 판매가 − 포장 할인(모든 메뉴 공통, 원, VAT 포함).
--   · 원가율은 둘로 낸다 — 매장: 매장 재료비(포장 용기 값 없음) ÷ 매장 판매가 / 포장: 포장 재료비 ÷ 포장 판매가.
--   · 저장본에는 저장 당시의 포장 할인을 같이 굳힌다 — 설정을 바꿔도 지난 저장본의 원가율은 그대로다.

alter table finance.menu_cost_settings
  add column if not exists takeout_discount int not null default 0 check (takeout_discount >= 0);
comment on column finance.menu_cost_settings.takeout_discount is '포장 할인(원, VAT 포함). 포장 판매가 = 매장 판매가 − 이 값';

alter table finance.menu_cost_snapshots
  add column if not exists takeout_discount int not null default 0 check (takeout_discount >= 0);
comment on column finance.menu_cost_snapshots.takeout_discount is '저장 당시 포장 할인(원)';

-- 가든서비스 포장 할인 500원. 이 칸이 생기기 전 저장본도 같은 값으로 맞춘다(그때도 포장은 500원 할인이었다).
update finance.menu_cost_settings set takeout_discount = 500 where id = 1 and takeout_discount = 0;
update finance.menu_cost_snapshots set takeout_discount = 500 where takeout_discount = 0;

notify pgrst, 'reload schema';
