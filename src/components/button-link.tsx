import type { ReactNode } from 'react';
import { Link } from '@/i18n/navigation';

export type ButtonVariant = 'primary' | 'secondary';

const base =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-control px-5 py-2.5 text-center text-sm font-semibold whitespace-nowrap transition-colors';

const variants: Record<ButtonVariant, string> = {
  primary: 'bg-primary text-primary-foreground hover:bg-primary-hover',
  secondary: 'border border-border bg-card text-foreground hover:bg-surface-strong',
};

/** Static class strings so Tailwind can see every variant. */
export function buttonClass(variant: ButtonVariant = 'primary', extra = ''): string {
  return [base, variants[variant], extra].filter(Boolean).join(' ');
}

type ButtonLinkProps = {
  href: string;
  children: ReactNode;
  variant?: ButtonVariant;
  className?: string;
};

export function ButtonLink({ href, children, variant = 'primary', className }: ButtonLinkProps) {
  return (
    <Link href={href} className={buttonClass(variant, className)}>
      {children}
    </Link>
  );
}

type ExternalButtonLinkProps = ButtonLinkProps & {
  href: string;
};

export function ExternalButtonLink({
  href,
  children,
  variant = 'primary',
  className,
}: ExternalButtonLinkProps) {
  return (
    <a
      href={href}
      className={buttonClass(variant, className)}
      target="_blank"
      rel="noreferrer noopener"
    >
      {children}
    </a>
  );
}
