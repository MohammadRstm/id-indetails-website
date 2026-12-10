import type { AnchorHTMLAttributes, MouseEvent, ReactNode } from 'react';
import { pathFor, type Page } from '../hooks/useSiteRoute';

interface PageLinkProps extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href' | 'onClick'> {
  page: Page;
  onNavigate: (page: Page) => void;
  children: ReactNode;
}

/** A plain left click, which moves in place; with a modifier key or another button the browser opens the link itself. */
const isPlainClick = (event: MouseEvent<HTMLAnchorElement>) =>
  event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;

/**
 * A real link to one of the site's pages (so it can open in a new tab), that
 * moves there in place on a plain click instead of reloading.
 */
export function PageLink({ page, onNavigate, children, ...rest }: PageLinkProps) {
  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (!isPlainClick(event)) return;
    event.preventDefault();
    onNavigate(page);
  };

  return (
    <a href={pathFor({ page })} onClick={handleClick} {...rest}>
      {children}
    </a>
  );
}

interface JobLinkProps extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href' | 'onClick'> {
  slug: string;
  onOpen: (slug: string) => void;
  children: ReactNode;
}

/** A link to a job's page, which moves there in place like a PageLink. */
export function JobLink({ slug, onOpen, children, ...rest }: JobLinkProps) {
  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (!isPlainClick(event)) return;
    event.preventDefault();
    onOpen(slug);
  };

  return (
    <a href={pathFor({ page: 'job', slug })} onClick={handleClick} {...rest}>
      {children}
    </a>
  );
}
