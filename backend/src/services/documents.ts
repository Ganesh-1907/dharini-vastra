import path from 'node:path';
import { fileURLToPath } from 'node:url';
import PDFDocument from 'pdfkit';
import { db } from '../db.js';
import { conflict, notFound } from '../lib/errors.js';
import { formatDate, rupees } from '../lib/format.js';
import { includedTax } from '../lib/pricing.js';
import { getSetting } from './settings.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const REGULAR = path.join(root, 'assets/Mulish_400Regular.ttf');
const BOLD = path.join(root, 'assets/Mulish_700Bold.ttf');
const LOGO = path.join(root, 'assets/logo.png');
const MAROON = '#72070F';
const INK = '#2B0E10';
const MUTED = '#6F5453';
const GOLD = '#C68A17';

type Doc = InstanceType<typeof PDFDocument>;
function render(draw: (d: Doc) => void): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const d = new PDFDocument({ size: 'A4', margin: 42, info: { Title: 'Dharini Vastra' } });
    const chunks: Buffer[] = [];
    d.on('data', (c: Buffer) => chunks.push(c)).on('end', () => resolve(Buffer.concat(chunks))).on('error', reject);
    d.registerFont('r', REGULAR).registerFont('b', BOLD).font('r').fontSize(9).fillColor(INK);
    draw(d);
    d.end();
  });
}
const load = async (orderId: string) => {
  const o = await db.order.findFirst({ where: { id: orderId, checkoutState: 'COMPLETE' }, include: { items: { orderBy: { sku: 'asc' } }, payments: true } });
  if (!o) throw notFound('This order');
  return { ...o, to: o.address as { name: string; phone: string; line1: string; line2: string; landmark: string; city: string; state: string; pincode: string } };
};
const addressLines = (a: Awaited<ReturnType<typeof load>>['to']) =>
  [a.name, a.line1, a.line2, a.landmark && `Near ${a.landmark}`, `${a.city}, ${a.state} ${a.pincode}`, `Phone ${a.phone}`].filter(Boolean).join('\n');

function header(d: Doc, title: string, right: string[]) {
  d.image(LOGO, 42, 36, { width: 62 });
  d.font('b').fontSize(17).fillColor(MAROON).text('Dharini Vastra', 116, 48);
  d.font('r').fontSize(9).fillColor(MUTED).text('Wear the Elegance', 116, 70);
  d.font('b').fontSize(13).fillColor(INK).text(title, 330, 48, { width: 223, align: 'right' });
  d.font('r').fontSize(9).fillColor(MUTED).text(right.join('\n'), 330, 67, { width: 223, align: 'right' });
  d.moveTo(42, 112).lineTo(553, 112).lineWidth(1.2).strokeColor(GOLD).stroke();
  d.moveTo(42, 115).lineTo(553, 115).lineWidth(0.4).stroke();
}
interface Column { label: string; x: number; w: number; align?: 'left' | 'right' }
function table(d: Doc, y: number, cols: Column[], rows: string[][]) {
  const line = (cells: string[], top: number, font: string, colour: string) => {
    d.font(font).fontSize(8.5).fillColor(colour);
    const h = Math.max(...cells.map((c, i) => d.heightOfString(c, { width: cols[i]!.w })));
    cells.forEach((c, i) => d.text(c, cols[i]!.x, top, { width: cols[i]!.w, align: cols[i]!.align ?? 'left' }));
    return top + h;
  };
  const head = (top: number) => {
    const end = line(cols.map((c) => c.label), top, 'b', MAROON) + 4;
    d.moveTo(42, end).lineTo(553, end).lineWidth(0.5).strokeColor(GOLD).stroke();
    return end + 6;
  };
  let at = head(y);
  for (const r of rows) {
    if (at > 720) { d.addPage(); at = head(48); }
    at = line(r, at, 'r', INK) + 8;
  }
  return at;
}

