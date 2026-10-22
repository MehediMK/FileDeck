/** Strict JSON parser with line/column errors, kept small and dependency-free. */
export class JsonSyntaxError extends Error {
  readonly line: number;
  readonly column: number;

  constructor(message: string, line: number, column: number) {
    super(message);
    this.name = 'JsonSyntaxError';
    this.line = line;
    this.column = column;
  }
}

export function parseJson(text: string): unknown {
  return new Parser(text).parse();
}

class Parser {
  private index = 0;
  private depth = 0;

  constructor(private readonly text: string) {}

  parse(): unknown {
    this.skipWhitespace();
    if (this.index >= this.text.length) this.fail('Expected a JSON value');
    const value = this.parseValue();
    this.skipWhitespace();
    if (this.index < this.text.length) this.fail('Unexpected text after the JSON value');
    return value;
  }

  private parseValue(): unknown {
    if (this.depth > 256) this.fail('JSON is nested too deeply');
    const char = this.text[this.index];
    if (char === '{') return this.parseObject();
    if (char === '[') return this.parseArray();
    if (char === '"') return this.parseString();
    if (char === 't') return this.parseLiteral('true', true);
    if (char === 'f') return this.parseLiteral('false', false);
    if (char === 'n') return this.parseLiteral('null', null);
    if (char === '-' || (char !== undefined && char >= '0' && char <= '9')) {
      return this.parseNumber();
    }
    this.fail('Expected a JSON value');
  }

  private parseObject(): Record<string, unknown> {
    this.depth += 1;
    this.index += 1;
    const output: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
    this.skipWhitespace();
    if (this.text[this.index] === '}') {
      this.index += 1;
      this.depth -= 1;
      return output;
    }

    while (true) {
      this.skipWhitespace();
      if (this.text[this.index] !== '"') this.fail('Expected a quoted object key');
      const key = this.parseString();
      this.skipWhitespace();
      if (this.text[this.index] !== ':') this.fail('Expected a colon after the object key');
      this.index += 1;
      this.skipWhitespace();
      output[key] = this.parseValue();
      this.skipWhitespace();
      const char = this.text[this.index];
      if (char === '}') {
        this.index += 1;
        break;
      }
      if (char !== ',') this.fail('Expected a comma or closing brace');
      this.index += 1;
    }

    this.depth -= 1;
    return output;
  }

  private parseArray(): unknown[] {
    this.depth += 1;
    this.index += 1;
    const output: unknown[] = [];
    this.skipWhitespace();
    if (this.text[this.index] === ']') {
      this.index += 1;
      this.depth -= 1;
      return output;
    }

    while (true) {
      this.skipWhitespace();
      output.push(this.parseValue());
      this.skipWhitespace();
      const char = this.text[this.index];
      if (char === ']') {
        this.index += 1;
        break;
      }
      if (char !== ',') this.fail('Expected a comma or closing bracket');
      this.index += 1;
    }

    this.depth -= 1;
    return output;
  }

  private parseString(): string {
    const start = this.index;
    this.index += 1;
    let escaped = false;
    while (this.index < this.text.length) {
      const char = this.text[this.index];
      if (char === '"' && !escaped) {
        this.index += 1;
        try {
          return JSON.parse(this.text.slice(start, this.index)) as string;
        } catch {
          this.fail('Invalid string escape');
        }
      }
      if (char === '\\' && !escaped) {
        escaped = true;
        this.index += 1;
        continue;
      }
      if (char !== undefined && char < ' ' && !escaped) this.fail('Control character in string');
      escaped = false;
      this.index += 1;
    }
    this.fail('Unterminated string');
  }

  private parseNumber(): number {
    const match = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/.exec(this.text.slice(this.index));
    if (!match?.[0]) this.fail('Invalid number');
    this.index += match[0].length;
    const value = Number(match[0]);
    if (!Number.isFinite(value)) this.fail('Number is too large');
    return value;
  }

  private parseLiteral<T>(word: string, value: T): T {
    if (this.text.slice(this.index, this.index + word.length) !== word) {
      this.fail(`Expected ${word}`);
    }
    this.index += word.length;
    return value;
  }

  private skipWhitespace(): void {
    while (this.index < this.text.length) {
      const char = this.text[this.index];
      if (char === ' ' || char === '\t' || char === '\n' || char === '\r') this.index += 1;
      else break;
    }
  }

  private fail(message: string): never {
    const before = this.text.slice(0, this.index);
    const lines = before.split(/\r\n|\r|\n/);
    const line = lines.length;
    const column = (lines[lines.length - 1]?.length ?? 0) + 1;
    throw new JsonSyntaxError(message, line, column);
  }
}
