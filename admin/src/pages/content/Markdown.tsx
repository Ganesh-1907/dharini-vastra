import type { ReactNode } from 'react';
import { USER_URL } from '@/env';
import { textLink } from '@/ui/button';

/** The same small Markdown the store understands. Everything is rendered as text by React, so it can never run as code. */
function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\((?:[^()\s]|\([^()\s]*\))+\))/).map((part, i) => {
    const bold = /^\*\*([^*]+)\*\*$/.exec(part);
    if (bold) return <strong key={i}>{bold[1]}</strong>;
    const link = /^\[([^\]]+)\]\((.+)\)$/.exec(part);
    if (!link) return part;
    const [, label, to = ''] = link;
    const href = /^\/(?!\/)/.test(to) ? USER_URL + to : /^(https?:|mailto:|tel:)/i.test(to) ? to : null;
    return href ? <a key={i} href={href} target="_blank" rel="noopener noreferrer" className={textLink}>{label}</a> : label;
  });
}
const kind = (line: string) => (/^#{1,3} /.test(line) ? 'head' : /^[-*] /.test(line) ? 'ul' : /^\d+\. /.test(line) ? 'ol' : 'p');

export function Markdown({ text }: { text: string }) {
  const out: ReactNode[] = [];
  for (const block of text.replace(/\r/g, '').split(/\n\s*\n/)) {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    for (let i = 0; i < lines.length;) {
      const line = lines[i] ?? '';
      const k = kind(line);
      const key = out.length;
      if (k === 'head') {
        const content = inline(line.replace(/^#+ /, ''));
        out.push(line.startsWith('### ') ? <h4 key={key} className="mt-4 font-bold">{content}</h4> : <h3 key={key} className="mt-6 font-display text-2xl font-semibold first:mt-0">{content}</h3>);
        i += 1;
        continue;
      }
      const group: string[] = [];
      for (let next = lines[i]; next !== undefined && kind(next) === k; next = lines[i]) { group.push(next); i += 1; }
      if (k === 'p') { out.push(<p key={key} className="mt-3 first:mt-0">{inline(group.join(' '))}</p>); continue; }
      const items = group.map((l, n) => <li key={n}>{inline(l.replace(/^([-*]|\d+\.) /, ''))}</li>);
      out.push(k === 'ul' ? <ul key={key} className="mt-3 list-disc space-y-1 pl-5">{items}</ul> : <ol key={key} className="mt-3 list-decimal space-y-1 pl-6">{items}</ol>);
    }
  }
  return <div className="text-base leading-relaxed [overflow-wrap:anywhere]">{out}</div>;
}
