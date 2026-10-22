import { getTranslations } from 'next-intl/server';

type PromiseCardProps = {
  title: string;
  body: string;
  icon: React.ReactNode;
};

function PromiseCard({ title, body, icon }: PromiseCardProps) {
  return (
    <li className="rounded-card border border-border bg-card p-6 shadow-card">
      <span className="inline-flex size-11 items-center justify-center rounded-control bg-sea-100 text-sea-700 dark:bg-sea-950 dark:text-sea-200">
        {icon}
      </span>
      <h2 className="mt-4 text-base font-semibold tracking-tight text-card-foreground">{title}</h2>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{body}</p>
    </li>
  );
}

export default async function HomePage() {
  const t = await getTranslations('Home');

  return (
    <div className="relative isolate overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[30rem] bg-[radial-gradient(60%_60%_at_50%_0%,var(--color-sea-100)_0%,transparent_70%)] dark:bg-[radial-gradient(60%_60%_at_50%_0%,var(--color-sea-950)_0%,transparent_70%)]"
      />

      <section className="mx-auto w-full max-w-6xl px-4 pt-14 pb-20 sm:px-6 sm:pt-20">
        <div className="mx-auto max-w-3xl text-center">
          <p className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-medium tracking-wide text-muted-foreground uppercase">
            <span aria-hidden="true" className="size-2 rounded-full bg-primary" />
            {t('eyebrow')}
          </p>
          <h1 className="mt-6 text-4xl font-semibold tracking-tight text-balance text-foreground sm:text-5xl lg:text-6xl">
            {t('title')}
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-lg leading-relaxed text-pretty text-muted-foreground">
            {t('subtitle')}
          </p>
        </div>

        <ul className="mx-auto mt-12 grid max-w-5xl gap-4 sm:grid-cols-3">
          <PromiseCard title={t('promise1Title')} body={t('promise1Body')} icon={<ShieldIcon />} />
          <PromiseCard
            title={t('promise2Title')}
            body={t('promise2Body')}
            icon={<InfinityIcon />}
          />
          <PromiseCard
            title={t('promise3Title')}
            body={t('promise3Body')}
            icon={<LanguageIcon />}
          />
        </ul>

        <p className="mx-auto mt-10 max-w-2xl text-center text-sm leading-relaxed text-muted-foreground">
          {t('foundationNote')}
        </p>
      </section>
    </div>
  );
}

function ShieldIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none">
      <path
        d="M12 3.2 19 6v5.1c0 4.3-2.8 7.4-7 9.2-4.2-1.8-7-4.9-7-9.2V6l7-2.8Z"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <path
        d="m9 12 2.1 2.1L15.2 10"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function InfinityIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none">
      <path
        d="M8.2 8.5c-2 0-3.7 1.6-3.7 3.5s1.7 3.5 3.7 3.5c3.4 0 4.2-7 7.6-7 2 0 3.7 1.6 3.7 3.5s-1.7 3.5-3.7 3.5c-3.4 0-4.2-7-7.6-7Z"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  );
}

function LanguageIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none">
      <path
        d="M4 5.5h8M8 3.5v2M10.5 5.5c-.6 3.6-2.7 6.3-5.8 7.8M5.8 9c1 2 2.6 3.4 4.7 4.2"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="m12.5 20 3.4-8 3.4 8M13.8 17.4h4.3"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
