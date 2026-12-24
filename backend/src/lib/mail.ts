import { rupees } from './format.js';

/** One look for every email: tables and inline styles, because mail apps ignore most other CSS. Colours match the store. */
export const LOGO_ID = 'logo@dharini-vastra';
export interface MailItem { name: string; detail: string; quantity?: number; totalPaise?: number }
export interface MailContent {
  /** Shown after the subject in the inbox list. */
  preview: string;
  heading: string;
  greeting?: string;
  text: string[];
  code?: string;
  facts?: [string, string][];
  items?: MailItem[];
  totals?: [string, string][];
  address?: { title: string; lines: string[] };
  button?: { label: string; url: string };
  note?: string;
}
export interface MailStore { name: string; tagline: string; email: string; phone: string; address: string; url: string }

export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const C = { page: '#fef7ec', card: '#fffcf6', deep: '#46070f', onDeep: '#fff5e6', primary: '#5c0d1c', gold: '#c4923f', softGold: '#ecc98a', soft: '#fae8e1', ink: '#2f1013', muted: '#6d5150', line: '#ecd5c3' };
const SERIF = "'Playfair Display',Georgia,'Times New Roman',serif";
const SANS = "Mulish,'Segoe UI',Helvetica,Arial,sans-serif";
const p = (s: string, style = '') => `<p style="margin:0 0 16px;font:400 16px/1.6 ${SANS};color:${C.ink};${style}">${s}</p>`;
const cell = (s: string, style = '') => `<td style="font:400 15px/1.5 ${SANS};color:${C.ink};${style}">${s}</td>`;
const table = (rows: string, style = '') => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;margin:0 0 24px;${style}">${rows}</table>`;

export function mailHtml(m: MailContent, store: MailStore): string {
  const body = [
    `<h1 style="margin:0 0 16px;font:500 28px/1.25 ${SERIF};color:${C.primary}">${esc(m.heading)}</h1>`,
    m.greeting && p(esc(m.greeting)),
    ...m.text.map((t) => p(esc(t))),
    m.code && `<div style="margin:8px 0 24px;padding:20px 12px;background:${C.soft};border:1px solid ${C.softGold};text-align:center;font:700 34px/1.2 ${SANS};letter-spacing:8px;color:${C.primary}">${esc(m.code)}</div>`,
    m.facts?.length && table(m.facts.map(([k, v]) => `<tr>${cell(esc(k), `padding:4px 16px 4px 0;color:${C.muted};white-space:nowrap;vertical-align:top`)}${cell(esc(v), 'padding:4px 0;width:100%;font-weight:700')}</tr>`).join('')),
    m.items?.length && table(m.items.map((i) => `<tr>${cell(`<strong>${esc(i.name)}</strong><br><span style="color:${C.muted};font-size:14px">${esc(i.detail)}${i.quantity ? `, quantity ${i.quantity}` : ''}</span>`, `padding:12px 12px 12px 0;border-bottom:1px solid ${C.line}`)}${cell(i.totalPaise === undefined ? '' : rupees(i.totalPaise), `padding:12px 0;border-bottom:1px solid ${C.line};text-align:right;vertical-align:top;white-space:nowrap`)}</tr>`).join(''), `border-top:1px solid ${C.line};${m.totals ? 'margin-bottom:8px' : ''}`),
    m.totals?.length && table(m.totals.map(([k, v], i) => {
      const last = i === m.totals!.length - 1 ? `font-weight:700;font-size:17px;color:${C.primary};` : '';
      return `<tr>${cell(esc(k), `padding:4px 12px 4px 0;${last}`)}${cell(esc(v), `padding:4px 0;text-align:right;white-space:nowrap;${last}`)}</tr>`;
    }).join('')),
    m.address && `<div style="margin:0 0 24px;padding:16px;background:${C.page};border:1px solid ${C.line};font:400 15px/1.6 ${SANS};color:${C.ink}"><strong>${esc(m.address.title)}</strong><br>${m.address.lines.map(esc).join('<br>')}</div>`,
    m.button && `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 24px"><tr><td bgcolor="${C.primary}" style="background:${C.primary}"><a href="${esc(m.button.url)}" style="display:inline-block;padding:14px 28px;font:700 16px/1.2 ${SANS};color:${C.onDeep};text-decoration:none">${esc(m.button.label)}</a></td></tr></table>`,
    m.note && p(esc(m.note), `font-size:14px;color:${C.muted};margin-bottom:0`),
  ].filter(Boolean).join('\n');
  const contact = [store.email, store.phone, store.address].filter(Boolean).map(esc).join('<br>');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light only"><title>${esc(m.heading)}</title></head>
<body style="margin:0;padding:0;background:${C.page}">
<div style="display:none;max-height:0;overflow:hidden">${esc(m.preview)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.page}" style="background:${C.page}"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;border:1px solid ${C.line}">
<tr><td align="center" bgcolor="${C.deep}" style="background:${C.deep};border-bottom:3px solid ${C.gold};padding:24px 24px 20px"><a href="${esc(store.url)}" style="text-decoration:none"><img src="cid:${LOGO_ID}" width="72" height="72" alt="" style="display:block;margin:0 auto 10px;border:0"><span style="display:block;font:500 24px/1.2 ${SERIF};color:${C.onDeep}">${esc(store.name)}</span><span style="display:block;margin-top:4px;font:400 14px/1.4 ${SANS};color:${C.softGold}">${esc(store.tagline)}</span></a></td></tr>
<tr><td bgcolor="${C.card}" style="background:${C.card};padding:32px 24px">${body}</td></tr>
<tr><td align="center" bgcolor="${C.soft}" style="background:${C.soft};padding:20px 24px;font:400 14px/1.6 ${SANS};color:${C.muted}"><a href="${esc(store.url)}" style="color:${C.primary};font-weight:700">Visit the store</a>${contact && `<br>${contact}`}</td></tr>
</table></td></tr></table></body></html>`;
}

/** The same message for mail apps that show plain text only. */
export function mailText(m: MailContent, store: MailStore): string {
  return [
    m.greeting, ...m.text, m.code && `Your code: ${m.code}`,
    m.facts?.map(([k, v]) => `${k}: ${v}`).join('\n'),
    m.items?.map((i) => `${i.name}, ${i.detail}${i.quantity ? ` x ${i.quantity}` : ''}${i.totalPaise === undefined ? '' : `: ${rupees(i.totalPaise)}`}`).join('\n'),
    m.totals?.map(([k, v]) => `${k}: ${v}`).join('\n'),
    m.address && [m.address.title, ...m.address.lines].join('\n'),
    m.button && `${m.button.label}: ${m.button.url}`, m.note,
    [store.name, store.email, store.phone].filter(Boolean).join('\n'),
  ].filter(Boolean).join('\n\n');
}
