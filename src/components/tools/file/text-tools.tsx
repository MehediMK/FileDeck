'use client';

import { useId } from 'react';
import { useTranslations } from 'next-intl';
import { Field, selectClass, Toggle } from '../pdf/pdf-fields';
import { DEFAULT_BASE64_OPTIONS, type Base64Direction } from '@/tools/data/base64';
import { DEFAULT_CASE_OPTIONS, type CaseMode } from '@/tools/data/case';
import {
  DEFAULT_CSV_TO_JSON,
  DEFAULT_JSON_TO_CSV,
  type CsvDelimiter,
  type CsvDelimiterChoice,
  type CsvToJsonOptions,
  type JsonToCsvOptions,
} from '@/tools/data/csv';
import {
  DEFAULT_JSON_FORMAT_OPTIONS,
  type JsonFormatMode,
  type JsonIndent,
} from '@/tools/data/json-format';
import type { DataOperation } from '@/tools/data/protocol';
import { TextWorkbench } from './text-workbench';

const CSV_SAMPLE = 'name,age,active,city\nRahim,29,true,Dhaka\nKarim,34,false,Chattogram\n';
const JSON_SAMPLE = JSON.stringify(
  [
    { name: 'Rahim', age: 29, city: 'Dhaka' },
    { name: 'Karim', age: 34, city: 'Chattogram' },
  ],
  null,
  2,
);
const BIJOY_SAMPLE = 'Avgvi †mvbvi evsjv\nAvwg evsjvq fvlv eB|';

export function CsvTool({ direction }: { direction: 'csv-to-json' | 'json-to-csv' }) {
  const t = useTranslations(
    direction === 'csv-to-json' ? 'FileTools.csvToJson' : 'FileTools.jsonToCsv',
  );
  const toJson = direction === 'csv-to-json';

  return (
    <TextWorkbench
      accept={toJson ? '.csv,.tsv,.txt,text/csv,text/plain' : '.json,application/json,text/plain'}
      inputLabel={t('inputLabel')}
      inputHint={t('inputHint')}
      placeholder={t('placeholder')}
      optionsTitle={t('optionsTitle')}
      initialOptions={toJson ? DEFAULT_CSV_TO_JSON : DEFAULT_JSON_TO_CSV}
      sampleText={toJson ? CSV_SAMPLE : JSON_SAMPLE}
      doneNote={t('doneNote')}
      runLabel={t('runLabel')}
      validate={(text) => (text.trim() ? null : t('empty'))}
      makeOperation={(text, options) =>
        toJson
          ? ({
              kind: 'csv-to-json',
              text,
              options: options as CsvToJsonOptions,
            } satisfies DataOperation)
          : ({
              kind: 'json-to-csv',
              text,
              options: options as JsonToCsvOptions,
            } satisfies DataOperation)
      }
      renderOptions={({ options, updateOptions }) =>
        toJson ? (
          <CsvOptions
            options={options as CsvToJsonOptions}
            updateOptions={(patch) => updateOptions(patch as Partial<CsvToJsonOptions>)}
          />
        ) : (
          <JsonToCsvOptionsPanel
            options={options as JsonToCsvOptions}
            updateOptions={(patch) => updateOptions(patch as Partial<JsonToCsvOptions>)}
          />
        )
      }
    />
  );
}

function CsvOptions({
  options,
  updateOptions,
}: {
  options: CsvToJsonOptions;
  updateOptions: (patch: Partial<CsvToJsonOptions>) => void;
}) {
  const t = useTranslations('FileTools.csvToJson');
  const delimiterId = useId();
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <Field id={delimiterId} label={t('delimiter')} hint={t('delimiterHint')}>
        <select
          id={delimiterId}
          value={options.delimiter}
          onChange={(event) =>
            updateOptions({ delimiter: event.target.value as CsvDelimiterChoice })
          }
          className={selectClass}
        >
          <option value="auto">{t('delimiterAuto')}</option>
          <option value=",">{t('delimiterComma')}</option>
          <option value={'\t'}>{t('delimiterTab')}</option>
          <option value=";">{t('delimiterSemicolon')}</option>
          <option value="|">{t('delimiterPipe')}</option>
        </select>
      </Field>
      <div className="grid gap-3 self-end pb-2">
        <Toggle
          checked={options.headerRow}
          onChange={(headerRow) => updateOptions({ headerRow })}
          label={t('headerRow')}
          hint={t('headerRowHint')}
        />
        <Toggle
          checked={options.detectTypes}
          onChange={(detectTypes) => updateOptions({ detectTypes })}
          label={t('detectTypes')}
          hint={t('detectTypesHint')}
        />
      </div>
    </div>
  );
}

function JsonToCsvOptionsPanel({
  options,
  updateOptions,
}: {
  options: JsonToCsvOptions;
  updateOptions: (patch: Partial<JsonToCsvOptions>) => void;
}) {
  const t = useTranslations('FileTools.jsonToCsv');
  const delimiterId = useId();
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <Field id={delimiterId} label={t('delimiter')} hint={t('delimiterHint')}>
        <select
          id={delimiterId}
          value={options.delimiter}
          onChange={(event) => updateOptions({ delimiter: event.target.value as CsvDelimiter })}
          className={selectClass}
        >
          <option value=",">{t('delimiterComma')}</option>
          <option value={'\t'}>{t('delimiterTab')}</option>
          <option value=";">{t('delimiterSemicolon')}</option>
          <option value="|">{t('delimiterPipe')}</option>
        </select>
      </Field>
      <div className="self-end pb-2">
        <Toggle
          checked={options.headerRow}
          onChange={(headerRow) => updateOptions({ headerRow })}
          label={t('headerRow')}
          hint={t('headerRowHint')}
        />
      </div>
    </div>
  );
}

