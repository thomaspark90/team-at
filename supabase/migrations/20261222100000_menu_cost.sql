-- 메뉴 원가(출시 전 메뉴의 잔당 재료비 · 원가율) — 2026-12-22 대표 결정(그릴 세션).
--   · 재료(menu_cost_ingredients): 사는 재료(buy)와 만드는 재료(make) 두 종류. 만드는 재료는 자기 레시피(lines)와 완성량으로 단가가 나온다. 깊이 1단.
--   · 재료 단가를 고치면 고치기 전 값을 menu_cost_ingredient_prices 에 남긴다.
--   · 포장 세트(menu_cost_pack_sets): 컵 · 뚜껑 · 빨대 묶음. 변형에 붙인다.
--   · 메뉴(menu_cost_menus) 아래 변형(menu_cost_variants, 예: ICE · HOT)이 각자 레시피와 판매가를 가진다.
--   · 저장본(menu_cost_snapshots): 저장하는 순간의 재료별 단가 · 사용량 · 재료비 · 판매가를 그대로 남긴다.
--     화면의 대표 숫자는 가장 최근 저장본이고, 재료 단가를 고쳐도 저장본은 바뀌지 않는다.
--   · 금액은 모두 원, VAT 포함 기준으로 계산한다(재료 구매가가 VAT 별도면 계산할 때 10% 를 더한다).
--   · 레시피 줄(lines)은 jsonb 배열 [{ ingredientId, qty, unit }] — unit 은 g · ml · ea.
-- 테이블은 전부 finance.*, RLS 켜고 정책 없음 — API(service role)만 접근. 권한 판정은 lib/menu-cost/access.ts(가든 탭 menucost).

create table if not exists finance.menu_cost_ingredients (
  id bigserial primary key,
  kind text not null default 'buy' check (kind in ('buy', 'make')),
  name text not null,
  price numeric not null default 0 check (price >= 0), -- 사는 재료: 구매가(원). 만드는 재료는 0
  vat_included boolean not null default true,          -- 구매가가 VAT 포함인지
  pack_qty numeric not null check (pack_qty > 0),       -- 사는 재료: 구매 용량 합계. 만드는 재료: 완성량. g · ml 로 환산해 저장(1kg = 1000)
  pack_unit text not null check (pack_unit in ('g', 'ml', 'ea')), -- 이 재료의 기준 단위
  g_per_ml numeric check (g_per_ml > 0),                -- 환산값: 1ml 가 몇 g 인지. 없으면 g ↔ ml 를 섞어 쓸 수 없다
  yield_rate numeric not null default 1 check (yield_rate > 0 and yield_rate <= 1), -- 수율(쓸 수 있는 비율). 1 = 손실 없음
  price_date date,                                      -- 구매가 기준일
  lines jsonb not null default '[]'::jsonb,             -- 만드는 재료의 레시피
  reorder_item_id bigint references finance.reorder_items(id) on delete set null, -- 발주 품목에서 가져왔으면 그 품목
  note text not null default '',
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by_name text
);
comment on table finance.menu_cost_ingredients is '메뉴 원가 재료표. 지우지 않고 deleted_at 으로 숨긴다(저장본 · 레시피가 가리키므로).';

create table if not exists finance.menu_cost_ingredient_prices (
  id bigserial primary key,
  ingredient_id bigint not null references finance.menu_cost_ingredients(id) on delete cascade,
  price numeric not null,
  vat_included boolean not null,
  pack_qty numeric not null,
  pack_unit text not null,
  g_per_ml numeric,
  yield_rate numeric not null,
  price_date date,
  replaced_at timestamptz not null default now(), -- 이 값이 새 값으로 바뀐 때
  replaced_by_name text
);
comment on table finance.menu_cost_ingredient_prices is '재료 단가 변경 이력 — 바뀌기 전 값.';
create index if not exists menu_cost_ingredient_prices_idx on finance.menu_cost_ingredient_prices (ingredient_id, replaced_at desc);

