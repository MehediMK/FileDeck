import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import en from '@/messages/en.json';
import bn from '@/messages/bn.json';

type Messages = { [key: string]: string | Messages };

function flatten(messages: Messages, prefix = ''): Map<string, string> {
  const flat = new Map<string, string>();
  for (const [key, value] of Object.entries(messages)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof value === 'string') {
      flat.set(path, value);
    } else {
      for (const [childPath, childValue] of flatten(value, path)) {
        flat.set(childPath, childValue);
      }
    }
  }
  return flat;
}

const english = flatten(en as Messages);
const bengali = flatten(bn as Messages);

describe('locale files', () => {
  it('have exactly the same message keys', () => {
    expect([...bengali.keys()].sort()).toEqual([...english.keys()].sort());
  });

  it('have no empty messages', () => {
    for (const [locale, messages] of [
      ['en', english],
      ['bn', bengali],
    ] as const) {
      for (const [key, value] of messages) {
        expect(value.trim(), `${locale}: ${key} is empty`).not.toBe('');
      }
    }
  });

  it('do not reuse English copy for Bengali-only keys', () => {
    // Language names are shown in their own script, and the email field uses a
    // format example, not prose.
    const languageNames = [
      'AiTools.targetLanguages.bn',
      'AiTools.targetLanguages.en',
      'AiTools.targetLanguages.hi',
      'AiTools.targetLanguages.ar',
      'AiTools.targetLanguages.es',
      'AiTools.targetLanguages.fr',
      'AiTools.targetLanguages.de',
      'AiTools.targetLanguages.zh',
      'AiTools.targetLanguages.ja',
    ];
    const allowedIdentical = new Set([
      'Chrome.english',
      'Chrome.bengali',
      'Contact.form.emailPlaceholder',
      ...languageNames,
    ]);

    for (const [key, value] of bengali) {
      if (allowedIdentical.has(key)) continue;
      expect(value, `bn: ${key} still contains English copy`).not.toBe(english.get(key));
    }
  });

  it('contains Bengali script in Bengali messages', () => {
    const bengaliScript = /[\u0980-\u09FF]/;
    const nonProse = new Set([
      'Chrome.english',
      'Contact.form.emailPlaceholder',
      'AiTools.targetLanguages.bn',
      'AiTools.targetLanguages.en',
      'AiTools.targetLanguages.hi',
      'AiTools.targetLanguages.ar',
      'AiTools.targetLanguages.es',
      'AiTools.targetLanguages.fr',
      'AiTools.targetLanguages.de',
      'AiTools.targetLanguages.zh',
      'AiTools.targetLanguages.ja',
    ]);
    for (const [key, value] of bengali) {
      if (nonProse.has(key)) continue;
      expect(bengaliScript.test(value), `bn: ${key} has no Bengali script`).toBe(true);
    }
  });

  it('ships both locales', () => {
    const requestConfig = readFileSync(join(process.cwd(), 'src/i18n/routing.ts'), 'utf8');
    expect(requestConfig).toContain("locales: ['en', 'bn']");
  });
});
