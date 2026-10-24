'use client';

import { useId, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { parsePageOrder, parsePageSelection, parseRangeGroups } from '@/tools/pdf/page-ranges';

export const inputClass =
  'mt-1.5 block min-h-11 w-full rounded-control border border-border bg-background px-3 py-2 text-sm text-foreground shadow-sm outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30 disabled:opacity-60';

export const selectClass = inputClass;

type FieldProps = {
  id?: string;
  label: string;
  hint?: string;
  children: ReactNode;
};

export function Field({ id, label, hint, children }: FieldProps) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-foreground">
        {label}
      </label>
      {children}
      {hint ? <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

type ToggleProps = {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  hint?: string;
  onFocus?: () => void;
};

export function Toggle({ checked, onChange, label, hint, onFocus }: ToggleProps) {
  const id = useId();
  return (
    <div className="flex items-start gap-3">
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        onFocus={onFocus}
        className="mt-0.5 size-4 shrink-0 accent-primary"
      />
      <label htmlFor={id} className="text-sm text-foreground">
        {label}
        {hint ? (
          <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">{hint}</span>
        ) : null}
      </label>
    </div>
  );
}

type RangeFieldProps = {
  label: string;
  hint: string;
  value: string;
  onChange: (value: string) => void;
  pageCount: number;
  kind?: 'pages' | 'groups';
};

export function RangeField({
  label,
  hint,
  value,
  onChange,
  pageCount,
  kind = 'pages',
}: RangeFieldProps) {
  const t = useTranslations('PdfTools.fields');
  const id = useId();
  const hintId = `${id}-hint`;
  let summary = '';
  let invalid = false;

  try {
    if (kind === 'groups') {
      const groups = parseRangeGroups(value, pageCount);
      summary = t('groupsSelected', { count: groups.length });
    } else {
      const pages = parsePageSelection(value, pageCount);
      summary = t('pagesSelected', { count: pages.length });
    }
  } catch {
    invalid = true;
  }

  return (
    <Field id={id} label={label} hint={hint}>
      <input
        id={id}
        type="text"
        inputMode="numeric"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={invalid}
        aria-describedby={hintId}
        placeholder={t('rangePlaceholder')}
        className={inputClass}
        disabled={pageCount < 1}
      />
      <p
        id={hintId}
        className={`mt-1.5 text-xs ${invalid ? 'text-danger' : 'text-muted-foreground'}`}
      >
        {invalid ? t('invalidRange', { count: pageCount }) : summary}
      </p>
    </Field>
  );
}

type PageOrderEditorProps = {
  order: number[];
  pageCount: number;
  onChange: (order: number[]) => void;
};

export function PageOrderEditor({ order, pageCount, onChange }: PageOrderEditorProps) {
  const t = useTranslations('PdfTools.order');

  function move(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= order.length) return;
    const next = [...order];
    const current = next[index];
    const other = next[target];
    if (current === undefined || other === undefined) return;
    next[index] = other;
    next[target] = current;
    onChange(next);
  }

  function remove(page: number) {
    onChange(order.filter((item) => item !== page));
  }

  let valid = true;
  try {
    parsePageOrder(order.join(','), pageCount);
  } catch {
    valid = false;
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium text-foreground">{t('label')}</p>
        <button
          type="button"
          onClick={() => onChange(Array.from({ length: pageCount }, (_, index) => index + 1))}
          className="text-xs font-semibold text-primary underline-offset-2 hover:underline"
        >
          {t('reset')}
        </button>
      </div>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{t('hint')}</p>

      <ol className="mt-3 grid max-h-72 grid-cols-2 gap-2 overflow-auto pr-1 sm:grid-cols-3">
        {order.map((page, index) => (
          <li
            key={page}
            className="flex items-center gap-1 rounded-control border border-border bg-surface px-2 py-1.5"
          >
            <span className="min-w-6 text-sm font-semibold text-foreground">{page}</span>
            <span className="flex-1" />
            <button
              type="button"
              onClick={() => move(index, -1)}
              disabled={index === 0}
              aria-label={t('moveUp', { page })}
              className="inline-flex size-7 items-center justify-center rounded-control text-muted-foreground hover:bg-surface-strong hover:text-foreground disabled:opacity-30"
            >
              ↑
            </button>
            <button
              type="button"
              onClick={() => move(index, 1)}
              disabled={index === order.length - 1}
              aria-label={t('moveDown', { page })}
              className="inline-flex size-7 items-center justify-center rounded-control text-muted-foreground hover:bg-surface-strong hover:text-foreground disabled:opacity-30"
            >
              ↓
            </button>
            <button
              type="button"
              onClick={() => remove(page)}
              aria-label={t('remove', { page })}
              className="inline-flex size-7 items-center justify-center rounded-control text-muted-foreground hover:bg-surface-strong hover:text-danger"
            >
              ×
            </button>
          </li>
        ))}
      </ol>

      <p className={`mt-2 text-xs ${valid ? 'text-muted-foreground' : 'text-danger'}`}>
        {valid
          ? t('summary', { kept: order.length, removed: Math.max(0, pageCount - order.length) })
          : t('invalid')}
      </p>
    </div>
  );
}

type SchematicPageProps = {
  label: string;
  text: string;
  position?:
    'top-left' | 'top-center' | 'top-right' | 'bottom-left' | 'bottom-center' | 'bottom-right';
  watermark?: { angle: number; opacity: number; color: string; fontSize: number };
};

/** A lightweight page diagram so placement options have a visible result. */
export function SchematicPage({ label, text, position, watermark }: SchematicPageProps) {
  const t = useTranslations('PdfTools.preview');
  const positionClasses = watermark
    ? 'inset-0 flex items-center justify-center'
    : position?.startsWith('top')
      ? 'inset-x-0 top-4 flex justify-center'
      : 'inset-x-0 bottom-4 flex justify-center';

  return (
    <figure>
      <div
        aria-hidden="true"
        className="relative mx-auto aspect-[1/1.414] w-full max-w-48 overflow-hidden rounded-[2px] border border-border bg-white shadow-sm"
      >
        <div className="absolute inset-0 p-2">
          <div className="space-y-1.5">
            <span className="block h-1 w-3/4 rounded-full bg-slate-200" />
            <span className="block h-1 w-full rounded-full bg-slate-100" />
            <span className="block h-1 w-5/6 rounded-full bg-slate-100" />
          </div>
        </div>
        {watermark ? (
          <div className={positionClasses}>
            <span
              className="max-w-[90%] text-center font-bold break-words whitespace-nowrap"
              style={{
                color: watermark.color,
                opacity: watermark.opacity,
                fontSize: `${Math.max(9, Math.min(26, watermark.fontSize * 0.4))}px`,
                transform: `rotate(${-watermark.angle}deg)`,
              }}
            >
              {text || label}
            </span>
          </div>
        ) : (
          <div className={`absolute ${positionClasses}`}>
            <span className="rounded bg-white/90 px-1 text-[10px] text-slate-600">{text}</span>
          </div>
        )}
      </div>
      <figcaption className="mt-2 text-center text-xs text-muted-foreground">
        {t('caption')}
      </figcaption>
    </figure>
  );
}

type ColorFieldProps = {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  hint?: string;
};

export function ColorField({ id, label, value, onChange, hint }: ColorFieldProps) {
  return (
    <Field id={id} label={label} hint={hint}>
      <div className="flex items-center gap-2">
        <input
          id={id}
          type="color"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="h-11 w-16 cursor-pointer rounded-control border border-border bg-background p-1"
        />
        <input
          type="text"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className={`${inputClass} mt-0`}
          placeholder="#ffffff"
        />
      </div>
    </Field>
  );
}