export function Base64Tool() {
  const t = useTranslations('FileTools.base64');
  const directionId = useId();
  return (
    <TextWorkbench
      accept=".txt,.json,.csv,.md,.log,text/plain,text/csv,application/json"
      inputLabel={t('inputLabel')}
      inputHint={t('inputHint')}
      placeholder={t('placeholder')}
      optionsTitle={t('optionsTitle')}
      initialOptions={DEFAULT_BASE64_OPTIONS}
      doneNote={t('doneNote')}
      runLabel={t('runLabel')}
      makeOperation={(text, options) => ({ kind: 'base64', text, options })}
      renderOptions={({ options, updateOptions }) => (
        <div className="grid gap-5 sm:grid-cols-2">
          <Field id={directionId} label={t('direction')} hint={t('directionHint')}>
            <select
              id={directionId}
              value={options.direction}
              onChange={(event) =>
                updateOptions({ direction: event.target.value as Base64Direction })
              }
              className={selectClass}
            >
              <option value="encode">{t('encode')}</option>
              <option value="decode">{t('decode')}</option>
            </select>
          </Field>
          <div className="self-end pb-2">
            <Toggle
              checked={options.urlSafe}
              onChange={(urlSafe) => updateOptions({ urlSafe })}
              label={t('urlSafe')}
              hint={t('urlSafeHint')}
            />
          </div>
        </div>
      )}
    />
  );
}

export function CaseTool() {
  const t = useTranslations('FileTools.case');
  const modeId = useId();
  return (
    <TextWorkbench
      accept=".txt,.md,.csv,.json,.log,text/plain"
      inputLabel={t('inputLabel')}
      inputHint={t('inputHint')}
      placeholder={t('placeholder')}
      optionsTitle={t('optionsTitle')}
      initialOptions={DEFAULT_CASE_OPTIONS}
      doneNote={t('doneNote')}
      runLabel={t('runLabel')}
      makeOperation={(text, options) => ({ kind: 'case', text, options })}
      renderOptions={({ options, updateOptions }) => (
        <Field id={modeId} label={t('mode')} hint={t('modeHint')}>
          <select
            id={modeId}
            value={options.mode}
            onChange={(event) => updateOptions({ mode: event.target.value as CaseMode })}
            className={selectClass}
          >
            <option value="sentence">{t('modeSentence')}</option>
            <option value="title">{t('modeTitle')}</option>
            <option value="upper">{t('modeUpper')}</option>
            <option value="lower">{t('modeLower')}</option>
            <option value="camel">{t('modeCamel')}</option>
            <option value="pascal">{t('modePascal')}</option>
            <option value="snake">{t('modeSnake')}</option>
            <option value="kebab">{t('modeKebab')}</option>
            <option value="constant">{t('modeConstant')}</option>
          </select>
        </Field>
      )}
    />
  );
}

export function JsonFormatTool() {
  const t = useTranslations('FileTools.jsonFormat');
  const modeId = useId();
  const indentId = useId();
  return (
    <TextWorkbench
      accept=".json,application/json,text/plain"
      inputLabel={t('inputLabel')}
      inputHint={t('inputHint')}
      placeholder={t('placeholder')}
      optionsTitle={t('optionsTitle')}
      initialOptions={DEFAULT_JSON_FORMAT_OPTIONS}
      sampleText={JSON_SAMPLE}
      doneNote={t('doneNote')}
      runLabel={t('runLabel')}
      makeOperation={(text, options) => ({ kind: 'format-json', text, options })}
      renderOptions={({ options, updateOptions }) => (
        <div className="grid gap-5 sm:grid-cols-2">
          <Field id={modeId} label={t('mode')} hint={t('modeHint')}>
            <select
              id={modeId}
              value={options.mode}
              onChange={(event) => updateOptions({ mode: event.target.value as JsonFormatMode })}
              className={selectClass}
            >
              <option value="pretty">{t('modePretty')}</option>
              <option value="minify">{t('modeMinify')}</option>
            </select>
          </Field>
          <Field id={indentId} label={t('indent')} hint={t('indentHint')}>
            <select
              id={indentId}
              value={options.indent}
              disabled={options.mode === 'minify'}
              onChange={(event) =>
                updateOptions({ indent: Number(event.target.value) as JsonIndent })
              }
              className={selectClass}
            >
              <option value={2}>{t('indentTwo')}</option>
              <option value={4}>{t('indentFour')}</option>
            </select>
          </Field>
          <div className="sm:col-span-2">
            <Toggle
              checked={options.sortKeys}
              onChange={(sortKeys) => updateOptions({ sortKeys })}
              label={t('sortKeys')}
              hint={t('sortKeysHint')}
            />
          </div>
        </div>
      )}
    />
  );
}

export function BijoyTool() {
  const t = useTranslations('FileTools.bijoy');
  return (
    <TextWorkbench
      accept=".txt,.ans,.ansi,text/plain"
      inputLabel={t('inputLabel')}
      inputHint={t('inputHint')}
      placeholder={t('placeholder')}
      optionsTitle={t('optionsTitle')}
      initialOptions={{}}
      sampleText={BIJOY_SAMPLE}
      doneNote={t('doneNote')}
      runLabel={t('runLabel')}
      makeOperation={(text) => ({ kind: 'bijoy', text })}
      renderOptions={() => (
        <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">{t('note')}</p>
      )}
    />
  );
}
