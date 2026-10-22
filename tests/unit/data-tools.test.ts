import { describe, expect, it } from 'vitest';
import { convertBase64 } from '@/tools/data/base64';
import { bijoyToUnicode } from '@/tools/data/bijoy';
import { changeCase } from '@/tools/data/case';
import {
  csvToJson,
  detectDelimiter,
  jsonToCsv,
  parseCsv,
  type CsvToJsonOptions,
} from '@/tools/data/csv';
import { hashBytes } from '@/tools/data/hash';
import { formatJson } from '@/tools/data/json-format';
import {
  DEFAULT_PASSWORD_OPTIONS,
  generatePasswords,
  passwordEntropy,
} from '@/tools/data/password';
import { qrMatrix } from '@/tools/data/qr';
import { createZip, inspectZip, safeOutputName, unzipArchive, ZIP_LIMITS } from '@/tools/data/zip';
import { encodeUtf8 } from '@/tools/data/bytes';
import { ToolError } from '@/tools/tool-error';

const encoder = new TextEncoder();

describe('CSV parsing and conversion', () => {
  it('parses quotes, escaped quotes, embedded newlines and CRLF', () => {
    const rows = parseCsv('name,bio\r\n"Rahim, Md","line 1\nline ""2"""\r\n');
    expect(rows).toEqual([
      ['name', 'bio'],
      ['Rahim, Md', 'line 1\nline "2"'],
    ]);
  });

  it('detects tab and semicolon delimiters', () => {
    expect(detectDelimiter('a\tb\tc\n1\t2\t3')).toBe('\t');
    expect(detectDelimiter('a;b;c\n1;2;3')).toBe(';');
  });

  it('rejects an unterminated quoted field', () => {
    expect(() => parseCsv('a,b\n"open,2')).toThrowError(ToolError);
  });

  it('turns a header row into typed JSON without losing leading zeroes', () => {
    const options: CsvToJsonOptions = {
      delimiter: 'auto',
      headerRow: true,
      detectTypes: true,
    };
    const json = csvToJson(
      'name,age,active,zip,note\nRahim,42,true,00123,\n"Karim, Md",7,false,1207,"hello"\n',
      options,
    );
    expect(JSON.parse(json)).toEqual([
      { name: 'Rahim', age: 42, active: true, zip: '00123', note: '' },
      { name: 'Karim, Md', age: 7, active: false, zip: 1207, note: 'hello' },
    ]);
  });

  it('uses generated column names when there is no header', () => {
    const json = csvToJson('A,1\nB,2\n', {
      delimiter: ',',
      headerRow: false,
      detectTypes: false,
    });
    expect(JSON.parse(json)).toEqual([
      { column_1: 'A', column_2: '1' },
      { column_1: 'B', column_2: '2' },
    ]);
  });

  it('deduplicates header names and pads short rows', () => {
    const json = csvToJson('a,a\n1\n', {
      delimiter: ',',
      headerRow: true,
      detectTypes: false,
    });
    expect(JSON.parse(json)).toEqual([{ a: '1', a_2: '' }]);
  });

  it('converts JSON objects, arrays and nested values to CSV', () => {
    const csv = jsonToCsv(
      JSON.stringify([
        { name: 'Rahim', tags: ['a', 'b'] },
        { name: 'Karim', age: 9, note: 'a, b' },
      ]),
      { delimiter: ',', headerRow: true },
    );
    expect(csv).toBe('name,tags,age,note\nRahim,"[""a"",""b""]",,\nKarim,,9,"a, b"\n');
  });

  it('reports invalid JSON and empty arrays', () => {
    expect(() => jsonToCsv('{')).toThrowError(ToolError);
    try {
      jsonToCsv('{');
    } catch (error) {
      expect(error).toBeInstanceOf(ToolError);
      if (error instanceof ToolError) expect(error.code).toBe('invalidJson');
    }
    expect(() => jsonToCsv('[]')).toThrowError(ToolError);
  });
});

