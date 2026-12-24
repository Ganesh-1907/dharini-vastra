import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router';
import { CartLines, CartTotals } from '@/components/cart/CartLines';
import { Empty, Icon, LinkButton, Sheet, Skeleton } from '@/components/ui';
import { useCart } from '@/hooks/data';
import { media } from '@/lib/config';
import { useUi } from '@/stores/ui';

export function CartDrawer() {
  const { cartOpen, setCartOpen } = useUi();
  const { pathname } = useLocation();
  const { lines, saved, cart } = useCart();
  useEffect(() => setCartOpen(false), [pathname, setCartOpen]);
  const close = () => setCartOpen(false);
  const blocked = lines.some((l) => l.problem);
  return (
    <Sheet open={cartOpen} onClose={close} title="Your cart" footer={lines.length > 0 && <div className="space-y-4"><CartTotals compact />
      <div className="grid grid-cols-2 gap-3"><LinkButton look="outline" to="/cart" className="px-3">View cart</LinkButton>{blocked ? <LinkButton to="/cart" className="px-3">Fix items</LinkButton> : <LinkButton to="/checkout" className="px-3">Checkout</LinkButton>}</div></div>}>
      {!cart ? <Skeleton className="h-32" /> : lines.length || saved.length ? <CartLines compact /> : <Empty title="Your cart is empty" text="Sarees you add will wait for you here."><LinkButton to="/shop" onClick={close}>Browse sarees</LinkButton></Empty>}
    </Sheet>
  );
}

/** The picture travels from the product to the cart icon, so it is clear where it went. */
function Flight({ id, image, from }: { id: number; image: string; from: DOMRect }) {
  const land = useUi((s) => s.land);
  const still = useReducedMotion();
  const done = useRef(false);
  const finish = () => { if (!done.current) { done.current = true; land(id); } };
  const to = [...document.querySelectorAll('[data-cart-target]')].map((e) => e.getBoundingClientRect()).find((r) => r.width > 0);
  useEffect(() => { if (still || !to) finish(); });
  if (still || !to) return null;
  const x = to.left + to.width / 2 - (from.left + from.width / 2), y = to.top + to.height / 2 - (from.top + from.height / 2);
  return <motion.img src={media(image, 400)} alt="" className="pointer-events-none fixed z-[70] object-cover" style={{ left: from.left, top: from.top, width: from.width, height: from.height }} initial={{ x: 0, y: 0, scale: 1, opacity: 0.95 }} animate={{ x, y, scale: 0.06, opacity: [0.95, 0.95, 0.3] }} transition={{ duration: 0.75, ease: [0.5, 0, 0.2, 1] }} onAnimationComplete={finish} />;
}
export function Flights() {
  const flights = useUi((s) => s.flights);
  return <>{flights.map((f) => <Flight key={f.id} {...f} />)}</>;
}
export function Toasts() {
  const { toasts, dismiss } = useUi();
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-4 bottom-[calc(var(--tabbar)+12px)] z-[60] flex flex-col items-center gap-2 lg:bottom-8">
      <AnimatePresence>{toasts.map((t) => (
        <motion.div key={t.id} layout initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className={`pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-sm py-1.5 pr-1.5 pl-5 ${t.tone === 'error' ? 'border border-danger bg-surface text-danger' : 'bg-ink text-bg'}`}>
          <p className="flex-1 py-2 text-[15px] font-semibold">{t.text}</p>
          {t.action && <Link to={t.action.to} onClick={() => dismiss(t.id)} className="px-2 py-2.5 font-bold underline underline-offset-4">{t.action.label}</Link>}
          <button type="button" aria-label="Dismiss message" onClick={() => dismiss(t.id)} className="grid size-11 place-items-center"><Icon name="close" className="size-5" /></button>
        </motion.div>))}</AnimatePresence>
    </div>
  );
}
