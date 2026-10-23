'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { buttonClass } from '@/components/button-link';
import { downloadText, safeBaseName } from '@/lib/download';
import { inspectPdfFile } from '@/lib/pdf-job';
import { extractPdfText } from '@/lib/pdf-render';
import { parsePageSelection } from '@/tools/pdf/page-ranges';
import {
  AI_CONSENT_KEY,
  AI_CONSENT_VERSION,
  AI_MAX_PDF_PAGES,
  AI_TARGET_LANGUAGES,
  getAiToolConfig,
  type AiErrorCode,
  type AiLanguage,
  type AiLength,
  type AiTargetLanguage,
  type AiTone,
  type AiToolSlug,
} from '@/tools/ai/types';
import { createSseParser, decodeAiFrame, isAiErrorCode } from '@/tools/ai/stream';
import { toToolError } from '@/tools/tool-error';
import { FileDrop } from '../file-drop';
import { Field, inputClass, RangeField, selectClass } from '../pdf/pdf-fields';

type Stage = 'empty' | 'input' | 'consent' | 'extracting' | 'working' | 'done' | 'error';

type UiErrorCode =
  | AiErrorCode
  | 'wrongType'
  | 'tooLarge'
  | 'empty'
  | 'invalidPdf'
  | 'encrypted'
  | 'emptyPdf'
  | 'pdfTooLong'
  | 'extractionFailed'
  | 'pageLimit'
  | 'invalidRange';

type Options = {
  language: AiLanguage;
  tone: AiTone;
  length: AiLength;
  audience: string;
  targetLanguage: AiTargetLanguage;
};

class AiClientError extends Error {
  readonly code: AiErrorCode;

  constructor(code: AiErrorCode) {
    super(code);
    this.name = 'AiClientError';
    this.code = code;
  }
}

const ACCEPT = '.pdf,application/pdf';
const MAX_PDF_BYTES = 100 * 1024 * 1024;

function formatBytes(bytes: number, locale: string): string {
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(bytes / 1024) + ' KB';
}

function readConsent(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.sessionStorage.getItem(AI_CONSENT_KEY) === AI_CONSENT_VERSION;
  } catch {
    return false;
  }
}

