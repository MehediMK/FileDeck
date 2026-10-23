'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import { buildMailtoUrl } from '@/lib/mailto';
import { CONTACT_LIMITS } from '@/lib/contact';
import { buttonClass } from './button-link';

const inputClass =
  'mt-1.5 w-full rounded-control border border-border bg-background px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none';

export type ContactMode = 'api' | 'mailto';

type Stage = 'idle' | 'sending' | 'sent';

export function ContactForm({ email, mode }: { email: string; mode: ContactMode }) {
  const t = useTranslations('Contact.form');
  const [error, setError] = useState<string | null>(null);
  const [stage, setStage] = useState<Stage>('idle');

  function readForm(form: HTMLFormElement) {
    const data = new FormData(form);
    return {
      name: String(data.get('name') ?? '').trim(),
      email: String(data.get('email') ?? '').trim(),
      subject: String(data.get('subject') ?? '').trim(),
      message: String(data.get('message') ?? '').trim(),
      website: String(data.get('website') ?? ''),
    };
  }

  function validate(value: ReturnType<typeof readForm>): boolean {
    if (!value.name || !value.email || !value.message) {
      setError(t('required'));
      return false;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.email)) {
      setError(t('invalidEmail'));
      return false;
    }

    setError(null);
    return true;
  }

  function messageFor(code: string | undefined): string {
    if (code === 'rateLimited') return t('rateLimited');
    if (code === 'unavailable') return t('unavailable');
    if (code === 'tooLong') return t('tooLong');
    if (code === 'invalidEmail') return t('invalidEmail');
    if (code === 'required') return t('required');
    return t('networkError');
  }

  async function sendToApi(value: ReturnType<typeof readForm>): Promise<void> {
    setStage('sending');
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 15_000);

    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(value),
        signal: controller.signal,
      });

      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: string } | null;
        setError(messageFor(payload?.error));
        setStage('idle');
        return;
      }

      setError(null);
      setStage('sent');
    } catch {
      setError(t('networkError'));
      setStage('idle');
    } finally {
      window.clearTimeout(timeout);
    }
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = readForm(event.currentTarget);
    if (!validate(value)) return;

    if (mode === 'api') {
      void sendToApi(value);
      return;
    }

    const body = `${value.message}\n\n— ${value.name} (${value.email})`;
    const mailSubject = value.subject || `FilePolish message from ${value.name}`;
    window.location.href = buildMailtoUrl({ to: email, subject: mailSubject, body });
  }

  if (stage === 'sent') {
    return (
      <div
        role="status"
        className="rounded-control border border-border bg-surface p-5"
        data-testid="contact-sent"
      >
        <h3 className="text-base font-semibold text-foreground">{t('sentTitle')}</h3>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{t('sentBody')}</p>
        <button
          type="button"
          onClick={() => setStage('idle')}
          className={buttonClass('secondary', 'mt-4 min-h-10 px-3 py-1.5 text-sm')}
        >
          {t('sendAnother')}
        </button>
      </div>
    );
  }

  const sending = stage === 'sending';

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <div aria-hidden="true" className="absolute left-[-10000px] h-px w-px overflow-hidden">
        <label htmlFor="contact-website">Website</label>
        <input id="contact-website" name="website" type="text" tabIndex={-1} autoComplete="off" />
      </div>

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
            maxLength={CONTACT_LIMITS.name}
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
            maxLength={CONTACT_LIMITS.email}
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
          maxLength={CONTACT_LIMITS.subject}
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
          maxLength={CONTACT_LIMITS.message}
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
        <p className="text-sm leading-relaxed text-muted-foreground">
          {mode === 'api' ? t('apiHint') : t('hint')}
        </p>
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={sending}
            className={buttonClass('primary', 'w-full sm:w-auto')}
          >
            {sending ? t('sending') : mode === 'api' ? t('send') : t('submit')}
          </button>
        </div>
      </div>
    </form>
  );
}
