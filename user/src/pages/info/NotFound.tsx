import { Empty, LinkButton, Meta } from '@/components/ui';

export default function NotFound() {
  return <><Meta title="Page not found" /><h1 className="sr-only">Page not found</h1><Empty title="This page is not here" text="The link may be old, or the piece may have been sold and taken down."><LinkButton to="/shop">Browse sarees</LinkButton><LinkButton to="/" look="outline">Go to the home page</LinkButton></Empty></>;
}
