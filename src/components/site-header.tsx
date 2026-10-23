import { getLocale, getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { navItems } from '@/config/nav';
import { site } from '@/config/site';
import { toAppLocale } from '@/i18n/locale';
import { buildSearchIndex } from '@/tools/search';
import { LanguageSwitcher } from './language-switcher';
import { Logo } from './logo';
import { MobileNav } from './mobile-nav';
import { SearchDialog } from './search-dialog';
import { InstallPrompt } from './pwa/install-prompt';
import { ThemeToggle } from './theme-toggle';

export async function SiteHeader() {
  const t = await getTranslations('Chrome');
  const locale = toAppLocale(await getLocale());
  const searchTools = buildSearchIndex(locale);

  return (
    <header className="sticky top-0 z-40 border-b border-border/80 bg-background/90 backdrop-blur">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link
          href="/"
          aria-label={t('homeLabel')}
          className="inline-flex min-h-11 items-center gap-2 rounded-control text-foreground"
        >
          <Logo className="size-8 text-primary" />
          <span className="text-lg font-semibold tracking-tight">{site.name}</span>
        </Link>

        <nav aria-label={t('navLabel')} className="hidden items-center gap-1 md:flex">
          {navItems.map((item) => (
            <Link
              key={item.key}
              href={item.href}
              className="inline-flex min-h-11 items-center rounded-control px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-surface-strong hover:text-foreground"
            >
              {t(`nav.${item.key}`)}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <SearchDialog tools={searchTools} />
          <InstallPrompt />
          <LanguageSwitcher />
          <ThemeToggle />
          <MobileNav />
        </div>
      </div>
    </header>
  );
}
