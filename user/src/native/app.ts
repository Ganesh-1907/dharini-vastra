import { onlineManager, focusManager } from '@tanstack/react-query';
import { call, client } from '@/api/client';
import { useSession } from '@/stores/session';
import { isNative, platform } from './index';

type Router = typeof import('@/App').router;
/** Only paths of this shop are opened, whatever a link or message contains. */
const pathOf = (url: string) => { try { const u = new URL(url.replace(/^dharinivastra:\/\//, 'https://app.invalid/'), 'https://app.invalid'); return u.pathname + u.search; } catch { return '/'; } };

/** Everything the phone app needs beyond the website. Does nothing in a browser. */
export async function startNative(router: Router) {
  if (!isNative) return;
  document.documentElement.classList.add('native');
  const [{ App }, { Keyboard }, { Network }, { SplashScreen }, { StatusBar, Style }] = await Promise.all([
    import('@capacitor/app'), import('@capacitor/keyboard'), import('@capacitor/network'), import('@capacitor/splash-screen'), import('@capacitor/status-bar'),
  ]);
  const bar = (dark: boolean) => void StatusBar.setStyle({ style: dark ? Style.Dark : Style.Light }).catch(() => undefined);
  bar(document.documentElement.dataset.theme === 'dark');
  window.addEventListener('dv-theme', (e) => bar((e as CustomEvent<{ dark: boolean }>).detail.dark));

  await App.addListener('backButton', ({ canGoBack }) => {
    const open = [...document.querySelectorAll<HTMLDialogElement>('dialog[open]')].at(-1);
    if (open) { if (open.dispatchEvent(new Event('cancel', { cancelable: true }))) open.close(); return; }
    if (location.pathname === '/' || !canGoBack) void App.minimizeApp();
    else void router.navigate(-1);
  });
  await App.addListener('appUrlOpen', ({ url }) => void router.navigate(pathOf(url)));
  await App.addListener('appStateChange', ({ isActive }) => focusManager.setFocused(isActive));

  onlineManager.setOnline((await Network.getStatus()).connected);
  await Network.addListener('networkStatusChange', (s) => onlineManager.setOnline(s.connected));

  // Hide the tab bar while typing and keep the field in view.
  await Keyboard.addListener('keyboardWillShow', () => document.documentElement.classList.add('typing'));
  await Keyboard.addListener('keyboardDidShow', () => document.activeElement?.scrollIntoView({ block: 'center' }));
  await Keyboard.addListener('keyboardWillHide', () => document.documentElement.classList.remove('typing'));
  await SplashScreen.hide();
  if (import.meta.env.VITE_PUSH_ENABLED === 'true') await startPush(router);
}

/** Asks for permission only once the customer is logged in, when order updates are useful. */
async function startPush(router: Router) {
  const { PushNotifications } = await import('@capacitor/push-notifications');
  await PushNotifications.addListener('registration', ({ value }) => {
    localStorage.setItem('dv-push-token', value);
    void call(client.POST('/me/push-token', { body: { token: value, platform: platform === 'ios' ? 'ios' : 'android' } })).catch(() => undefined);
  });
  await PushNotifications.addListener('pushNotificationActionPerformed', ({ notification }) => void router.navigate(pathOf(String((notification.data as { path?: string } | undefined)?.path ?? '/'))));
  let asked = false;
  const register = async () => {
    if (asked || !useSession.getState().user) return;
    asked = true;
    if ((await PushNotifications.requestPermissions()).receive === 'granted') await PushNotifications.register();
  };
  await register();
  useSession.subscribe((s, old) => { if (!s.user) asked = false; else if (!old.user) void register(); });
}