export async function invoicePdf(orderId: string) {
  const o = await load(orderId);
  if (!o.invoiceNumber) throw conflict('The invoice is ready once the store confirms the order.', 'no_invoice');
  const store = await getSetting('store');
  const tax = o.taxInfo as { legalName: string; gstin: string; sellerState: string; chargeRateBps: number };
  const sameState = tax.sellerState === o.to.state;
  const data = await render((d) => {
    header(d, tax.gstin ? 'Tax invoice' : 'Invoice', [o.invoiceNumber!, `Date ${formatDate(o.invoicedAt!)}`, `Order ${o.number}`]);
    d.font('b').fontSize(9).fillColor(MAROON).text('Sold by', 42, 130).text('Deliver to', 310, 130);
    const seller = [tax.legalName || store.name, store.address, tax.gstin && `GSTIN ${tax.gstin}`, store.phone && `Phone ${store.phone}`, store.email].filter(Boolean).join('\n');
    d.font('r').fillColor(INK).text(seller, 42, 144, { width: 240 });
    const left = d.y;
    d.text(addressLines(o.to), 310, 144, { width: 243 }).text(`Place of supply: ${o.to.state}`);
    let y = table(d, Math.max(left, d.y) + 18, [
      { label: 'Item', x: 42, w: 190 }, { label: 'HSN', x: 236, w: 34 }, { label: 'Qty', x: 272, w: 24, align: 'right' }, { label: 'Price', x: 300, w: 66, align: 'right' },
      { label: 'Discount', x: 370, w: 56, align: 'right' }, { label: 'Tax incl.', x: 430, w: 56, align: 'right' }, { label: 'Amount', x: 488, w: 65, align: 'right' },
    ], o.items.map((i) => [
      `${i.name}\n${i.colour}, ${i.size} (${i.sku})`, i.hsn, String(i.quantity), rupees(i.unitPricePaise), i.discountPaise ? `-${rupees(i.discountPaise)}` : '-', `${rupees(i.taxPaise)}\n${i.taxRateBps / 100}%`, rupees(i.totalPaise),
    ]));
    if (y > 600) { d.addPage(); y = 48; }
    const charges = o.shippingPaise + o.codFeePaise;
    const rows: [string, string][] = [
      ['Items', rupees(o.subtotalPaise)], ...(o.discountPaise ? [[`Coupon ${o.couponCode ?? ''}`, `-${rupees(o.discountPaise)}`] as [string, string]] : []),
      ['Delivery', o.shippingPaise ? rupees(o.shippingPaise) : 'Free'], ...(o.codFeePaise ? [['Cash on delivery fee', rupees(o.codFeePaise)] as [string, string]] : []),
    ];
    for (const [k, v] of rows) { d.font('r').fillColor(MUTED).text(k, 340, y, { width: 120 }); d.fillColor(INK).text(v, 460, y, { width: 93, align: 'right' }); y += 15; }
    d.moveTo(340, y).lineTo(553, y).lineWidth(0.5).strokeColor(GOLD).stroke();
    d.font('b').fontSize(11).fillColor(MAROON).text('Total', 340, y + 7, { width: 100 }).text(rupees(o.totalPaise), 440, y + 7, { width: 113, align: 'right' });
    y += 34;
    // Tax grouped by rate, split the way GST asks: half and half in the seller's state, otherwise as one.
    const groups = new Map<number, { gross: number; tax: number }>();
    const add = (rate: number, gross: number, t: number) => { const g = groups.get(rate) ?? { gross: 0, tax: 0 }; groups.set(rate, { gross: g.gross + gross, tax: g.tax + t }); };
    o.items.forEach((i) => add(i.taxRateBps, i.totalPaise, i.taxPaise));
    if (charges) add(tax.chargeRateBps, charges, includedTax(charges, tax.chargeRateBps));
    y = table(d, y, [
      { label: 'Tax summary', x: 42, w: 110 }, { label: 'Value before tax', x: 160, w: 100, align: 'right' }, { label: 'CGST', x: 270, w: 85, align: 'right' }, { label: 'SGST', x: 365, w: 85, align: 'right' }, { label: 'IGST', x: 460, w: 93, align: 'right' },
    ], [...groups].map(([rate, g]) => {
      const half = Math.floor(g.tax / 2);
      return [`GST at ${rate / 100}%`, rupees(g.gross - g.tax), sameState ? rupees(half) : '-', sameState ? rupees(g.tax - half) : '-', sameState ? '-' : rupees(g.tax)];
    }));
    const pay = o.paymentMethod === 'COD' ? 'Cash on delivery' : `Paid online${o.payments.find((p) => p.providerPaymentId)?.providerPaymentId ? `, ${o.payments.find((p) => p.providerPaymentId)!.providerPaymentId}` : ''}`;
    d.font('r').fontSize(8.5).fillColor(MUTED).text(`Payment: ${pay}\nAll prices include tax. This is a computer-generated invoice and needs no signature.`, 42, y + 12, { width: 511 });
  });
  return { filename: `${o.invoiceNumber}.pdf`, data };
}

export async function packingSlipPdf(orderId: string) {
  const o = await load(orderId);
  const data = await render((d) => {
    header(d, 'Packing slip', [o.number!, `Placed ${formatDate(o.placedAt!)}`]);
    d.font('b').fontSize(9).fillColor(MAROON).text('Deliver to', 42, 130);
    d.font('r').fontSize(12).fillColor(INK).text(addressLines(o.to), 42, 146, { width: 320, lineGap: 2 });
    const due = o.payments.find((p) => p.status === 'COD_DUE');
    if (due) d.font('b').fontSize(13).fillColor(MAROON).text(`Collect ${rupees(due.amountPaise)} cash`, 370, 146, { width: 183, align: 'right' });
    const y = table(d, Math.max(d.y, 236) + 14, [
      { label: 'Packed', x: 42, w: 44 }, { label: 'Item', x: 92, w: 220 }, { label: 'SKU', x: 318, w: 130 }, { label: 'Qty', x: 500, w: 53, align: 'right' },
    ], o.items.map((i) => ['[   ]', `${i.name}\n${i.colour}, ${i.size}${i.stitching === 'NOT_APPLICABLE' ? '' : `, ${i.stitching.toLowerCase()}`}`, i.sku, String(i.quantity)]));
    d.font('r').fontSize(9).fillColor(MUTED).text(`${o.items.reduce((a, i) => a + i.quantity, 0)} pieces in this parcel`, 42, y + 8);
  });
  return { filename: `packing-${o.number}.pdf`, data };
}