create table if not exists finance.menu_cost_pack_sets (
  id bigserial primary key,
  name text not null,
  lines jsonb not null default '[]'::jsonb,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by_name text
);
comment on table finance.menu_cost_pack_sets is '포장 세트 — 포장 한 잔에 붙는 소모품 묶음.';

create table if not exists finance.menu_cost_menus (
  id bigserial primary key,
  name text not null,
  category text not null default 'drink' check (category in ('drink', 'dessert', 'brunch')),
  status text not null default 'draft' check (status in ('draft', 'confirmed', 'archived')),
  yield_count numeric not null default 1 check (yield_count > 0), -- 레시피 한 번으로 나오는 수량. 음료는 1, 한 판에 12개 굽는 디저트는 12
  note text not null default '',
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by_name text
);
comment on table finance.menu_cost_menus is '메뉴 원가 — 메뉴. 상태: 검토 중(draft) · 확정(confirmed) · 보관(archived).';

create table if not exists finance.menu_cost_variants (
  id bigserial primary key,
  menu_id bigint not null references finance.menu_cost_menus(id) on delete cascade,
  name text not null default '',
  sale_price int check (sale_price >= 0), -- 예정 판매가(원, VAT 포함). 비어 있으면 미정
  pack_set_id bigint references finance.menu_cost_pack_sets(id) on delete set null,
  lines jsonb not null default '[]'::jsonb,
  sort int not null default 0,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by_name text
);
create index if not exists menu_cost_variants_menu_idx on finance.menu_cost_variants (menu_id) where deleted_at is null;

create table if not exists finance.menu_cost_snapshots (
  id bigserial primary key,
  variant_id bigint not null references finance.menu_cost_variants(id) on delete cascade,
  sale_price int,                    -- 저장 당시 예정 판매가(원, VAT 포함)
  cost_store numeric not null,       -- 저장 당시 매장 기준 재료비(원, VAT 포함)
  cost_takeout numeric not null,     -- 저장 당시 포장 기준 재료비(원, VAT 포함) = 매장 기준 + 포장 세트
  detail jsonb not null,             -- 저장 당시 재료별 단가 · 사용량 · 금액(SnapshotDetail)
  confirmed boolean not null default false, -- 메뉴를 「확정」할 때의 저장본
  saved_at timestamptz not null default now(),
  saved_by_name text
);
comment on table finance.menu_cost_snapshots is '메뉴 원가 저장본 — 저장 당시 값. 재료 단가를 고쳐도 바뀌지 않는다.';
create index if not exists menu_cost_snapshots_variant_idx on finance.menu_cost_snapshots (variant_id, saved_at desc);

create table if not exists finance.menu_cost_settings (
  id int primary key default 1 check (id = 1),
  target_min numeric check (target_min > 0 and target_min < 1), -- 목표 원가율 아래 끝(0.25 = 25%). 비어 있으면 원가율만 보여준다
  target_max numeric check (target_max > 0 and target_max < 1),
  updated_at timestamptz not null default now(),
  updated_by_name text
);
insert into finance.menu_cost_settings (id) values (1) on conflict (id) do nothing;

alter table finance.menu_cost_ingredients enable row level security;
alter table finance.menu_cost_ingredient_prices enable row level security;
alter table finance.menu_cost_pack_sets enable row level security;
alter table finance.menu_cost_menus enable row level security;
alter table finance.menu_cost_variants enable row level security;
alter table finance.menu_cost_snapshots enable row level security;
alter table finance.menu_cost_settings enable row level security;

grant all on table
  finance.menu_cost_ingredients,
  finance.menu_cost_ingredient_prices,
  finance.menu_cost_pack_sets,
  finance.menu_cost_menus,
  finance.menu_cost_variants,
  finance.menu_cost_snapshots,
  finance.menu_cost_settings
to service_role;
grant usage, select on sequence
  finance.menu_cost_ingredients_id_seq,
  finance.menu_cost_ingredient_prices_id_seq,
  finance.menu_cost_pack_sets_id_seq,
  finance.menu_cost_menus_id_seq,
  finance.menu_cost_variants_id_seq,
  finance.menu_cost_snapshots_id_seq
to service_role;

notify pgrst, 'reload schema';
