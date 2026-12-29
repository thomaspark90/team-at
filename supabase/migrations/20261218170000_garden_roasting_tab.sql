-- 교육 「로스팅」 탭(2026-12-18) — 읽는 자료라 「커피 추출 이론」을 볼 수 있는 계정에 함께 켠다.
-- tabs 가 null 인 계정은 전체 허용이라 건드리지 않는다. 새 간편 계정은 SIMPLE_ACCOUNT_TABS 로 받는다. (멱등)
update finance.garden_tab_access
set tabs = array_append(tabs, 'roasting'), updated_at = now()
where tabs is not null
  and 'theory' = any(tabs)
  and not ('roasting' = any(tabs));