describe('Base64', () => {
  it('round-trips Bengali and emoji text', () => {
    const source = 'বাংলা ভাষা — 你好 👋';
    const encoded = convertBase64(source, { direction: 'encode', urlSafe: false });
    expect(convertBase64(encoded, { direction: 'decode', urlSafe: false })).toBe(source);
  });

  it('supports URL-safe output without padding', () => {
    const encoded = convertBase64('a?b/c', { direction: 'encode', urlSafe: true });
    expect(encoded).not.toMatch(/[+/=]/);
    expect(convertBase64(encoded, { direction: 'decode', urlSafe: true })).toBe('a?b/c');
  });

  it('rejects broken Base64', () => {
    expect(() => convertBase64('!!!!', { direction: 'decode', urlSafe: false })).toThrowError(
      ToolError,
    );
  });

  it('strips a data URL prefix', () => {
    expect(
      convertBase64('data:text/plain;base64,SGVsbG8=', {
        direction: 'decode',
        urlSafe: false,
      }),
    ).toBe('Hello');
  });
});

describe('JSON formatting', () => {
  it('pretty prints and sorts keys recursively', () => {
    const output = formatJson('{"b":2,"a":{"d":4,"c":3}}', {
      mode: 'pretty',
      indent: 2,
      sortKeys: true,
    });
    expect(output).toBe('{\n  "a": {\n    "c": 3,\n    "d": 4\n  },\n  "b": 2\n}\n');
  });

  it('minifies without a trailing newline', () => {
    expect(formatJson(' { "a" : [1, 2] } ', { mode: 'minify', indent: 2, sortKeys: false })).toBe(
      '{"a":[1,2]}',
    );
  });

  it('locates a syntax error on the correct line', () => {
    const text = '{\n  "a": 1,\n  "b": ,\n}';
    try {
      formatJson(text, { mode: 'pretty', indent: 2, sortKeys: false });
      expect.unreachable('Expected invalid JSON');
    } catch (error) {
      expect(error).toBeInstanceOf(ToolError);
      if (error instanceof ToolError) {
        expect(error.code).toBe('invalidJson');
        expect(error.message).toContain('line 3');
      }
    }
  });
});

describe('case conversion', () => {
  const source = 'hello world-testAPI';

  it.each([
    ['upper', 'HELLO WORLD-TESTAPI'],
    ['lower', 'hello world-testapi'],
    ['title', 'Hello World-Testapi'],
    ['snake', 'hello_world_test_api'],
    ['kebab', 'hello-world-test-api'],
    ['constant', 'HELLO_WORLD_TEST_API'],
    ['camel', 'helloWorldTestApi'],
    ['pascal', 'HelloWorldTestApi'],
  ] as const)('converts %s', (mode, expected) => {
    expect(changeCase(source, { mode })).toBe(expected);
  });

  it('applies sentence case after English and Bengali punctuation', () => {
    expect(changeCase('hello. world! তুমি কেমন আছো? ভালো।', { mode: 'sentence' })).toBe(
      'Hello. World! তুমি কেমন আছো? ভালো।',
    );
  });

  it('does not split Bengali words', () => {
    expect(changeCase('বাংলা ভাষা', { mode: 'title' })).toBe('বাংলা ভাষা');
  });
});

