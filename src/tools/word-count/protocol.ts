import type { WordCountResult } from './logic';

export type WordCountRequest = {
  type: 'word-count';
  text: string;
};

export type WordCountResponse =
  | { type: 'progress'; value: number }
  | { type: 'result'; result: WordCountResult }
  | { type: 'error'; message: string };
