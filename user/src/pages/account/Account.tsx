import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { call, client } from '@/api/client';
import { Button, Icon, Meta } from '@/components/ui';
import { useSession } from '@/stores/session';
import { useUi, type Theme } from '@/stores/ui';

const LINKS = [
  ['/account/orders', 'My orders', 'Track, return or order again'], ['/wishlist', 'Wishlist', 'Sarees you saved'], ['/account/addresses', 'Addresses', 'Where we deliver'],
  ['/account/notifications', 'Notifications', 'Updates about your orders'], ['/account/profile', 'Profile and password', 'Name, email, mobile number and account'], ['/contact', 'Help', 'Talk to the store'],
] as const;
const THEMES: [Theme, string][] = [['light', 'Light'], ['dark', 'Dark'], ['system', 'Same as device']];
export default function Account() {
  const { user, signOut } = useSession();
  const { theme, setTheme } = useUi();
  const navigate = useNavigate();
  const [leaving, setLeaving] = useState(false);
  const { data: unread = 0 } = useQuery({ queryKey: ['notifications', 'unread'], queryFn: () => call(client.GET('/me/notifications', { params: { query: { page: 1, pageSize: 1 } } })), select: (d) => d.unread });
  return (
    <div className="container-page max-w-3xl py-12">
      <Meta title="My account" />
      <h1>Hello, {user?.name.split(' ')[0]}</h1>
      <nav aria-label="My account" className="mt-8 border-t border-line">
        {LINKS.map(([to, label, text]) => <Link key={to} to={to} className="flex min-h-[76px] items-center justify-between gap-4 border-b border-line py-3 hover:bg-sunken"><span><strong className="text-lg">{label}</strong>{to.endsWith('notifications') && unread > 0 && <span className="ml-3 bg-primary px-2 py-0.5 text-sm font-semibold text-on-primary">{unread} new</span>}<span className="block text-muted">{text}</span></span><Icon name="right" /></Link>)}
      </nav>
      <fieldset className="mt-10"><legend className="font-semibold">Appearance</legend>
        <div className="mt-2 grid grid-cols-3 border border-line">{THEMES.map(([id, label]) => <label key={id} className="flex min-h-12 cursor-pointer items-center justify-center px-2 text-center has-checked:bg-primary has-checked:text-on-primary has-focus-visible:outline-2"><input type="radio" name="theme" className="sr-only" checked={theme === id} onChange={() => setTheme(id)} />{label}</label>)}</div>
      </fieldset>
      <Button look="outline" className="mt-10" busy={leaving} onClick={() => { setLeaving(true); void (async () => { await navigate('/', { flushSync: true }); await signOut(); })(); }}>Log out</Button>
    </div>
  );
}
