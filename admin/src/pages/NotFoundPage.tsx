import { LinkButton } from '@/ui/button';
import { PageHeader } from '@/ui/page';

export default function NotFoundPage() {
  return (
    <>
      <PageHeader title="Page not found" note="There is nothing at this address. It may have been mistyped or removed." />
      <LinkButton to="/" look="primary">Go to the dashboard</LinkButton>
    </>
  );
}
