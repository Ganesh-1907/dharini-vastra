import type { ReactNode } from 'react';
import { Link } from 'react-router';

/** Bold and links. Everything is rendered as text by React, so page content can never run as code. */
function inline(text: string): ReactNode[] {
  // Link addresses may contain one level of brackets, as many Wikimedia addresses do.
  return text.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\((?:[^()\s]|\([^()\s]*\))+\))/).map((part, i) => {
    const bold = /^\*\*([^*]+)\*\*$/.exec(part);
    if (bold) return <strong key={i}>{bold[1]}</strong>;
    const link = /^\[([^\]]+)\]\((.+)\)$/.exec(part);
    if (!link) return part;
    const [, label, to = ''] = link;
    if (/^\/(?!\/)/.test(to)) return <Link key={i} to={to} className="link">{label}</Link>;
    if (/^(https?:|mailto:|tel:)/i.test(to)) return <a key={i} href={to} className="link" {...(/^http/i.test(to) ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>{label}</a>;
    return label;
  });
}
const kind = (line: string) => (/^#{1,3} /.test(line) ? 'head' : /^[-*] /.test(line) ? 'ul' : /^\d+\. /.test(line) ? 'ol' : 'p');

export function Markdown({ text }: { text: string }) {
  const out: ReactNode[] = [];
  for (const block of text.replace(/\r/g, '').split(/\n\s*\n/)) {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    for (let i = 0; i < lines.length;) {
      const k = kind(lines[i]!), key = out.length;
      if (k === 'head') {
        const small = lines[i]!.startsWith('### ');
        const content = inline(lines[i++]!.replace(/^#+ /, ''));
        out.push(small ? <h3 key={key} className="mt-8">{content}</h3> : <h2 key={key} className="mt-12 text-h3 first:mt-0">{content}</h2>);
        continue;
      }
      const group: string[] = [];
      while (i < lines.length && kind(lines[i]!) === k) group.push(lines[i++]!);
      if (k === 'p') { out.push(<p key={key} className="mt-4 first:mt-0">{inline(group.join(' '))}</p>); continue; }
      const items = group.map((l, n) => <li key={n} className="pl-1">{inline(l.replace(/^([-*]|\d+\.) /, ''))}</li>);
      out.push(k === 'ul' ? <ul key={key} className="mt-4 list-disc space-y-2 pl-5 marker:text-gold">{items}</ul> : <ol key={key} className="mt-4 list-decimal space-y-2 pl-6">{items}</ol>);
    }
  }
  return <div className="max-w-[68ch] text-[17px] leading-relaxed [overflow-wrap:anywhere]">{out}</div>;
}
