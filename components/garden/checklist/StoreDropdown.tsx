import { STORES, type StoreId } from '@/lib/types';
import Chevron from './Chevron';

// 지점 고르기 — 제목 오른쪽의 작은 회색 드롭다운 「판교 ⌄」(2026-12-11). 거의 안 바꾸는 값이라 탭 대신 이 모양으로 둔다.
// 고를 수 있는 지점이 하나 이하면 아무것도 그리지 않는다.
export default function StoreDropdown({ value, onChange, stores }: { value: StoreId; onChange: (s: StoreId) => void; stores?: StoreId[] }) {
  const list = STORES.filter((s) => !stores || stores.includes(s.id));
  if (list.length <= 1) return null;
  return (
    <label className="flex min-h-10 items-center text-body text-muted-foreground">
      <select aria-label="지점" className="cursor-pointer appearance-none bg-transparent pr-1 text-right outline-none [field-sizing:content]" value={value} onChange={(e) => onChange(e.target.value as StoreId)}>
        {list.map((s) => (
          <option key={s.id} value={s.id}>
            {s.short}
          </option>
        ))}
      </select>
      <Chevron />
    </label>
  );
}
