'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import { buildMailtoUrl } from '@/lib/mailto';
import { buttonClass } from './button-link';

const inputClass =
  'mt-1.5 w-full rounded-control border border-border bg-background px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none';

export function ContactForm({ email }: { email: string }) {
  const t = useTranslations('Contact.form');
  const [error, setError] = useState<string | null>(null);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const name = String(data.get('name') ?? '').trim();
    const from = String(data.get('email') ?? '').trim();
    const subject = String(data.get('subject') ?? '').trim();
    const message = String(data.get('message') ?? '').trim();

    if (!name || !from || !message) {
      setError(t('required'));
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(from)) {
      setError(t('invalidEmail'));
      return;
    }

    setError(null);
    const body = `${message}\n\n— ${name} (${from})`;
    const mailSubject = subject || `FileDeck message from ${name}`;
    window.location.href = buildMailtoUrl({ to: email, subject: mailSubject, body });
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="contact-name" className="text-sm font-medium text-foreground">
            {t('name')}
          </label>
          <input
            id="contact-name"
            name="name"
            type="text"
            autoComplete="name"
            placeholder={t('namePlaceholder')}
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="contact-email" className="text-sm font-medium text-foreground">
            {t('email')}
          </label>
          <input
            id="contact-email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder={t('emailPlaceholder')}
            className={inputClass}
          />
        </div>
      </div>

      <div>
        <label htmlFor="contact-subject" className="text-sm font-medium text-foreground">
          {t('subject')}
        </label>
        <input
          id="contact-subject"
          name="subject"
          type="text"
          placeholder={t('subjectPlaceholder')}
          className={inputClass}
        />
      </div>

      <div>
        <label htmlFor="contact-message" className="text-sm font-medium text-foreground">
          {t('message')}
        </label>
        <textarea
          id="contact-message"
          name="message"
          rows={6}
          placeholder={t('messagePlaceholder')}
          className={inputClass}
        />
      </div>

      {error ? (
        <p role="alert" className="text-sm font-medium text-danger">
          {error}
        </p>
      ) : null}

      <div className="space-y-3">
        <p className="text-sm leading-relaxed text-muted-foreground">{t('hint')}</p>
        <div className="flex justify-end">
          <button type="submit" className={buttonClass('primary', 'w-full sm:w-auto')}>
            {t('submit')}
          </button>
        </div>
      </div>
    </form>
  );
}
