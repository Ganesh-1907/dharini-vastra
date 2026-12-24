import { Outlet } from 'react-router';
import { useSession } from '@/auth/session-context';
import { LinkButton } from '@/ui/button';
import { PageHeader } from '@/ui/page';

export function OwnerOnly() {
  if (useSession().isOwner) return <Outlet />;
  return (
    <>
      <PageHeader title="Owner only" note="This page is for the store owner. Ask the owner if something here needs changing." />
      <LinkButton to="/">Go to the dashboard</LinkButton>
    </>
  );
}
