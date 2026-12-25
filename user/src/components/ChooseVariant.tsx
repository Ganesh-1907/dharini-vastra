import type { Schemas } from '@/api/client';
import { choiceText } from '@/lib/format';
import { Sheet } from './ui';

type Product = Schemas['ProductDetail'];
/** Asks which colour or size to put in the cart. Closed while there is no product. */
export function ChooseVariant({ product, busy, onClose, onChoose }: { product: Product | null; busy: boolean; onClose: () => void; onChoose: (product: Product, variantId: string) => void }) {
  return (
    <Sheet open={!!product} onClose={onClose} title="Choose one" side="center">
      <p className="mb-4 text-muted">{product?.name}</p>
      <ul className="space-y-2">
        {product?.variants.map((v) => (
          <li key={v.id}>
            <button type="button" disabled={v.stock === 0 || busy} onClick={() => onChoose(product, v.id)} className="flex min-h-12 w-full items-center gap-3 rounded-sm border border-muted/60 px-4 text-left hover:border-ink disabled:opacity-50">
              <span className="size-6 rounded-full border border-line" style={{ background: v.colourHex }} aria-hidden="true" />
              <span className="flex-1 font-semibold">{choiceText(v)}</span>
              <span className="text-sm text-muted">{v.stock === 0 ? 'Out of stock' : v.lowStock ? `Only ${v.stock} left` : 'In stock'}</span>
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}
