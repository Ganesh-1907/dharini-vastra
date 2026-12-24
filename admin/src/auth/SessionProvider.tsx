import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, call } from '@/api/client';
import { messageOf } from '@/api/errors';
import { queryClient } from '@/api/query';
import { refreshSession, setToken, whenSessionEnds } from '@/api/session';
import type { Admin } from '@/api/types';
import { ErrorState } from '@/ui/states';
import { useToast } from '@/ui/toast';
import { LoginPage } from './LoginPage';
import { SessionContext } from './session-context';

type State = { at: 'loading' } | { at: 'out'; expired: boolean } | { at: 'failed'; message: string } | { at: 'in'; admin: Admin };

async function restore(): Promise<State> {
  try {
    if (!(await refreshSession())) return { at: 'out', expired: false };
    return { at: 'in', admin: await call(api.GET('/admin/me')) };
  } catch (e) {
    return { at: 'failed', message: messageOf(e) };
  }
}

/** Shows the login page in place, so after logging in people land on the page they asked for. */
export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>({ at: 'loading' });
  const toast = useToast();

  useEffect(() => {
    let live = true;
    whenSessionEnds(() => {
      queryClient.clear();
      setState((s) => (s.at === 'in' ? { at: 'out', expired: true } : s));
    });
    void restore().then((s) => { if (live) setState(s); });
    return () => { live = false; };
  }, []);

  const logOut = useCallback(async () => {
    try {
      await call(api.POST('/admin/auth/logout'));
    } catch (e) {
      toast.bad(`You are still logged in. ${messageOf(e)}`);
      return;
    }
    setToken(null);
    queryClient.clear();
    setState({ at: 'out', expired: false });
  }, [toast]);

  const admin = state.at === 'in' ? state.admin : null;
  const value = useMemo(() => admin && { admin, isOwner: admin.role === 'OWNER', logOut }, [admin, logOut]);

  if (state.at === 'loading') {
    return (
      <div className="grid min-h-dvh place-items-center" role="status">
        <img src="/logo.webp" alt="" width={72} height={72} className="motion-safe:animate-pulse" />
        <span className="sr-only">Opening the admin panel</span>
      </div>
    );
  }
  if (state.at === 'failed') {
    const retry = () => { setState({ at: 'loading' }); void restore().then(setState); };
    return <main className="mx-auto max-w-md p-6 pt-[20dvh]"><ErrorState message={state.message} onRetry={retry} /></main>;
  }
  if (!value) {
    return (
      <LoginPage
        expired={state.at === 'out' && state.expired}
        onLogin={(accessToken, next) => { queryClient.clear(); setToken(accessToken); setState({ at: 'in', admin: next }); }}
      />
    );
  }
  return <SessionContext value={value}>{children}</SessionContext>;
}
