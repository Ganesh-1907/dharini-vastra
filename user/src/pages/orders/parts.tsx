import { motion } from 'framer-motion';
import { Picture } from '@/components/ui';
import { Icon } from '@/components/ui';
import type { Schemas } from '@/api/client';
import { dateTime, STATUS } from '@/lib/format';
import { openExternal } from '@/native';
import { useUi } from '@/stores/ui';

const FLOW = ['PLACED', 'CONFIRMED', 'PACKED', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED'];
const DRAW = 0.35;
/** Every step that happened with its time, then the steps still to come. The thread draws itself downwards. */
export function Timeline({ status, history }: { status: string; history: Schemas['HistoryStep'][] }) {
  const at = FLOW.indexOf(status);
  const steps = [
    ...history.map((h) => ({ key: `${h.status}-${h.createdAt}`, status: h.status as string, note: h.note, time: h.createdAt as string | null })),
    ...(at < 0 ? [] : FLOW.slice(at + 1)).map((s) => ({ key: s, status: s, note: '', time: null })),
  ];
  const last = history.length - 1;
  return (
    <ol>
      {steps.map((s, i) => {
        const done = s.time !== null;
        return (
          <li key={s.key} aria-current={i === last ? 'step' : undefined} className="relative grid grid-cols-[28px_1fr] gap-4 pb-8 last:pb-0">
            {i < steps.length - 1 && <span aria-hidden="true" className="absolute top-7 bottom-0 left-[13px] w-0.5 bg-line">{i < last && <motion.span className="block size-full origin-top bg-gold" initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ delay: i * DRAW, duration: DRAW, ease: 'linear' }} />}</span>}
            <motion.span aria-hidden="true" initial={{ scale: done ? 0.4 : 1, opacity: done ? 0 : 1 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: done ? i * DRAW : 0, duration: 0.3 }} className={`grid size-7 place-items-center rounded-full ${done ? 'bg-primary text-on-primary' : 'border-2 border-line bg-bg'}`}>{done && <Icon name="check" className="size-4" />}</motion.span>
            <div><p className={done ? (i === last ? 'text-lg leading-7 font-bold' : 'font-semibold') : 'text-muted'}>{STATUS[s.status] ?? s.status}{!done && <span className="sr-only"> (not yet)</span>}</p>
              {s.time && <time dateTime={s.time} className="text-sm text-muted">{dateTime(s.time)}</time>}{s.note && <p className="mt-1 text-sm">{s.note}</p>}</div>
          </li>
        );
      })}
    </ol>
  );
}
export function Courier({ order: o }: { order: { courierName: string | null; trackingNumber: string | null; trackingUrl: string | null } }) {
  const toast = useUi((s) => s.toast);
  if (!o.courierName || !o.trackingNumber) return null;
  const number = o.trackingNumber;
  return (
    <div className="border-l-[3px] border-gold bg-surface p-5">
      <p className="font-semibold">Sent with {o.courierName}</p>
      <p className="mt-1">Tracking number <strong className="break-all">{number}</strong></p>
      <div className="mt-2 flex flex-wrap gap-x-6">
        {o.trackingUrl && /^https?:\/\//i.test(o.trackingUrl) && <button type="button" className="link min-h-11 font-semibold" onClick={() => void openExternal(o.trackingUrl!)}>Open the courier's page</button>}
        <button type="button" className="link min-h-11" onClick={() => void navigator.clipboard.writeText(number).then(() => toast('Tracking number copied.'), () => toast('Copying is not allowed here. Press and hold the number instead.', { tone: 'error' }))}>Copy number</button>
      </div>
    </div>
  );
}
export function Thumb({ image, className = 'w-16' }: { image: string | null; className?: string }) {
  return image ? <Picture url={image} alt="" sizes="100px" className={`aspect-[3/4] shrink-0 bg-sunken ${className}`} /> : <span aria-hidden="true" className={`aspect-[3/4] shrink-0 bg-sunken ${className}`} />;
}
