import { Capacitor } from '@capacitor/core';

export const isNative = Capacitor.isNativePlatform();
export const platform = Capacitor.getPlatform() as 'web' | 'android' | 'ios';

/** Device keychain or keystore. On the web nothing is stored here: the browser uses an httpOnly cookie instead. */
export const secureStore = {
  async get(key: string): Promise<string | null> {
    if (!isNative) return null;
    const { SecureStorage } = await import('@aparajita/capacitor-secure-storage');
    return (await SecureStorage.get(key)) as string | null;
  },
  async set(key: string, value: string) {
    if (!isNative) return;
    const { SecureStorage } = await import('@aparajita/capacitor-secure-storage');
    await SecureStorage.set(key, value);
  },
  async remove(key: string) {
    if (!isNative) return;
    const { SecureStorage } = await import('@aparajita/capacitor-secure-storage');
    await SecureStorage.remove(key);
  },
};
/** A light tap the customer can feel. Does nothing on the web. */
export async function tap() {
  if (!isNative) return;
  const { Haptics, ImpactStyle } = await import('@capacitor/haptics');
  await Haptics.impact({ style: ImpactStyle.Light }).catch(() => undefined);
}
/** Opens the phone's share sheet, or copies the link. Returns what happened. */
export async function share(title: string, url: string): Promise<'shared' | 'copied' | 'cancelled'> {
  if (isNative) {
    const { Share } = await import('@capacitor/share');
    return Share.share({ title, url }).then(() => 'shared' as const, () => 'cancelled' as const);
  }
  if (navigator.share && matchMedia('(pointer: coarse)').matches) return navigator.share({ title, url }).then(() => 'shared' as const, () => 'cancelled' as const);
  await navigator.clipboard.writeText(url);
  return 'copied';
}
/** Courier and WhatsApp links leave the app in the phone's browser. */
export async function openExternal(url: string) {
  if (!isNative) return void window.open(url, '_blank', 'noopener');
  const { Browser } = await import('@capacitor/browser');
  await Browser.open({ url });
}
