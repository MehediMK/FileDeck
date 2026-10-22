'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { buttonClass } from '@/components/button-link';
import {
  DEFAULT_PASSWORD_OPTIONS,
  generatePasswords,
  passwordEntropy,
  type PasswordOptions,
} from '@/tools/data/password';
import { toToolError } from '@/tools/tool-error';
import { Field, inputClass, Toggle } from '../pdf/pdf-fields';

type Stage = 'input' | 'working' | 'done' | 'error';

export function PasswordTool() {
  const t = useTranslations('FileTools.password');
  const errors = useTranslations('FileTools.errors');
  const [options, setOptions] = useState<PasswordOptions>(DEFAULT_PASSWORD_OPTIONS);
  const [stage, setStage] = useState<Stage>('input');
  const [passwords, setPasswords] = useState<string[]>([]);
  const [copied, setCopied] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    },
    [],
  );

  function updateOptions(patch: Partial<PasswordOptions>) {
    setOptions((current) => ({ ...current, ...patch }));
    setError(null);
  }

  function generate() {
    const classes = [options.lower, options.upper, options.numbers, options.symbols].filter(
      Boolean,
    ).length;
    if (classes === 0) {
      setError(t('needClass'));
      return;
    }
    if (options.length < classes) {
      setError(t('lengthTooShort'));
      return;
    }

    setError(null);
    setStage('working');
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      try {
        setPasswords(generatePasswords(options));
        setStage('done');
      } catch (caught) {
        setError(toToolError(caught).code === 'unsupported' ? t('unsupported') : t('failed'));
        setStage('error');
      }
    }, 220);
  }

  async function copyPassword(value: string, index: number) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(index);
      if (timerRef.current) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => setCopied(null), 1600);
    } catch {
      setCopied(null);
    }
  }

  if (stage === 'working') {
    return (
      <div
        role="status"
        className="rounded-card border border-border bg-card p-6 text-center sm:p-10"
        data-testid="password-working"
      >
        <span className="mx-auto block size-8 animate-spin rounded-full border-2 border-border border-t-primary" />
        <h2 className="mt-4 text-lg font-semibold text-foreground">{t('workingTitle')}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{t('workingHint')}</p>
      </div>
    );
  }

  if (stage === 'error') {
    return (
      <div
        role="alert"
        className="rounded-card border border-border bg-card p-6 sm:p-8"
        data-testid="password-error"
      >
        <h2 className="text-lg font-semibold text-foreground">{t('errorTitle')}</h2>
        <p className="mt-2 text-sm text-muted-foreground">{error ?? errors('failed')}</p>
        <button
          type="button"
          onClick={() => setStage('input')}
          className={buttonClass('secondary', 'mt-5')}
        >
          {t('retry')}
        </button>
      </div>
    );
  }

  const entropy = passwordEntropy(options);
  const strength =
    entropy >= 128
      ? t('strengthVeryStrong')
      : entropy >= 100
        ? t('strengthStrong')
        : entropy >= 80
          ? t('strengthGood')
          : t('strengthWeak');

  return (
    <div>
      <div className="rounded-card border border-border bg-card p-5 sm:p-6">
        <h2 className="text-base font-semibold text-foreground">{t('optionsTitle')}</h2>
        <div className="mt-4 grid gap-5 sm:grid-cols-2">
          <Field id="password-length" label={t('length')} hint={t('lengthHint')}>
            <input
              id="password-length"
              type="number"
              min={8}
              max={128}
              value={options.length}
              onChange={(event) => updateOptions({ length: Number(event.target.value) })}
              className={inputClass}
            />
          </Field>
          <Field id="password-count" label={t('count')} hint={t('countHint')}>
            <input
              id="password-count"
              type="number"
              min={1}
              max={10}
              value={options.count}
              onChange={(event) => updateOptions({ count: Number(event.target.value) })}
              className={inputClass}
            />
          </Field>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <Toggle
            checked={options.lower}
            onChange={(lower) => updateOptions({ lower })}
            label={t('lower')}
          />
          <Toggle
            checked={options.upper}
            onChange={(upper) => updateOptions({ upper })}
            label={t('upper')}
          />
          <Toggle
            checked={options.numbers}
            onChange={(numbers) => updateOptions({ numbers })}
            label={t('numbers')}
          />
          <Toggle
            checked={options.symbols}
            onChange={(symbols) => updateOptions({ symbols })}
            label={t('symbols')}
          />
          <div className="sm:col-span-2">
            <Toggle
              checked={options.excludeAmbiguous}
              onChange={(excludeAmbiguous) => updateOptions({ excludeAmbiguous })}
              label={t('excludeAmbiguous')}
              hint={t('excludeAmbiguousHint')}
            />
          </div>
        </div>

        <p className="mt-4 text-xs text-muted-foreground">
          {t('strength', { bits: entropy, label: strength })}
        </p>

        {error ? (
          <p role="alert" className="mt-4 text-sm text-danger">
            {error}
          </p>
        ) : null}

        <button
          type="button"
          onClick={generate}
          className={buttonClass('primary', 'mt-5')}
          data-testid="password-generate"
        >
          {t('runLabel')}
        </button>
      </div>

      {stage === 'done' ? (
        <div
          role="status"
          data-testid="password-done"
          className="mt-4 rounded-card border border-border bg-card p-5 sm:p-6"
        >
          <h2 className="text-base font-semibold text-foreground">{t('doneTitle')}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{t('doneHint')}</p>
          <ul className="mt-4 grid gap-2">
            {passwords.map((password, index) => (
              <li
                key={`${index}-${password}`}
                className="flex flex-wrap items-center gap-3 rounded-control border border-border bg-surface p-3"
              >
                <code className="min-w-0 flex-1 font-mono text-sm break-all text-foreground">
                  {password}
                </code>
                <button
                  type="button"
                  onClick={() => void copyPassword(password, index)}
                  className={buttonClass('secondary', 'min-h-9 px-3 py-1.5 text-sm')}
                >
                  {copied === index ? t('copied') : t('copy')}
                </button>
              </li>
            ))}
          </ul>
          <button type="button" onClick={generate} className={buttonClass('secondary', 'mt-4')}>
            {t('generateAgain')}
          </button>
        </div>
      ) : null}
    </div>
  );
}
