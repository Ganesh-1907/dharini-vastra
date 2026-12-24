import { db } from '../src/db.js';
import { blocks, categories, fabrics, occasions, pages } from './content.js';

/** Categories, fabrics, occasions and page drafts. Safe on a live store: it only fills what is empty. */
export async function seedContent() {
  for (const [table, rows] of [[db.category, categories], [db.fabric, fabrics], [db.occasion, occasions]] as const) {
    const t = table as typeof db.category;
    if (!(await t.count())) await t.createMany({ data: rows.map((r, sortOrder) => ({ ...r, sortOrder })) });
  }
  for (const type of ['HERO', 'BANNER', 'LOOKBOOK', 'STORY'] as const) {
    if (!(await db.contentBlock.count({ where: { type } }))) await db.contentBlock.createMany({ data: blocks.filter((b) => b.type === type).map((b, sortOrder) => ({ ...b, sortOrder })) });
  }
  await db.contentBlock.createMany({ data: pages.map((p, sortOrder) => ({ ...p, sortOrder })), skipDuplicates: true });
  console.log('Categories, fabrics, occasions and page drafts are ready');
}
if (process.argv[1]?.endsWith('seed-content.ts')) await seedContent().finally(() => db.$disconnect());
