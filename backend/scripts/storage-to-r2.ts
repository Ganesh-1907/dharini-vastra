import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { db } from '../src/db.js';
import { LOCAL_ROOT, r2 } from '../src/providers/storage.js';
import { WIDTHS } from '../src/services/media.js';

/** Copies every picture and video the store uses from this computer to R2. The local files stay. Safe to run again. */
const TYPES: Record<string, string> = { webp: 'image/webp', mp4: 'video/mp4', webm: 'video/webm' };
const columns = await db.$queryRaw<{ t: string; c: string }[]>`
  SELECT c.table_name::text AS t, c.column_name::text AS c FROM information_schema.columns c
  JOIN information_schema.tables x USING (table_schema, table_name)
  WHERE table_schema = 'public' AND x.table_type = 'BASE TABLE' AND data_type = 'text'`;
const keys = new Set<string>();
for (const { t, c } of columns)
  for (const row of await db.$queryRawUnsafe<{ v: string }[]>(`SELECT DISTINCT "${c}" AS v FROM "${t}" WHERE "${c}" LIKE '%/media/%'`))
    for (const [, key] of row.v.matchAll(/\/media\/([\w/-]+(?:\{w\})?\.\w+)/g)) for (const w of WIDTHS) keys.add(key!.replace('{w}', String(w)));

const target = r2();
const list = [...keys];
let done = 0;
const lost: string[] = [];
await Promise.all(Array.from({ length: 10 }, async (_, lane) => {
  for (let i = lane; i < list.length; i += 10) {
    const key = list[i]!;
    const data = await readFile(path.join(LOCAL_ROOT, key)).catch(() => null);
    if (!data) { lost.push(key); continue; }
    await target.put(key, data, TYPES[path.extname(key).slice(1)] ?? 'application/octet-stream');
    done++;
  }
}));
console.log(`${done} of ${list.length} files copied to R2.`);
if (lost.length) { console.log(`Not on this computer:\n${lost.join('\n')}`); process.exitCode = 1; }
await db.$disconnect();
