import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { site } from '@/config/site';

export async function SiteFooter() {
  const t = await getTranslations('Footer');
  const chrome = await getTranslations('Chrome');
  const year = new Date().getFullYear();

  return (
    <footer className="border-t border-border bg-surface">
      <div className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6">
        <div className="grid gap-10 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div>
            <p className="text-base font-semibold text-foreground">{site.name}</p>
            <p className="mt-1 text-sm text-muted-foreground">{t('tagline')}</p>
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-muted-foreground">
              {chrome('privacyLine')}
            </p>
            <p className="mt-3 max-w-xs text-xs leading-relaxed text-muted-foreground">
              {t('status')}
            </p>
          </div>

          <FooterColumn title={t('explore')}>
            <FooterLink href="/features">{t('features')}</FooterLink>
            <FooterLink href="/faq">{t('faq')}</FooterLink>
            <FooterLink href="/security">{t('security')}</FooterLink>
            <FooterLink href="/about">{t('about')}</FooterLink>
          </FooterColumn>

          <FooterColumn title={t('legal')}>
            <FooterLink href="/privacy">{t('privacy')}</FooterLink>
            <FooterLink href="/terms">{t('terms')}</FooterLink>
            <FooterLink href="/cookies">{t('cookies')}</FooterLink>
          </FooterColumn>

          <FooterColumn title={t('support')}>
            <FooterLink href="/contact">{t('contact')}</FooterLink>
            <FooterLink href="/donation">{t('donation')}</FooterLink>
          </FooterColumn>
        </div>

        <div className="mt-10 flex flex-col gap-2 border-t border-border pt-6 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {year} {site.name}. {t('builtWith')}
          </p>
          <p>{t('status')}</p>
        </div>
      </div>
    </footer>
  );
}

function FooterColumn({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs font-semibold tracking-wide text-foreground uppercase">{title}</p>
      <ul className="mt-3 space-y-1">{children}</ul>
    </div>
  );
}

function FooterLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <li>
      <Link
        href={href}
        className="inline-flex min-h-11 items-center text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        {children}
      </Link>
    </li>
  );
}
