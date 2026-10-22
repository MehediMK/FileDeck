'use client';

import { useId } from 'react';
import { useTranslations } from 'next-intl';
import { runDataJob } from '@/tools/data/client';
import { ZIP_LIMITS } from '@/tools/data/zip';
import type { DataOutput } from '@/tools/data/protocol';
import { ToolError } from '@/tools/tool-error';
import type { RawJobOutput } from '../job-tool';
import { JobTool } from '../job-tool';
import { Field, selectClass } from '../pdf/pdf-fields';

type ZipOptions = { level: number };
type EmptyOptions = Record<string, never>;

const ZIP_ACCEPT = '.zip,application/zip,application/x-zip-compressed';

export function CreateZipTool() {
  const t = useTranslations('FileTools.createZip');

  return (
    <JobTool<ZipOptions>
      accept=""
      multiple
      maxFiles={ZIP_LIMITS.maxFiles}
      maxBytes={ZIP_LIMITS.maxInputBytes}
      initialOptions={{ level: 6 }}
      inspect={async () => ({})}
      execute={async (files, options, context) => {
        const total = files.reduce((sum, entry) => sum + entry.file.size, 0);
        if (total > ZIP_LIMITS.maxInputBytes) throw new ToolError('tooLarge');
        const outputs = await runDataJob(
          {
            kind: 'zip',
            level: options.level,
            files: await Promise.all(
              files.map(async (entry) => ({
                name: entry.file.name,
                bytes: await entry.file.arrayBuffer(),
              })),
            ),
          },
          { signal: context.signal, onProgress: context.onProgress },
        );
        return outputs.map(toJobOutput);
      }}
      renderOptions={({ options, updateOptions }) => (
        <CompressionOptions level={options.level} onChange={(level) => updateOptions({ level })} />
      )}
      dropTitle={t('dropTitle')}
      dropHint={t('dropHint')}
      optionsTitle={t('optionsTitle')}
      runLabel={t('runLabel')}
      doneNote={t('doneNote')}
    />
  );
}

function CompressionOptions({
  level,
  onChange,
}: {
  level: number;
  onChange: (level: number) => void;
}) {
  const t = useTranslations('FileTools.createZip');
  const id = useId();
  return (
    <Field id={id} label={t('level')} hint={t('levelHint')}>
      <select
        id={id}
        value={level}
        onChange={(event) => onChange(Number(event.target.value))}
        className={selectClass}
      >
        <option value={0}>{t('levelStore')}</option>
        <option value={1}>{t('levelFast')}</option>
        <option value={6}>{t('levelBalanced')}</option>
        <option value={9}>{t('levelSmall')}</option>
      </select>
    </Field>
  );
}

export function UnzipTool() {
  const t = useTranslations('FileTools.unzip');
  return (
    <JobTool<EmptyOptions>
      accept={ZIP_ACCEPT}
      maxFiles={1}
      maxBytes={100 * 1024 * 1024}
      initialOptions={{}}
      inspect={async () => ({})}
      execute={async (files, _options, context) => {
        const file = files[0]?.file;
        if (!file) throw new ToolError('empty');
        const outputs = await runDataJob(
          { kind: 'unzip', bytes: await file.arrayBuffer() },
          { signal: context.signal, onProgress: context.onProgress },
        );
        return outputs.map(toJobOutput);
      }}
      renderOptions={() => (
        <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">{t('note')}</p>
      )}
      dropTitle={t('dropTitle')}
      dropHint={t('dropHint')}
      optionsTitle={t('optionsTitle')}
      runLabel={t('runLabel')}
      doneNote={t('doneNote')}
    />
  );
}

function toJobOutput(output: DataOutput): RawJobOutput {
  return {
    name: output.name,
    blob: new Blob([output.bytes], { type: output.mime }),
  };
}
