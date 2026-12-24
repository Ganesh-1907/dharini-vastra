import { fetchFile } from '@/api/client';
import { isNative } from '@/native';

/** Saves the invoice in a browser, or offers it to the phone's share sheet inside the app. */
export async function saveInvoice(orderId: string, number: string) {
  const blob = await fetchFile(`/orders/${orderId}/invoice`);
  const name = `Invoice-${number}.pdf`;
  if (isNative) {
    const [{ Directory, Filesystem }, { Share }] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/share')]);
    const { uri } = await Filesystem.writeFile({ path: name, data: await base64(blob), directory: Directory.Cache });
    // Closing the share sheet is not an error.
    await Share.share({ title: name, files: [uri] }).catch(() => undefined);
    return;
  }
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
const base64 = (blob: Blob) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
  reader.onerror = () => reject(new Error('The invoice could not be saved.'));
  reader.readAsDataURL(blob);
});
