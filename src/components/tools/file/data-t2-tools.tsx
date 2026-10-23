'use client';

import { useMemo, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { buttonClass } from '@/components/button-link';
import { downloadBlob } from '@/lib/download';
import {
  DEFAULT_EPOCH_OPTIONS,
  parseDateInput,
  parseEpochInput,
  type EpochOptions,
  type EpochResult,
} from '@/tools/data/epoch';
import { DEFAULT_LOREM_OPTIONS, generateLorem, type LoremOptions } from '@/tools/data/lorem';
import {
  DEFAULT_CSV_SPLIT_OPTIONS,
  CSV_SPLIT_MAX_CHUNKS,
  type CsvSplitOptions,
} from '@/tools/data/csv-split';
import { DEFAULT_XML_OPTIONS, type XmlOptions } from '@/tools/data/xml';
import type { CsvDelimiter } from '@/tools/data/csv';
import type { DataOperation } from '@/tools/data/protocol';
import { DataJobError, runDataJob } from '@/tools/data/client';
import type { ToolErrorCode } from '@/tools/tool-error';
import { Field, inputClass, selectClass, Toggle } from '../pdf/pdf-fields';
import { TextWorkbench } from './text-workbench';
import { FileDrop } from '../file-drop';

const XML_SAMPLE =
  '<?xml version="1.0" encoding="UTF-8"?>\n<library>\n  <book id="1">\n    <title>FilePolish Guide</title>\n    <year>2026</year>\n  </book>\n  <book id="2">\n    <title>নমুনা বই</title>\n    <year>2025</year>\n  </book>\n</library>\n';
const JSON_XML_SAMPLE = JSON.stringify(
  {
    library: {
      book: [
        { '@_id': '1', title: 'FilePolish Guide', year: '2026' },
        { '@_id': '2', title: 'নমুনা বই', year: '2025' },
      ],
    },
  },
  null,
  2,
);
const CSV_EXCEL_SAMPLE = 'name,age,city\nRahim,29,Dhaka\nKarim,34,Chattogram\n';
const CSV_SPLIT_SAMPLE = 'name,amount\nRahim,100\nKarim,250\nSalma,90\n';

type XmlToolOptions = XmlOptions & { keepAttributes: boolean };

function XmlOptionsPanel({
  direction,
  options,
  updateOptions,
}: {
  direction: 'xml-to-json' | 'json-to-xml';
  options: XmlToolOptions;
  updateOptions: (patch: Partial<XmlToolOptions>) => void;
}) {
  const t = useTranslations('FileTools.xml');
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field id="xml-indent" label={t('indent')} hint={t('indentHint')}>
        <select
          id="xml-indent"
          value={options.indent}
          onChange={(event) => updateOptions({ indent: Number(event.target.value) })}
          className={selectClass}
        >
          {[
            { value: 0, label: t('indent0') },
            { value: 2, label: t('indent2') },
            { value: 4, label: t('indent4') },
          ].map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </Field>
      {direction === 'xml-to-json' ? (
        <Toggle
          checked={options.keepAttributes}
          onChange={(checked) => updateOptions({ keepAttributes: checked })}
          label={t('keepAttributes')}
          hint={t('keepAttributesHint')}
        />
      ) : (
        <Toggle
          checked={options.keepAttributes}
          onChange={(checked) => updateOptions({ keepAttributes: checked })}
          label={t('writeAttributes')}
          hint={t('writeAttributesHint')}
        />
      )}
    </div>
  );
}

export function XmlTool({ direction }: { direction: 'xml-to-json' | 'json-to-xml' }) {
  const t = useTranslations(`FileTools.${direction === 'xml-to-json' ? 'xmlToJson' : 'jsonToXml'}`);
  return (
    <TextWorkbench<XmlToolOptions>
      accept={
        direction === 'xml-to-json'
          ? '.xml,application/xml,text/xml,text/plain'
          : '.json,application/json,text/plain'
      }
      inputLabel={t('inputLabel')}
      inputHint={t('inputHint')}
      placeholder={direction === 'xml-to-json' ? XML_SAMPLE : JSON_XML_SAMPLE}
      optionsTitle={t('optionsTitle')}
      initialOptions={DEFAULT_XML_OPTIONS}
      sampleText={direction === 'xml-to-json' ? XML_SAMPLE : JSON_XML_SAMPLE}
      doneNote={t('doneNote')}
      runLabel={t('runLabel')}
      validate={(text) => (text.trim() ? null : t('empty'))}
      makeOperation={(text, options) =>
        ({ kind: direction, text, options }) satisfies DataOperation
      }
      renderOptions={({ options, updateOptions }) => (
        <XmlOptionsPanel direction={direction} options={options} updateOptions={updateOptions} />
      )}
    />
  );
}

type DelimiterOptionals = { value: CsvDelimiter; label: string };

function DelimiterSelect(
  props: {
    id: string;
    value: CsvDelimiter;
    includeAuto: boolean;
    onChange: (value: CsvDelimiter | 'auto') => void;
    autoLabel: string;
  } & { labels: DelimiterOptionals[] },
) {
  const { id, value, includeAuto, onChange, autoLabel, labels } = props;
  return (
    <select
      id={id}
      value={value}
      onChange={(event) => onChange(event.target.value as CsvDelimiter | 'auto')}
      className={selectClass}
    >
      {includeAuto && <option value="auto">{autoLabel}</option>}
      {labels.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

type ExcelOptions = { delimiter: CsvDelimiter };

export function CsvToExcelTool() {
  const t = useTranslations('FileTools.csvToExcel');
  return (
    <TextWorkbench<ExcelOptions>
      accept=".csv,.tsv,.txt,text/csv,text/plain"
      inputLabel={t('inputLabel')}
      inputHint={t('inputHint')}
      placeholder={CSV_EXCEL_SAMPLE}
      optionsTitle={t('optionsTitle')}
      initialOptions={{ delimiter: ',' }}
      sampleText={CSV_EXCEL_SAMPLE}
      doneNote={t('doneNote')}
      runLabel={t('runLabel')}
      validate={(text) => (text.trim() ? null : t('empty'))}
      makeOperation={(text, options) =>
        ({
          kind: 'csv-to-excel',
          text,
          delimiter: options.delimiter,
          name: 'spreadsheet.xlsx',
        }) satisfies DataOperation
      }
      renderOptions={({ options, updateOptions }) => (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="csv-excel-delimiter" label={t('delimiter')} hint={t('delimiterHint')}>
            <DelimiterSelect
              id="csv-excel-delimiter"
              value={options.delimiter}
              includeAuto={false}
              onChange={(value) => updateOptions({ delimiter: value as CsvDelimiter })}
              autoLabel=""
              labels={[
                { value: ',', label: t('delimiterComma') },
                { value: '\t', label: t('delimiterTab') },
                { value: ';', label: t('delimiterSemicolon') },
                { value: '|', label: t('delimiterPipe') },
              ]}
            />
          </Field>
        </div>
      )}
    />
  );
}

type ExcelStage = 'pick' | 'options' | 'working' | 'done' | 'error';

function delimiterTranslateKey(value: CsvDelimiter): string {
  switch (value) {
    case ',':
      return 'delimiterComma';
    case '\t':
      return 'delimiterTab';
    case ';':
      return 'delimiterSemicolon';
    case '|':
      return 'delimiterPipe';
  }
}

export function ExcelToCsvTool() {
  const t = useTranslations('FileTools.excelToCsv');
  const errors = useTranslations('FileTools.errors');
  const [stage, setStage] = useState<ExcelStage>('pick');
  const [file, setFile] = useState<File | null>(null);
  const [sheets, setSheets] = useState<string[]>([]);
  const [sheetIndex, setSheetIndex] = useState(0);
  const [delimiter, setDelimiter] = useState<CsvDelimiter>(',');
  const [includeHeader, setIncludeHeader] = useState(true);
  const [preview, setPreview] = useState('');
  const [errorCode, setErrorCode] = useState<ToolErrorCode>('invalidInput');

  async function pick(next: File) {
    setFile(next);
    setStage('working');
    setErrorCode('invalidInput');
    try {
      const bytes = await next.arrayBuffer();
      const outputs = await runDataJob({ kind: 'excel-list-sheets', bytes });
      const sheetOutput = outputs[0];
      if (!sheetOutput) throw new DataJobError('invalidInput');
      const names = JSON.parse(new TextDecoder().decode(sheetOutput.bytes)) as unknown;
      if (!Array.isArray(names) || names.some((name) => typeof name !== 'string')) {
        throw new DataJobError('invalidInput');
      }
      setSheets(names as string[]);
      setSheetIndex(0);
      setStage('options');
    } catch {
      setStage('error');
    }
  }

  async function convert() {
    if (!file) return;
    setStage('working');
    try {
      const bytes = await file.arrayBuffer();
      const outputs = await runDataJob({
        kind: 'excel-to-csv',
        bytes,
        sheetIndex,
        delimiter,
        includeHeader,
      });
      const csvOutput = outputs[0];
      if (!csvOutput) throw new DataJobError('emptyOutput');
      setPreview(new TextDecoder().decode(csvOutput.bytes));
      setStage('done');
    } catch {
      setStage('error');
    }
  }

  function startOver() {
    setFile(null);
    setSheets([]);
    setPreview('');
    setStage('pick');
  }

  const delimiterLabels = ([',', '\t', ';', '|'] as const).map((value) => ({
    value,
    label: t(delimiterTranslateKey(value)),
  }));

  if (stage === 'pick') {
    return (
      <FileDrop
        accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/plain"
        onFile={(picked) => void pick(picked)}
        title={t('dropTitle')}
        hint={t('dropHint')}
        buttonLabel={t('chooseFile')}
        activeLabel={t('dropActive')}
      />
    );
  }

  if (stage === 'options') {
    return (
      <section className="grid gap-5 rounded-card border-border bg-surface p-5">
        <h3 className="text-sm font-medium text-foreground">{t('optionsTitle')}</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="excel-sheet" label={t('sheetLabel')} hint={t('sheetHint')}>
            <select
              id="excel-sheet"
              value={sheetIndex}
              onChange={(event) => setSheetIndex(Number(event.target.value))}
              className={selectClass}
            >
              {sheets.map((name, index) => (
                <option key={`${name}-${index}`} value={index}>
                  {name}
                </option>
              ))}
            </select>
          </Field>
          <Field id="excel-delimiter" label={t('delimiter')} hint={t('delimiterHint')}>
            <DelimiterSelect
              id="excel-delimiter"
              value={delimiter}
              includeAuto={false}
              onChange={(value) => setDelimiter(value as CsvDelimiter)}
              autoLabel=""
              labels={delimiterLabels}
            />
          </Field>
          <Toggle
            checked={includeHeader}
            onChange={(checked) => setIncludeHeader(checked)}
            label={t('includeHeader')}
            hint={t('includeHeaderHint')}
          />
        </div>
        <div className="flex flex-wrap gap-3">
          <button type="button" className={buttonClass('primary')} onClick={() => void convert()}>
            {t('runLabel')}
          </button>
          <button type="button" className={buttonClass('secondary')} onClick={startOver}>
            {t('startOver')}
          </button>
        </div>
      </section>
    );
  }

  if (stage === 'working') {
    return (
      <p className="p-6 text-sm text-muted-foreground" role="status">
        {t('workingTitle')}
      </p>
    );
  }

  if (stage === 'error') {
    return (
      <section className="grid gap-4 rounded-card border-border bg-surface p-5 text-sm">
        <p className="font-medium text-danger">{errors(errorCode)}</p>
        <button type="button" className={buttonClass('secondary')} onClick={startOver}>
          {t('startOver')}
        </button>
      </section>
    );
  }

  return (
    <section className="grid gap-4 rounded-card border-border bg-surface p-5">
      <h3 className="text-sm font-medium text-foreground">{t('doneTitle')}</h3>
      <textarea
        readOnly
        value={preview}
        rows={10}
        className={`${inputClass} font-mono text-xs`}
        aria-label={t('doneTitle')}
      />
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          className={buttonClass('primary')}
          onClick={() =>
            downloadBlob(new Blob([preview], { type: 'text/csv;charset=utf-8' }), 'data.csv')
          }
        >
          {t('download')}
        </button>
        <button type="button" className={buttonClass('secondary')} onClick={startOver}>
          {t('startOver')}
        </button>
      </div>
    </section>
  );
}

type CsvSplitOptionsState = CsvSplitOptions & { headerRow: boolean };

export function CsvSplitTool() {
  const t = useTranslations('FileTools.csvSplit');
  return (
    <TextWorkbench<CsvSplitOptionsState>
      accept=".csv,.tsv,.txt,text/csv,text/plain"
      inputLabel={t('inputLabel')}
      inputHint={t('inputHint')}
      placeholder={CSV_SPLIT_SAMPLE}
      optionsTitle={t('optionsTitle')}
      initialOptions={DEFAULT_CSV_SPLIT_OPTIONS}
      sampleText={CSV_SPLIT_SAMPLE}
      doneNote={t('doneNote')}
      runLabel={t('runLabel')}
      validate={(text, options) => {
        if (!text.trim()) return t('empty');
        const rows = Math.floor(options.rowsPerFile);
        if (!Number.isFinite(rows) || rows < 1) return t('invalidRows');
        return null;
      }}
      makeOperation={(text, options) =>
        ({
          kind: 'csv-split',
          text,
          options,
          baseName: 'csv-split',
        }) satisfies DataOperation
      }
      renderOptions={({ options, updateOptions }) => (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            id="csv-split-rows"
            label={t('rowsLabel')}
            hint={t('rowsHint', { count: CSV_SPLIT_MAX_CHUNKS })}
          >
            <input
              id="csv-split-rows"
              type="number"
              min={1}
              max={100000}
              value={options.rowsPerFile}
              onChange={(event) => updateOptions({ rowsPerFile: Number(event.target.value) })}
              className={inputClass}
            />
          </Field>
          <Toggle
            checked={options.headerRow}
            onChange={(checked) => updateOptions({ headerRow: checked })}
            label={t('headerRow')}
            hint={t('headerRowHint')}
          />
        </div>
      )}
    />
  );
}

function EpochResultView({ result }: { result: EpochResult }) {
  const t = useTranslations('FileTools.epoch');
  return (
    <dl className="grid gap-3 text-sm">
      <div>
        <dt className="text-xs text-muted-foreground">{t('iso')}</dt>
        <dd className="font-mono">{result.iso}</dd>
      </div>
      <div>
        <dt className="text-xs text-muted-foreground">{t('utc')}</dt>
        <dd className="font-mono">{result.utc}</dd>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <dt className="text-xs text-muted-foreground">{t('seconds')}</dt>
          <dd className="font-mono">{result.epochSeconds}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">{t('milliseconds')}</dt>
          <dd className="font-mono">{result.epochMilliseconds}</dd>
        </div>
      </div>
    </dl>
  );
}

export function EpochTool() {
  const t = useTranslations('FileTools.epoch');
  const locale = useLocale();
  const [options, setOptions] = useState<EpochOptions>(DEFAULT_EPOCH_OPTIONS);
  const [value, setValue] = useState('');

  const result = useMemo(() => {
    if (!value.trim()) return null;
    try {
      return options.direction === 'epoch-to-date'
        ? parseEpochInput(value, options.unit)
        : parseDateInput(value);
    } catch {
      return null;
    }
  }, [value, options]);

  const weekday = result ? (locale === 'bn' ? result.weekdayBn : result.weekday) : '';

  return (
    <section className="grid gap-5 rounded-card border-border bg-surface p-5">
      <fieldset>
        <legend className="text-sm font-medium text-foreground">{t('directionTitle')}</legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {(['epoch-to-date', 'date-to-epoch'] as const).map((direction) => (
            <label
              key={direction}
              className={`flex cursor-pointer items-center gap-3 rounded-control border p-3 text-sm ${
                options.direction === direction
                  ? 'border-primary bg-primary/5'
                  : 'border-border bg-background hover:bg-surface'
              }`}
            >
              <input
                type="radio"
                name="epoch-direction"
                checked={options.direction === direction}
                onChange={() => {
                  setValue('');
                  setOptions({ ...options, direction });
                }}
                className="accent-primary"
              />
              {t(`direction.${direction}`)}
            </label>
          ))}
        </div>
      </fieldset>

      {options.direction === 'epoch-to-date' && (
        <Field id="epoch-unit" label={t('unitTitle')}>
          <select
            id="epoch-unit"
            value={options.unit}
            onChange={(event) => {
              setValue('');
              setOptions({
                ...options,
                unit: event.target.value === 'milliseconds' ? 'milliseconds' : 'seconds',
              });
            }}
            className={selectClass}
          >
            <option value="seconds">{t('unitSeconds')}</option>
            <option value="milliseconds">{t('unitMilliseconds')}</option>
          </select>
        </Field>
      )}

      <div>
        <label htmlFor="epoch-value" className="block text-sm font-medium text-foreground">
          {t(options.direction === 'epoch-to-date' ? 'inputEpoch' : 'inputDate')}
        </label>
        <input
          id="epoch-value"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          placeholder={options.direction === 'epoch-to-date' ? '1798070400' : '2026-10-23'}
          className={`${inputClass} mt-2 font-mono`}
          aria-invalid={Boolean(value.trim()) && !result}
        />
        {Boolean(value.trim()) && !result && (
          <p className="mt-1 text-xs text-danger">{t('invalidInput')}</p>
        )}
      </div>

      {result && (
        <div className="grid gap-4 rounded-control border-border bg-background p-4">
          <EpochResultView result={result} />
          {weekday && (
            <p className="text-xs text-muted-foreground">{t('weekday', { day: weekday })}</p>
          )}
        </div>
      )}
    </section>
  );
}

export function LoremTool() {
  const t = useTranslations('FileTools.lorem');
  const [paragraphs, setParagraphs] = useState(DEFAULT_LOREM_OPTIONS.paragraphs);
  const [sentences, setSentences] = useState(DEFAULT_LOREM_OPTIONS.sentencesPerParagraph);
  const [startWithLorem, setStartWithLorem] = useState(DEFAULT_LOREM_OPTIONS.startWithLorem);
  const [output, setOutput] = useState('');
  const shown = output.length > 0;

  function generate() {
    const options: LoremOptions = {
      paragraphs,
      sentencesPerParagraph: sentences,
      startWithLorem,
    };
    setOutput(generateLorem(options));
  }

  function copy() {
    void navigator.clipboard.writeText(output);
  }

  function download() {
    if (!output) return;
    downloadBlob(new Blob([output], { type: 'text/plain;charset=utf-8' }), 'lorem.txt');
  }

  return (
    <section className="grid gap-5 rounded-card border-border bg-surface p-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="lorem-paragraphs" label={t('paragraphs')} hint={t('paragraphsHint')}>
          <input
            id="lorem-paragraphs"
            type="number"
            min={1}
            max={20}
            value={paragraphs}
            onChange={(event) => setParagraphs(Number(event.target.value))}
            className={inputClass}
          />
        </Field>
        <Field id="lorem-sentences" label={t('sentences')} hint={t('sentencesHint')}>
          <input
            id="lorem-sentences"
            type="number"
            min={1}
            max={12}
            value={sentences}
            onChange={(event) => setSentences(Number(event.target.value))}
            className={inputClass}
          />
        </Field>
        <Toggle
          checked={startWithLorem}
          onChange={(checked) => setStartWithLorem(checked)}
          label={t('startWith')}
          hint={t('startWithHint')}
        />
      </div>
      <div>
        <button type="button" className={buttonClass('primary')} onClick={generate}>
          {t('runLabel')}
        </button>
      </div>
      {shown && (
        <div className="grid gap-3">
          <textarea
            readOnly
            value={output}
            rows={12}
            className={`${inputClass} font-mono text-xs`}
            aria-label={t('resultLabel')}
          />
          <div className="flex flex-wrap gap-3">
            <button type="button" className={buttonClass('primary')} onClick={copy}>
              {t('copy')}
            </button>
            <button type="button" className={buttonClass('secondary')} onClick={download}>
              {t('download')}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
