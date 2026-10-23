/** Line-level diff used by the PDF compare tool (bounded, deterministic). */

export type DiffLineType = 'same' | 'removed' | 'added';
export type DiffLine = { type: DiffLineType; text: string };

const MAX_DIFF_PAIR = 1500;

export function splitLines(text: string): string[] {
  return text.replace(/\r\n?/g, '\n').split('\n');
}

/** LCS-based line diff with a size cap; oversized inputs degrade gracefully. */
export function diffLines(before: string[], after: string[]): DiffLine[] {
  // Trim the common edges first so the DP matrix stays small.
  let start = 0;
  while (start < before.length && start < after.length && before[start] === after[start]) {
    start += 1;
  }
  let endBefore = before.length;
  let endAfter = after.length;
  while (endBefore > start && endAfter > start && before[endBefore - 1] === after[endAfter - 1]) {
    endBefore -= 1;
    endAfter -= 1;
  }

  const prefix = before.slice(0, start).map((text) => ({ type: 'same' as const, text }));
  const suffix = before.slice(endBefore).map((text) => ({ type: 'same' as const, text }));
  const midBefore = before.slice(start, endBefore);
  const midAfter = after.slice(start, endAfter);

  if (midBefore.length === 0) {
    return [...prefix, ...midAfter.map((text) => ({ type: 'added' as const, text })), ...suffix];
  }
  if (midAfter.length === 0) {
    return [...prefix, ...midBefore.map((text) => ({ type: 'removed' as const, text })), ...suffix];
  }

  if (midBefore.length > MAX_DIFF_PAIR || midAfter.length > MAX_DIFF_PAIR) {
    return [
      ...prefix,
      ...midBefore.map((text) => ({ type: 'removed' as const, text })),
      ...midAfter.map((text) => ({ type: 'added' as const, text })),
      ...suffix,
    ];
  }

  const rows = midBefore.length;
  const columns = midAfter.length;
  const table = new Uint32Array((rows + 1) * (columns + 1));
  const width = columns + 1;
  for (let row = rows - 1; row >= 0; row -= 1) {
    for (let column = columns - 1; column >= 0; column -= 1) {
      const same = midBefore[row] === midAfter[column];
      table[row * width + column] = same
        ? (table[(row + 1) * width + column + 1] ?? 0) + 1
        : Math.max(table[(row + 1) * width + column] ?? 0, table[row * width + column + 1] ?? 0);
    }
  }

  const middle: DiffLine[] = [];
  let row = 0;
  let column = 0;
  while (row < rows && column < columns) {
    if (midBefore[row] === midAfter[column]) {
      middle.push({ type: 'same', text: midBefore[row] ?? '' });
      row += 1;
      column += 1;
      continue;
    }
    const skipBefore = table[(row + 1) * width + column] ?? 0;
    const skipAfter = table[row * width + column + 1] ?? 0;
    if (skipAfter >= skipBefore) {
      middle.push({ type: 'added', text: midAfter[column] ?? '' });
      column += 1;
    } else {
      middle.push({ type: 'removed', text: midBefore[row] ?? '' });
      row += 1;
    }
  }
  while (row < rows) {
    middle.push({ type: 'removed', text: midBefore[row] ?? '' });
    row += 1;
  }
  while (column < columns) {
    middle.push({ type: 'added', text: midAfter[column] ?? '' });
    column += 1;
  }

  return [...prefix, ...middle, ...suffix];
}

export type DiffSummary = { same: number; added: number; removed: number };

export function summarizeDiff(diff: DiffLine[]): DiffSummary {
  const summary: DiffSummary = { same: 0, added: 0, removed: 0 };
  for (const line of diff) {
    summary[line.type] += 1;
  }
  return summary;
}

export function formatDiffReport(nameA: string, nameB: string, diff: DiffLine[]): string {
  const summary = summarizeDiff(diff);
  const head = [
    `A: ${nameA}`,
    `B: ${nameB}`,
    `unchanged lines: ${summary.same}`,
    `A only: ${summary.removed}`,
    `B only: ${summary.added}`,
    '',
  ];
  const body = diff
    .map((line) =>
      line.type === 'same'
        ? `  ${line.text}`
        : line.type === 'added'
          ? `+ ${line.text}`
          : `- ${line.text}`,
    )
    .join('\n');
  return `${head.join('\n')}${body}\n`;
}
