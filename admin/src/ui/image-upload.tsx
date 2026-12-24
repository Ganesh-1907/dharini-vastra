import { useId, useState } from 'react';
import { upload } from '@/api/client';
import { messageOf } from '@/api/errors';
import { Button } from './button';
import { Picture } from './picture';

export const IMAGE_TYPES = 'image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif';
const MB = 1024 * 1024;

/** Uploads photos in batches the server accepts and gives back their addresses in order. */
export async function uploadPhotos(files: File[]): Promise<string[]> {
  const big = files.find((f) => f.size > 12 * MB);
  if (big) throw new Error(`${big.name} is larger than 12 MB. Choose a smaller copy.`);
  const urls: string[] = [];
  for (let i = 0; i < files.length; i += 4) {
    urls.push(...(await upload<{ urls: string[] }>('/admin/uploads/images', 'files', files.slice(i, i + 4))).urls);
  }
  return urls;
}
export const uploadMessage = (e: unknown) => (e instanceof Error && e.name === 'Error' ? e.message : messageOf(e));

/** One picture that can be replaced or removed. */
export function ImageUpload({ label, hint, value, onChange, focusX, onBusy }: { label: string; hint?: string; value: string | null; onChange: (url: string | null) => void; focusX?: number; onBusy?: (busy: boolean) => void }) {
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pick = async (input: HTMLInputElement) => {
    const files = [...(input.files ?? [])].slice(0, 1);
    input.value = '';
    if (!files.length) return;
    setBusy(true);
    onBusy?.(true);
    setError('');
    try {
      onChange((await uploadPhotos(files))[0] ?? null);
    } catch (e) {
      setError(uploadMessage(e));
    } finally {
      setBusy(false);
      onBusy?.(false);
    }
  };
  return (
    <div>
      <label htmlFor={id} className="mb-1 block font-semibold">{label}</label>
      <div className="flex flex-wrap items-start gap-4">
        <Picture src={value} alt={value ? 'Current picture' : ''} width={800} focusX={focusX} className="aspect-[4/5] w-28 rounded" />
        <div className="min-w-0 flex-1 basis-48 space-y-2">
          <input id={id} type="file" accept={IMAGE_TYPES} disabled={busy} aria-describedby={`${id}-h`} onChange={(e) => void pick(e.currentTarget)} className="block w-full min-h-11 max-w-full text-sm file:mr-3 file:min-h-11 file:rounded-md file:border file:border-solid file:border-edge file:bg-surface file:px-3.5 file:font-semibold file:text-text md:file:min-h-9" />
          <p id={`${id}-h`} className="text-[0.8125rem] text-muted">{hint ?? 'JPG, PNG, WebP or AVIF, up to 12 MB.'}</p>
          {busy && <p role="status">Uploading the photo…</p>}
          {error && <p role="alert" className="font-semibold text-danger">{error}</p>}
          {value && !busy && <Button look="danger-outline" onClick={() => onChange(null)}>Remove picture</Button>}
        </div>
      </div>
    </div>
  );
}