describe('password generator', () => {
  it('builds the requested length and includes every selected class', () => {
    let counter = 0;
    const random = (values: Uint32Array) => {
      values[0] = counter;
      counter += 7;
      return values;
    };
    const [password] = generatePasswords(
      { ...DEFAULT_PASSWORD_OPTIONS, length: 32, count: 1 },
      random,
    );
    expect(password).toHaveLength(32);
    expect(password).toMatch(/[a-z]/);
    expect(password).toMatch(/[A-Z]/);
    expect(password).toMatch(/[0-9]/);
    expect(password).toMatch(/[^A-Za-z0-9]/);
  });

  it('excludes ambiguous characters when asked', () => {
    const values = generatePasswords(
      { ...DEFAULT_PASSWORD_OPTIONS, length: 64, excludeAmbiguous: true, count: 5 },
      (array) => {
        array.fill(0x9e37_79b9);
        return array;
      },
    );
    for (const password of values) expect(password).not.toMatch(/[Il1O0o]/);
  });

  it('rejects impossible lengths and empty character sets', () => {
    expect(() => generatePasswords({ ...DEFAULT_PASSWORD_OPTIONS, length: 3 })).toThrowError(
      ToolError,
    );
    expect(() =>
      generatePasswords({
        ...DEFAULT_PASSWORD_OPTIONS,
        lower: false,
        upper: false,
        numbers: false,
        symbols: false,
      }),
    ).toThrowError(ToolError);
  });

  it('estimates entropy from the selected pool', () => {
    expect(passwordEntropy(DEFAULT_PASSWORD_OPTIONS)).toBeGreaterThan(100);
  });
});

