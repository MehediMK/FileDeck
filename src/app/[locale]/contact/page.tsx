import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { ContactForm } from '@/components/contact-form';
import { PageHeader } from '@/components/page-header';
import { site } from '@/config/site';
import { contentMetadata } from '@/lib/seo';
import type { LocalePageProps } from '@/types/page';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: LocalePageProps): Promise<Metadata> {
  const { locale } = await params;
  return contentMetadata(locale, '/contact', 'contact');
}

export default async function ContactPage() {
  const t = await getTranslations('Contact');
  const apiReady = Boolean(
    process.env.RESEND_API_KEY &&
    process.env.CONTACT_FROM_EMAIL &&
    (process.env.CONTACT_TO_EMAIL || site.contactEmail),
  );
  const hasContact = apiReady || site.contactEmail.length > 0;

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-14 sm:px-6 sm:py-16">
      <PageHeader eyebrow={t('eyebrow')} title={t('title')} intro={t('intro')} />

      <div className="mt-10 grid gap-6 lg:grid-cols-[1.5fr_0.9fr]">
        <section className="rounded-card border border-border bg-card p-6 shadow-card sm:p-8">
          <h2 className="text-lg font-semibold text-foreground">{t('form.title')}</h2>

          {hasContact ? (
            <div className="mt-6">
              <ContactForm email={site.contactEmail} mode={apiReady ? 'api' : 'mailto'} />
            </div>
          ) : (
            <div className="mt-4 rounded-control border border-dashed border-border bg-surface p-5">
              <h3 className="text-sm font-semibold text-foreground">
                {t('form.unavailableTitle')}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                {t('form.unavailableBody')}
              </p>
            </div>
          )}
        </section>

        <aside className="space-y-4">
          <div className="rounded-card border border-border bg-surface p-5">
            <h2 className="text-sm font-semibold text-foreground">{t('asideTitle')}</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{t('privacyNote')}</p>
          </div>
          <div className="rounded-card border border-border bg-surface p-5">
            <p className="text-sm leading-relaxed text-muted-foreground">{t('responseNote')}</p>
          </div>
        </aside>
      </div>
    </div>
  );
}
