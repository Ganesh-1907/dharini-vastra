import { useId, useState } from 'react';
import { saveBlob, upload } from '@/api/client';
import { useAction, useGroups } from '@/api/query';
import { count, number } from '@/lib/format';
import { Button } from '@/ui/button';
import { FormDialog } from '@/ui/dialog';
import { Notice } from '@/ui/page';

interface Result { created: number; updated: number; errors: { line: number; message: string }[] }
/** Same columns, in the same order, as the server's export. */
const COLUMNS = ['handle', 'name', 'description', 'category', 'fabric', 'occasions', 'price', 'mrp', 'cost', 'work_type', 'wash_care', 'length_cm', 'blouse_included', 'blouse_length_cm', 'blouse_note', 'status', 'featured', 'new_arrival', 'sku', 'colour', 'colour_family', 'colour_hex', 'size', 'stitching', 'quantity', 'images'] as const;

function template(category: string, fabric: string) {
  const row = (colour: string, quantity: string): Record<string, string> => ({
    handle: 'example-saree', name: 'Example saree (delete these two lines)', category, fabric, price: '4500', mrp: '5200', cost: '3000', work_type: 'Zari border', wash_care: 'Dry clean only', length_cm: '550',
    blouse_included: 'yes', blouse_length_cm: '80', status: 'draft', featured: 'no', new_arrival: 'yes', colour, colour_family: colour, size: 'Free size', stitching: 'not_applicable', quantity,
  });
  const lines = [row('Red', '2'), row('Green', '1')].map((r) => COLUMNS.map((c) => r[c] ?? '').join(','));
  return new Blob([`\uFEFF${COLUMNS.join(',')}\r\n${lines.join('\r\n')}\r\n`], { type: 'text/csv' });
}

export function ImportDialog({ onClose }: { onClose: () => void }) {
  const id = useId();
  const categories = useGroups('categories');
  const fabrics = useGroups('fabrics');
  const [file, setFile] = useState<File | null>(null);
  const [problem, setProblem] = useState('');
  const send = useAction((f: File) => upload<Result>('/admin/products/import', 'file', [f]), {
    toastErrors: false, done: (r) => (r.errors.length ? '' : `${count(r.created, 'product')} added, ${number(r.updated)} updated`), onDone: (r) => { if (!r.errors.length) onClose(); },
  });
  const errors = send.data?.errors ?? [];
  const submit = () => {
    const wrong = !file ? 'Choose a CSV file.' : file.size > 3 * 1024 * 1024 ? 'The file is larger than 3 MB. Split it into smaller files.' : '';
    setProblem(wrong);
    if (file && !wrong) send.mutate(file);
  };
  return (
    <FormDialog title="Import products from CSV" submit="Import file" wide onClose={onClose} onSubmit={submit} busy={send.isPending} error={send.error} message={problem || undefined}>
      <p>Use one line for each colour and size. Lines with the same handle become one product. A handle that already exists updates that product.</p>
      <Notice>When updating products, download your current products first and edit that file. An empty status turns a product into a draft, and an empty images column removes its photos.</Notice>
      <Button disabled={categories.isPending || fabrics.isPending} onClick={() => saveBlob(template(categories.data?.[0]?.slug ?? 'sarees', fabrics.data?.[0]?.slug ?? 'cotton'), 'dharini-products-template.csv')}>Download a blank template</Button>
      <div>
        <label htmlFor={id} className="mb-1 block font-semibold">CSV file</label>
        <input
          id={id} type="file" accept=".csv,text/csv" disabled={send.isPending} onChange={(e) => { setFile(e.target.files?.[0] ?? null); setProblem(''); send.reset(); }}
          className="block w-full min-h-11 max-w-full file:mr-3 file:min-h-11 file:rounded-md file:border file:border-solid file:border-edge file:bg-surface file:px-3.5 file:font-semibold file:text-text md:file:min-h-9"
        />
        <p className="mt-1 text-[0.8125rem] text-muted">Up to 2,000 lines and 3 MB.</p>
      </div>
      {errors.length > 0 && (
        <div role="alert" className="border-l-4 border-danger bg-danger-soft px-4 py-3">
          <p className="font-semibold">Nothing was imported. Fix {errors.length >= 50 ? 'these first 50 problems' : count(errors.length, 'problem')}, then choose the file again.</p>
          <ul className="mt-2 max-h-56 overflow-y-auto">{errors.map((e, i) => <li key={i} className="py-0.5"><strong>Line {e.line}:</strong> {e.message}</li>)}</ul>
        </div>
      )}
    </FormDialog>
  );
}