export function AiTool({ slug }: { slug: AiToolSlug }) {
  const t = useTranslations('AiTools');
  const tool = getAiToolConfig(slug);
  const locale = useLocale();
  const appLocale: AiLanguage = locale === 'bn' ? 'bn' : 'en';
  const config = tool;

  const [stage, setStage] = useState<Stage>(config?.kind === 'write' ? 'input' : 'empty');
  const [text, setText] = useState('');
  const [options, setOptions] = useState<Options>({
    language: appLocale,
    tone: config?.defaultTone ?? 'neutral',
    length: config?.defaultLength ?? 'medium',
    audience: '',
    targetLanguage: appLocale === 'bn' ? 'en' : 'bn',
  });
  const [consent, setConsent] = useState(() => readConsent());
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [pages, setPages] = useState('');
  const [readingFile, setReadingFile] = useState(false);
  const [progress, setProgress] = useState(0);
  const [output, setOutput] = useState('');
  const [stopped, setStopped] = useState(false);
  const [copied, setCopied] = useState(false);
  const [errorCode, setErrorCode] = useState<UiErrorCode>('failed');
  const outputRef = useRef('');
  const abortRef = useRef<AbortController | null>(null);
  const stoppedRef = useRef(false);
  const mountedRef = useRef(true);
  const languageId = useId();
  const toneId = useId();
  const lengthId = useId();
  const audienceId = useId();
  const targetId = useId();
  const inputId = useId();

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      abortRef.current?.abort();
    };
  }, []);

  const inputLimit = config?.inputLimit ?? 40_000;
  const overLimit = config?.kind === 'write' && text.length > inputLimit;
  const numberFormat = useMemo(() => new Intl.NumberFormat(locale), [locale]);

  if (!config) return null;

  function fail(code: UiErrorCode) {
    setErrorCode(code);
    setStage('error');
  }

  function updateOptions(patch: Partial<Options>) {
    setOptions((current) => ({ ...current, ...patch }));
  }

  function baseStage(): Stage {
    return config?.kind === 'write' ? 'input' : pdfFile ? 'input' : 'empty';
  }

  function reset() {
    abortRef.current?.abort();
    abortRef.current = null;
    setStage(config?.kind === 'write' ? 'input' : 'empty');
    setText('');
    setOptions({
      language: appLocale,
      tone: config?.defaultTone ?? 'neutral',
      length: config?.defaultLength ?? 'medium',
      audience: '',
      targetLanguage: appLocale === 'bn' ? 'en' : 'bn',
    });
    setPdfFile(null);
    setPageCount(0);
    setPages('');
    setReadingFile(false);
    setProgress(0);
    setOutput('');
    outputRef.current = '';
    setStopped(false);
    setCopied(false);
    setErrorCode('failed');
  }

  async function choosePdf(file: File) {
    setErrorCode('failed');

    if (file.size > MAX_PDF_BYTES) {
      fail('tooLarge');
      return;
    }
    if (file.size === 0) {
      fail('empty');
      return;
    }
    if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
      fail('wrongType');
      return;
    }

    setReadingFile(true);
    try {
      const info = await inspectPdfFile(file);
      if (!mountedRef.current) return;
      if (info.encrypted) {
        fail('encrypted');
        return;
      }
      if (info.pageCount < 1) {
        fail('invalidPdf');
        return;
      }
      setPdfFile(file);
      setPageCount(info.pageCount);
      setPages(`1-${Math.min(info.pageCount, AI_MAX_PDF_PAGES)}`);
      setStage('input');
    } catch (error) {
      if (!mountedRef.current) return;
      const code = toToolError(error, 'invalidPdf').code;
      fail(code === 'outOfMemory' ? 'tooLarge' : code === 'encrypted' ? 'encrypted' : 'invalidPdf');
    } finally {
      if (mountedRef.current) setReadingFile(false);
    }
  }

  function removePdf() {
    abortRef.current?.abort();
    setPdfFile(null);
    setPageCount(0);
    setPages('');
    setStage('empty');
  }

  function requestRun() {
    if (!consent) {
      setStage('consent');
      return;
    }
    void start();
  }

  function acceptConsent() {
    try {
      window.sessionStorage.setItem(AI_CONSENT_KEY, AI_CONSENT_VERSION);
    } catch {
      // Private modes can block storage. The in-memory acknowledgement still applies.
    }
    setConsent(true);
    void start();
  }

  async function start() {
    if (config?.kind === 'write') {
      const source = text.trim();
      if (!source) {
        fail('empty');
        return;
      }
      if (source.length > inputLimit) {
        fail('tooLong');
        return;
      }

      const controller = new AbortController();
      abortRef.current = controller;
      try {
        await streamAi(source, null, controller);
      } catch (error) {
        handleRunError(error, controller);
      } finally {
        if (abortRef.current === controller) abortRef.current = null;
      }
      return;
    }

    if (!pdfFile) {
      setStage('empty');
      return;
    }

    let selected: number[];
    try {
      selected = parsePageSelection(pages, pageCount);
    } catch {
      fail('invalidRange');
      return;
    }
    if (selected.length > AI_MAX_PDF_PAGES) {
      fail('pageLimit');
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setStage('extracting');
    setProgress(0.02);
    stoppedRef.current = false;

    try {
      const result = await extractPdfText(
        pdfFile,
        selected,
        (value) => {
          if (!controller.signal.aborted) setProgress(Math.max(0.02, Math.min(0.95, value)));
        },
        controller.signal,
      );
      if (!mountedRef.current || controller.signal.aborted) return;

      const extracted = result.text.trim();
      if (!extracted) {
        fail('emptyPdf');
        return;
      }
      if (extracted.length > inputLimit) {
        fail('pdfTooLong');
        return;
      }
      setProgress(1);
      await streamAi(extracted, pdfFile.name, controller);
    } catch (error) {
      handleRunError(error, controller);
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
    }
  }

  async function streamAi(source: string, sourceName: string | null, controller: AbortController) {
    if (!mountedRef.current) return;
    setStage('working');
    setProgress(1);
    setOutput('');
    outputRef.current = '';
    setStopped(false);
    setCopied(false);

    const response = await fetch('/api/ai', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        slug,
        consent: true,
        text: source,
        language: options.language,
        tone: options.tone,
        length: options.length,
        audience: options.audience,
        targetLanguage: options.targetLanguage,
      }),
      signal: controller.signal,
      cache: 'no-store',
    });

    if (!response.ok) {
      const payload = (await response.json().catch(() => null)) as { error?: unknown } | null;
      const code = isAiErrorCode(payload?.error) ? payload.error : 'failed';
      throw new AiClientError(code);
    }
    if (!response.body) throw new AiClientError('failed');

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    const parse = createSseParser();
    let finished = false;
    let failure: AiErrorCode | null = null;

    while (!finished && !failure) {
      const { done, value } = await reader.read();
      if (done) break;
      for (const frame of parse(decoder.decode(value, { stream: true }))) {
        const event = decodeAiFrame(frame);
        if (!event) continue;
        if (event.type === 'delta') {
          outputRef.current += event.text;
          if (mountedRef.current) setOutput(outputRef.current);
        } else if (event.type === 'done') {
          finished = true;
          break;
        } else {
          failure = event.code;
          break;
        }
      }
    }

    await reader.cancel().catch(() => undefined);
    if (controller.signal.aborted) {
      throw new DOMException('Stopped.', 'AbortError');
    }
    if (failure) throw new AiClientError(failure);
    if (!mountedRef.current) return;
    setStopped(false);
    setStage('done');
    void sourceName;
  }

  function handleRunError(error: unknown, controller: AbortController) {
    if (!mountedRef.current) return;
    if (
      controller.signal.aborted ||
      (error instanceof DOMException && error.name === 'AbortError')
    ) {
      if (stoppedRef.current) {
        setStopped(true);
        setStage(outputRef.current.trim() ? 'done' : baseStage());
      }
      return;
    }
    if (error instanceof AiClientError) {
      fail(error.code);
      return;
    }
    const code = toToolError(error, 'failed').code;
    if (code === 'invalidPdf') fail('invalidPdf');
    else if (code === 'encrypted') fail('encrypted');
    else fail('extractionFailed');
  }

  function stop() {
    stoppedRef.current = true;
    abortRef.current?.abort();
    abortRef.current = null;
    setStopped(true);
    setStage(outputRef.current.trim() ? 'done' : baseStage());
  }

  async function copyOutput() {
    if (!output) return;
    try {
      await navigator.clipboard.writeText(output);
      setCopied(true);
      window.setTimeout(() => {
        if (mountedRef.current) setCopied(false);
      }, 1_600);
    } catch {
      setCopied(false);
    }
  }

  function downloadOutput() {
    if (!output) return;
    const base = safeBaseName(pdfFile?.name ?? slug);
    downloadText(output, `${base}-${slug}.txt`);
  }

  const runDisabled =
    config.kind === 'write' ? !text.trim() || text.length > inputLimit : !pdfFile || readingFile;

  if (stage === 'consent') {
    return (
      <section
        aria-labelledby="ai-consent-title"
        data-testid="ai-consent"
        className="rounded-card border-2 border-accent bg-card p-6 shadow-card sm:p-8"
      >
        <span className="inline-flex rounded-full bg-accent px-2.5 py-1 text-xs font-bold tracking-wide text-accent-foreground uppercase">
          {t('aiBadge')}
        </span>
        <h2 id="ai-consent-title" className="mt-4 text-xl font-semibold text-foreground">
          {t('consentTitle')}
        </h2>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">
          {t('consentBody')}
        </p>
        <p className="mt-2 text-xs text-muted-foreground">{t('consentOnce')}</p>
        <div className="mt-5 flex flex-wrap gap-3">
          <button type="button" onClick={acceptConsent} className={buttonClass('primary')}>
            {t('consentAccept')}
          </button>
          <button
            type="button"
            onClick={() => setStage(baseStage())}
            className={buttonClass('secondary')}
          >
            {t('consentCancel')}
          </button>
        </div>
      </section>
    );
  }

  if (stage === 'extracting') {
    const percent = Math.round(progress * 100);
    return (
      <div
        role="status"
        data-testid="ai-extracting"
        className="rounded-card border border-border bg-card p-6 text-center sm:p-10"
      >
        <span className="mx-auto block size-8 animate-spin rounded-full border-2 border-border border-t-primary" />
        <h2 className="mt-4 text-lg font-semibold text-foreground">{t('pdf.extractingTitle')}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{t('pdf.extractingHint')}</p>
        <div
          role="progressbar"
          aria-label={t('pdf.extractingTitle')}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          className="mx-auto mt-6 h-2 w-full max-w-md overflow-hidden rounded-full bg-surface-strong"
        >
          <div
            className="h-full rounded-full bg-primary transition-[width] duration-300"
            style={{ width: `${percent}%` }}
          />
        </div>
        <button type="button" onClick={stop} className={buttonClass('secondary', 'mt-6')}>
          {t('cancel')}
        </button>
      </div>
    );
  }

  if (stage === 'working') {
    return (
      <div
        role="status"
        data-testid="ai-working"
        className="rounded-card border border-border bg-card p-6 sm:p-8"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="inline-flex rounded-full bg-accent px-2.5 py-1 text-xs font-bold tracking-wide text-accent-foreground uppercase">
              {t('aiBadge')}
            </span>
            <h2 className="mt-3 text-lg font-semibold text-foreground">{t('workingTitle')}</h2>
          </div>
          <button type="button" onClick={stop} className={buttonClass('secondary')}>
            {t('stop')}
          </button>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">{t('workingHint')}</p>
        <div
          aria-live="polite"
          className="mt-5 max-h-96 overflow-auto rounded-control border border-border bg-surface p-4"
        >
          {output ? (
            <pre className="font-sans text-sm leading-relaxed whitespace-pre-wrap text-foreground">
              {output}
            </pre>
          ) : (
            <div className="space-y-2" aria-hidden="true">
              <span className="block h-3 w-2/3 animate-pulse rounded bg-surface-strong" />
              <span className="block h-3 w-5/6 animate-pulse rounded bg-surface-strong" />
              <span className="block h-3 w-1/2 animate-pulse rounded bg-surface-strong" />
            </div>
          )}
        </div>
      </div>
    );
  }

  if (stage === 'done') {
    return (
      <div
        data-testid="ai-done"
        className="rounded-card border border-border bg-card p-6 shadow-card sm:p-8"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <span className="inline-flex rounded-full bg-accent px-2.5 py-1 text-xs font-bold tracking-wide text-accent-foreground uppercase">
              {t('aiBadge')}
            </span>
            <h2 className="mt-3 text-lg font-semibold text-foreground">{t('doneTitle')}</h2>
          </div>
          <span className="text-xs text-muted-foreground">
            {numberFormat.format(output.length)} {t('characters')}
          </span>
        </div>
        <p className="mt-2 rounded-control bg-marigold-100 px-3 py-2 text-sm leading-relaxed text-ink-900">
          {t('doneNote')}
        </p>
        {stopped ? <p className="mt-2 text-xs text-muted-foreground">{t('endedEarly')}</p> : null}
        <div className="mt-4 max-h-[32rem] overflow-auto rounded-control border border-border bg-surface p-4">
          <pre
            data-testid="ai-output"
            dir="auto"
            className="font-sans text-sm leading-relaxed whitespace-pre-wrap text-foreground"
          >
            {output}
          </pre>
        </div>
        <div className="mt-5 flex flex-wrap gap-3">
          <button type="button" onClick={copyOutput} className={buttonClass('secondary')}>
            {copied ? t('copied') : t('copy')}
          </button>
          <button type="button" onClick={downloadOutput} className={buttonClass('secondary')}>
            {t('download')}
          </button>
          <button type="button" onClick={reset} className={buttonClass('primary')}>
            {t('startOver')}
          </button>
        </div>
      </div>
    );
  }

  if (stage === 'error') {
    return (
      <div
        role="alert"
        data-testid="ai-error"
        className="rounded-card border border-border bg-card p-6 sm:p-8"
      >
        <h2 className="text-lg font-semibold text-foreground">{t('errorTitle')}</h2>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
          {t(`errors.${errorCode}`)}
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => {
              setErrorCode('failed');
              setStage(baseStage());
            }}
            className={buttonClass('secondary')}
          >
            {t('retry')}
          </button>
          <button type="button" onClick={reset} className={buttonClass('secondary')}>
            {t('startOver')}
          </button>
        </div>
      </div>
    );
  }

  if (config.kind !== 'write' && stage === 'empty') {
    return (
      <div>
        <FileDrop
          accept={ACCEPT}
          onFile={(file) => void choosePdf(file)}
          title={t('pdf.dropTitle')}
          hint={t('pdf.dropHint')}
          buttonLabel={t('pdf.chooseFile')}
          activeLabel={t('pdf.dropActive')}
          disabled={readingFile}
        />
        {readingFile ? (
          <p role="status" className="mt-3 text-center text-sm text-muted-foreground">
            {t('pdf.reading')}
          </p>
        ) : null}
      </div>
    );
  }

  const pdfMode = config.kind !== 'write';

  return (
    <div className="rounded-card border border-border bg-card p-5 shadow-card sm:p-7">
      {pdfMode && pdfFile ? (
        <div className="mb-6 rounded-control border border-border bg-surface p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                {t('pdf.source')}
              </p>
              <p className="mt-1 truncate text-sm font-semibold text-foreground">{pdfFile.name}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {formatBytes(pdfFile.size, locale)} · {t('pdf.pages', { count: pageCount })}
              </p>
            </div>
            <button
              type="button"
              onClick={removePdf}
              aria-label={t('pdf.remove', { name: pdfFile.name })}
              className="inline-flex min-h-11 items-center rounded-control border border-border bg-card px-3 text-xs font-semibold text-foreground hover:bg-surface-strong"
            >
              {t('removeLabel')}
            </button>
          </div>
          <div className="mt-4">
            <RangeField
              label={t('pdf.pagesLabel')}
              hint={t('pdf.pagesHint')}
              value={pages}
              onChange={setPages}
              pageCount={pageCount}
            />
          </div>
        </div>
      ) : null}

      {!pdfMode ? (
        <div>
          <label htmlFor={inputId} className="block text-sm font-medium text-foreground">
            {t('inputLabel')}
          </label>
          <textarea
            id={inputId}
            value={text}
            onChange={(event) => setText(event.target.value)}
            dir="auto"
            rows={8}
            placeholder={t(`prompts.${slug}.placeholder`)}
            aria-invalid={overLimit}
            className={`${inputClass} mt-1.5 min-h-40 resize-y`}
          />
          <div className="mt-1.5 flex flex-wrap items-start justify-between gap-2">
            <p className="text-xs leading-relaxed text-muted-foreground">
              {t('inputHint', { limit: numberFormat.format(inputLimit) })}
            </p>
            <p
              className={`text-xs ${overLimit ? 'font-semibold text-danger' : 'text-muted-foreground'}`}
            >
              {t('characterCount', {
                count: numberFormat.format(text.length),
                limit: numberFormat.format(inputLimit),
              })}
            </p>
          </div>
        </div>
      ) : null}

      <fieldset className="mt-6">
        <legend className="text-sm font-semibold text-foreground">{t('optionsTitle')}</legend>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          {config.kind === 'pdf-translate' ? (
            <Field id={targetId} label={t('pdf.targetLabel')} hint={t('pdf.targetHint')}>
              <select
                id={targetId}
                value={options.targetLanguage}
                onChange={(event) =>
                  updateOptions({ targetLanguage: event.target.value as AiTargetLanguage })
                }
                className={selectClass}
              >
                {AI_TARGET_LANGUAGES.map((language) => (
                  <option key={language} value={language}>
                    {t(`targetLanguages.${language}`)}
                  </option>
                ))}
              </select>
            </Field>
          ) : (
            <Field
              id={languageId}
              label={t('languageLabel')}
              hint={pdfMode ? t('pdf.summaryLanguageHint') : t('languageHint')}
            >
              <select
                id={languageId}
                value={options.language}
                onChange={(event) => updateOptions({ language: event.target.value as AiLanguage })}
                className={selectClass}
              >
                <option value="en">{t('languageEn')}</option>
                <option value="bn">{t('languageBn')}</option>
              </select>
            </Field>
          )}

          {config.showTone ? (
            <Field id={toneId} label={t('toneLabel')}>
              <select
                id={toneId}
                value={options.tone}
                onChange={(event) => updateOptions({ tone: event.target.value as AiTone })}
                className={selectClass}
              >
                <option value="neutral">{t('toneNeutral')}</option>
                <option value="formal">{t('toneFormal')}</option>
                <option value="friendly">{t('toneFriendly')}</option>
                <option value="confident">{t('toneConfident')}</option>
                <option value="persuasive">{t('tonePersuasive')}</option>
                <option value="simple">{t('toneSimple')}</option>
              </select>
            </Field>
          ) : null}

          {config.showLength ? (
            <Field id={lengthId} label={t('lengthLabel')}>
              <select
                id={lengthId}
                value={options.length}
                onChange={(event) => updateOptions({ length: event.target.value as AiLength })}
                className={selectClass}
              >
                <option value="short">{t('lengthShort')}</option>
                <option value="medium">{t('lengthMedium')}</option>
                <option value="long">{t('lengthLong')}</option>
              </select>
            </Field>
          ) : null}

          {config.showAudience ? (
            <Field id={audienceId} label={t('audienceLabel')} hint={t('audienceHint')}>
              <input
                id={audienceId}
                type="text"
                value={options.audience}
                onChange={(event) => updateOptions({ audience: event.target.value })}
                maxLength={200}
                placeholder={t('audiencePlaceholder')}
                className={inputClass}
              />
            </Field>
          ) : null}
        </div>
      </fieldset>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={requestRun}
          disabled={runDisabled}
          className={buttonClass('primary', 'disabled:cursor-not-allowed disabled:opacity-60')}
        >
          {t('run')}
        </button>
        <p className="text-xs text-muted-foreground">{t('runHint')}</p>
      </div>
    </div>
  );
}
