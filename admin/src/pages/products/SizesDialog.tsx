import { useState } from 'react';
import { FormDialog } from '@/ui/dialog';
import { Check, Field, NumberBox } from '@/ui/fields';
import { newVariant, type VariantForm } from './product-form';

const SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];

/** Adds one row per stitched size of a colour, for half sarees. */
export function SizesDialog({ rows, onClose, onAdd }: { rows: VariantForm[]; onClose: () => void; onAdd: (rows: VariantForm[], replace: number | null) => void }) {
  const colours = [...new Set(rows.map((r) => r.colour.trim()).filter(Boolean))];
  const [colour, setColour] = useState(colours[0] ?? '');
  const [sizes, setSizes] = useState(['S', 'M', 'L', 'XL']);
  const [unstitched, setUnstitched] = useState(false);
  const [stock, setStock] = useState<number | null>(0);
  const [problem, setProblem] = useState('');
  const has = (size: string, stitching: VariantForm['stitching']) => rows.some((r) => r.colour.trim() === colour && r.size.toLowerCase() === size.toLowerCase() && r.stitching === stitching);
  const submit = () => {
    const at = rows.findIndex((r) => r.colour.trim() === colour);
    const base = rows[at];
    if (!base) { setProblem('Name a colour first.'); return; }
    const make = (size: string, stitching: VariantForm['stitching']) => newVariant({ colour, colourFamily: base.colourFamily, colourHex: base.colourHex, size, stitching, stock: stock ?? 0 });
    const added = [
      ...SIZES.filter((s) => sizes.includes(s) && !has(s, 'STITCHED')).map((s) => make(s, 'STITCHED')),
      ...(unstitched && !has('Free size', 'UNSTITCHED') ? [make('Free size', 'UNSTITCHED')] : []),
    ];
    if (!added.length) { setProblem('Choose at least one size that is not already listed.'); return; }
    // An untouched first row only held the colour, so the new sizes take its place.
    const placeholder = !base.id && base.size === 'Free size' && base.stitching === 'NOT_APPLICABLE' && !base.stock && !base.sku;
    onAdd(added, placeholder ? at : null);
  };
  return (
    <FormDialog title="Add stitched sizes" submit="Add sizes" onClose={onClose} onSubmit={submit} message={problem} disabled={!colours.length}>
      {colours.length ? (
        <>
          <Field label="Colour">
            {(a) => <select {...a} className="control" value={colour} onChange={(e) => setColour(e.target.value)}>{colours.map((c) => <option key={c}>{c}</option>)}</select>}
          </Field>
          <fieldset>
            <legend className="font-semibold">Sizes</legend>
            <div className="grid grid-cols-3 sm:grid-cols-6">
              {SIZES.map((s) => <Check key={s} label={s} checked={sizes.includes(s)} onChange={(on) => setSizes((l) => (on ? [...l, s] : l.filter((x) => x !== s)))} />)}
            </div>
          </fieldset>
          <Check label="Also offer it unstitched" checked={unstitched} onChange={setUnstitched} />
          <Field label="Opening quantity for each">{(a) => <NumberBox {...a} value={stock} onChange={setStock} placeholder="10" />}</Field>
        </>
      ) : <p>Type a colour name in the first row, then come back here to add its sizes.</p>}
    </FormDialog>
  );
}
