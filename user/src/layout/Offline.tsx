import { onlineManager } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';
import { Empty, Button } from '@/components/ui';

export const useOnline = () => useSyncExternalStore((cb) => onlineManager.subscribe(cb), () => onlineManager.isOnline(), () => true);
export function OfflineBar() {
  return useOnline() ? null : <p role="status" className="fixed inset-x-0 top-[calc(var(--safe-t)+4rem)] z-30 bg-primary py-2 text-center text-sm font-semibold text-on-primary lg:top-20">You are offline. Showing what was already loaded.</p>;
}
export const OfflinePage = () => <Empty title="You are offline" text="Connect to the internet to keep browsing. Your cart is safe on this device."><Button onClick={() => location.reload()}>Try again</Button></Empty>;
