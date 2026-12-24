import { useId, useState, type DragEvent } from 'react';
import { useFieldArray, useFormState, useWatch, type Control } from 'react-hook-form';
import { Button, IconButton } from '@/ui/button';
import { SelectField, TextField } from '@/ui/fields';
import { IMAGE_TYPES, uploadMessage, uploadPhotos } from '@/ui/image-upload';
import { Icon } from '@/ui/icon';
import { Picture } from '@/ui/picture';
import type { ProductForm } from './product-form';

const MAX = 20;
const NOTES = ['Cover photo', 'Drape view, shown on hover'];

export function ImagesField({ control, onBusy }: { control: Control<ProductForm, unknown, unknown>; onBusy: (busy: boolean) => void }) {
  const { fields, append, remove, move } = useFieldArray({ control, name: 'images', keyName: 'key' });
  const variants = useWatch({ control, name: 'variants' });
  const { errors } = useFormState({ control, name: 'images' });
  const id = useId();
  const [sending, setSending] = useState(0);
  const [error, setError] = useState('');
  const [dragged, setDragged] = useState<number | null>(null);
  const [said, setSaid] = useState('');
  const colours = [...new Set(variants.map((v) => v.colour.trim()).filter(Boolean))];
  const problem = error || errors.images?.root?.message || errors.images?.message;

  const add = async (list: Iterable<File>) => {
    const files = [...list].filter((f) => f.type.startsWith('image/') || /\.(heic|heif|avif)$/i.test(f.name));
    if (!files.length) return;
    if (fields.length + files.length > MAX) { setError(`A product can have up to ${MAX} photos. You can add ${MAX - fields.length} more.`); return; }
    setError('');
    setSending(files.length);
    onBusy(true);
    try {
      const urls = await uploadPhotos(files);
      append(urls.map((url) => ({ url, alt: '', colour: null })), { shouldFocus: false });
    } catch (e) {
      setError(uploadMessage(e));
    } finally {
      setSending(0);
      onBusy(false);
    }
  };
  const shift = (from: number, to: number) => {
    if (to < 0 || to >= fields.length || from === to) return;
    move(from, to);
    setSaid(`Photo ${from + 1} is now photo ${to + 1}`);
  };
  const drop = (e: DragEvent, to: number) => {
    if (dragged === null) return;
    e.preventDefault();
    e.stopPropagation();
    shift(dragged, to);
    setDragged(null);
  };
  return (
    <div>
      <div
        onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); }}
        onDrop={(e) => { if (!e.dataTransfer.files.length || sending) return; e.preventDefault(); void add(e.dataTransfer.files); }}
        className="rounded-md border border-dashed border-edge p-4"
      >
        <label htmlFor={id} className="font-semibold">Add photos</label>
        <p id={`${id}-h`} className="mb-2 text-muted">Choose several at once, or drop them here. JPG, PNG, WebP or AVIF, up to 10 MB each. Tall photos (4 by 5) look best.</p>
        <input
          id={id} type="file" multiple accept={IMAGE_TYPES} disabled={sending > 0} aria-describedby={`${id}-h`}
          onChange={(e) => { const files = [...(e.target.files ?? [])]; e.target.value = ''; void add(files); }}
          className="block w-full min-h-11 max-w-full file:mr-3 file:min-h-11 file:rounded-md file:border file:border-solid file:border-edge file:bg-surface file:px-3.5 file:font-semibold file:text-text md:file:min-h-9"
        />
        {sending > 0 && <p role="status" className="mt-2">Uploading {sending === 1 ? 'the photo' : `${sending} photos`}…</p>}
      </div>
      {problem && <p role="alert" className="mt-2 font-semibold text-danger">{problem}</p>}
      <p role="status" className="sr-only">{said}</p>
      <ol className="mt-4 grid gap-x-6 gap-y-5 lg:grid-cols-2">
        {fields.map((f, i) => (
          <li
            key={f.key} onDragOver={(e) => { if (dragged !== null) e.preventDefault(); }} onDrop={(e) => drop(e, i)}
            className={`flex gap-3 ${dragged === i ? 'opacity-50' : ''}`}
          >
            <div className="w-28 shrink-0">
              <div draggable onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(i)); setDragged(i); }} onDragEnd={() => setDragged(null)} className="relative cursor-grab active:cursor-grabbing">
                <Picture src={f.url} alt={f.alt || `Photo ${i + 1}`} className="pointer-events-none aspect-[4/5] w-full rounded" />
                <span className="absolute top-1 right-1 rounded bg-surface p-1 text-text"><Icon name="grip" size={14} /></span>
              </div>
              <div className="flex justify-between">
                <IconButton label={`Move photo ${i + 1} earlier`} icon="left" disabled={i === 0} onClick={() => shift(i, i - 1)} />
                <IconButton label={`Move photo ${i + 1} later`} icon="right" disabled={i === fields.length - 1} onClick={() => shift(i, i + 1)} />
              </div>
            </div>
            <div className="min-w-0 grow space-y-2">
              <p className="font-semibold">{NOTES[i] ?? `Photo ${i + 1}`}</p>
              <TextField control={control} name={`images.${i}.alt`} label="Describe the photo" placeholder="For example: red silk saree with a gold border" hint="Read aloud to people who cannot see it." maxLength={200} />
              <SelectField control={control} name={`images.${i}.colour`} label="Shows the colour" nullable empty="Any colour" options={colours.map((c) => ({ value: c, label: c }))} />
              <Button look="quiet" icon="trash" onClick={() => remove(i)}>Remove photo</Button>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
