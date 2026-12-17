import type { BrewType, StoreId } from '@/lib/types';
import { STORES } from '@/lib/types';
import { brewOnStyle } from '@/lib/garden/brew-colors';
import { CloseButton } from '@/components/nav/CloseLink';

// 레시피 카드 머리 — 원두명 · 지점(· 사람) · HOT/ICE · 닫기. 추출 화면의 수정 창(RecipeQuickEdit)과 필터커피 탭의 설정 창(RecipeForm)이 같이 쓴다.
const BREW_TYPES: BrewType[] = ['hot', 'ice'];

export default function RecipeCardHead({
  label,
  store,
  note,
  brewType,
  onBtChange,
  onClose,
}: {
  label: string;
  store: StoreId;
  note?: string; // 지점 옆에 붙는 말 — 수정하는 사람 등
  brewType: BrewType;
  onBtChange: (bt: BrewType) => void;
  onClose: () => void;
}) {
  return (
    <header style={{ flexShrink: 0, display: 'flex', alignItems: 'center', gap: 12, padding: '20px 16px 16px 24px' }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <h2 className="text-body font-medium" style={{ margin: 0, lineHeight: 1.35, wordBreak: 'keep-all', overflowWrap: 'anywhere' }}>
          {label}
        </h2>
        <p className="text-caption text-muted-foreground" style={{ margin: '2px 0 0' }}>
          {STORES.find((s) => s.id === store)?.short}
          {note && ` · ${note}`}
        </p>
      </div>
      <div className="ta-seg" style={{ flexShrink: 0, flexWrap: 'nowrap' }}>
        {BREW_TYPES.map((t) => (
          <button key={t} type="button" aria-pressed={t === brewType} onClick={() => t !== brewType && onBtChange(t)} className={`ta-seg-item justify-center ${t === brewType ? 'ta-seg-on' : ''}`} style={{ width: 60, padding: 0, ...(t === brewType ? brewOnStyle(t) : {}) }}>
            {t.toUpperCase()}
          </button>
        ))}
      </div>
      <CloseButton onClick={onClose} label="레시피 수정 닫기" />
    </header>
  );
}
