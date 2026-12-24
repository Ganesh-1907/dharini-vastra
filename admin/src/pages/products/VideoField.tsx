import { useId, useState } from 'react';
import { useController, type Control } from 'react-hook-form';
import { upload } from '@/api/client';
import { messageOf } from '@/api/errors';
import { imageUrl } from '@/lib/image';
import { Button } from '@/ui/button';
import type { ProductForm } from './product-form';

export function VideoField({ control, onBusy }: { control: Control<ProductForm, unknown, unknown>; onBusy: (busy: boolean) => void }) {
  const { field: { value, onChange } } = useController({ control, name: 'videoUrl' });
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pick = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 60 * 1024 * 1024) { setError('Videos can be up to 60 MB.'); return; }
    setError('');
    setBusy(true);
    onBusy(true);
    try {
      onChange((await upload<{ url: string }>('/admin/uploads/video', 'file', [file])).url);
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
      onBusy(false);
    }
  };
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="block font-semibold">{value ? 'Replace the video' : 'Add a video (optional)'}</label>
      {value && <video src={imageUrl(value)} controls preload="metadata" className="max-h-72 max-w-full rounded bg-sunken" />}
      <input
        id={id} type="file" accept="video/mp4,video/webm" disabled={busy} aria-describedby={`${id}-h`}
        onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; void pick(f); }}
        className="block w-full min-h-11 max-w-full file:mr-3 file:min-h-11 file:rounded-md file:border file:border-solid file:border-edge file:bg-surface file:px-3.5 file:font-semibold file:text-text md:file:min-h-9"
      />
      <p id={`${id}-h`} className="text-[0.8125rem] text-muted">MP4 or WebM, up to 60 MB. A short clip of the fall and border works well.</p>
      {busy && <p role="status">Uploading the video. Keep this page open…</p>}
      {error && <p role="alert" className="font-semibold text-danger">{error}</p>}
      {value && !busy && <Button look="danger-outline" onClick={() => onChange(null)}>Remove video</Button>}
    </div>
  );
}