describe('hashes', () => {
  it('matches published SHA vectors', async () => {
    expect(await hashBytes(encoder.encode('abc'), 'SHA-256')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
    expect(await hashBytes(encoder.encode('abc'), 'SHA-384')).toBe(
      'cb00753f45a35e8bb5a03d699ac65007272c32ab0eded1631a8b605a43ff5bed8086072ba1e7cc2358baeca134c825a7',
    );
    expect(await hashBytes(encoder.encode('abc'), 'SHA-512')).toBe(
      'ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f',
    );
  });

  it('hashes UTF-8 text, not UTF-16 code units', async () => {
    expect(await hashBytes(encodeUtf8('বাংলা'), 'SHA-256')).toBe(
      await hashBytes(new Uint8Array(Buffer.from('বাংলা', 'utf8')), 'SHA-256'),
    );
  });
});

describe('ZIP', () => {
  it('creates, inspects and extracts an archive', () => {
    const zip = createZip([
      { name: 'hello.txt', bytes: encodeUtf8('Hello, world') },
      { name: 'নোট.txt', bytes: encodeUtf8('বাংলা নোট') },
    ]);
    const entries = inspectZip(zip);
    expect(entries.map((entry) => entry.path)).toEqual(['hello.txt', 'নোট.txt']);

    const files = unzipArchive(zip);
    expect(files.map((entry) => entry.outputName)).toEqual(['hello.txt', 'নোট.txt']);
    expect(new TextDecoder().decode(files[0]?.bytes)).toBe('Hello, world');
  });

  it('sanitizes unsafe paths and duplicate names', () => {
    expect(safeOutputName('../../etc/passwd')).toBe('etc-passwd');
    expect(safeOutputName('folder\\file.txt')).toBe('folder-file.txt');
    expect(safeOutputName('\u0000')).toBe('file');

    const zip = createZip([
      { name: 'same.txt', bytes: encodeUtf8('one') },
      { name: 'same.txt', bytes: encodeUtf8('two') },
    ]);
    expect(inspectZip(zip).map((entry) => entry.path)).toEqual(['same.txt', 'same-2.txt']);
  });

  it('rejects empty archives and oversized input lists', () => {
    expect(() => createZip([])).toThrowError(ToolError);
    expect(() =>
      createZip(
        Array.from({ length: ZIP_LIMITS.maxFiles + 1 }, (_, index) => ({
          name: `${index}.txt`,
          bytes: encodeUtf8('x'),
        })),
      ),
    ).toThrowError(ToolError);
  });
});

describe('QR', () => {
  it('produces a square module matrix and grows for longer text', () => {
    const short = qrMatrix('https://example.com', 'M');
    const long = qrMatrix(`https://example.com/${'x'.repeat(200)}`, 'M');
    expect(short.size).toBeGreaterThan(20);
    expect(short.modules).toHaveLength(short.size * short.size);
    expect(long.size).toBeGreaterThan(short.size);
  });

  it('rejects empty content', () => {
    expect(() => qrMatrix('   ')).toThrowError(ToolError);
  });
});

describe('Bijoy to Unicode', () => {
  it.each([
    ['Avgvi', 'আমার'],
    ['†mvbvi', 'সোনার'],
    ['evsjv', 'বাংলা'],
    ['Avwg', 'আমি'],
    ['fvlv', 'ভাষা'],
    ['Zzwg', 'তুমি'],
    ['†Zvgvi', 'তোমার'],
    ['Avgiv', 'আমরা'],
    ['gvbyl', 'মানুষ'],
    ['fv‡jv', 'ভালো'],
    ['wkÿv', 'শিক্ষা'],
    ['¯^vaxb', 'স্বাধীন'],
    ['evsjv‡`k', 'বাংলাদেশ'],
    ['KvR', 'কাজ'],
    ['mgq', '\u09b8\u09ae\u09df'],
    ['cvwb', 'পানি'],
    ['eB', 'বই'],
    ['Ni', 'ঘর'],
    ['†`k', 'দেশ'],
    ['ivZ', 'রাত'],
    ['w`b', 'দিন'],
    ['eQi', 'বছর'],
    ['gv', 'মা'],
    ['evev', 'বাবা'],
    ['fvB', 'ভাই'],
    ['†evb', 'বোন'],
    ['Lvjv', 'খালা'],
    ['PvPv', 'চাচা'],
    ['`v`v', 'দাদা'],
    ['bvbx', 'নানী'],
    ['`ya', 'দুধ'],
    ['gvQ', 'মাছ'],
    ['Miy', 'গরু'],
    ['QvMj', 'ছাগল'],
    ['evMvb', 'বাগান'],
    ['dyj', 'ফুল'],
    ['dj', 'ফল'],
    ['Rj', 'জল'],
    ['evZvm', 'বাতাস'],
    ['AvKvk', 'আকাশ'],
    ['kni', 'শহর'],
    ['gvwU', 'মাটি'],
    ['cvwL', 'পাখি'],
    ['iO', 'রঙ'],
    ['†PvL', 'চোখ'],
    ['nvZ', 'হাত'],
    ['cv', 'পা'],
    ['gyL', 'মুখ'],
    ['bvK', 'নাক'],
    ['Kvb', 'কান'],
    ['Mvb', 'গান'],
    ['Pv', 'চা'],
    ['`ywU', 'দুটি'],
    ['GKwU', 'একটি'],
    ['`yB', 'দুই'],
    ['wZb', 'তিন'],
    ['Kg©KZ©vi', 'কর্মকর্তার'],
    ['we¯ÍvwiZ', 'বিস্তারিত'],
    ['Nyi‡Z', 'ঘুরতে'],
    ['†Kb', 'কেন'],
    ['AvgvK‡', 'আমাকে'],
    ['cÖkœ', 'প্রশ্ন'],
    ['cÖwZ', 'প্রতি'],
    ['m¤úK©', 'সম্পর্ক'],
    ['Abyev`', 'অনুবাদ'],
    ['cÖwZôv', 'প্রতিষ্ঠা'],
    ['A_©', 'অর্থ'],
    ['we`¨vjq', 'বিদ্যাল\u09df'],
    ['†Q‡j', 'ছেলে'],
    ['†`Lv', 'দেখা'],
    ['†evSv', 'বোঝা'],
    ['‡gvU', 'মোট'],
    ['kã', 'শব্দ'],
  ])('converts %s', (bijoy, unicode) => {
    expect(bijoyToUnicode(bijoy)).toBe(unicode);
  });

  it('rejects empty input', () => {
    expect(() => bijoyToUnicode('   ')).toThrowError(ToolError);
  });
});
