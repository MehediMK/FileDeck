import { analyzeText } from '../tools/word-count/logic';
import type { WordCountRequest, WordCountResponse } from '../tools/word-count/protocol';

type WorkerScope = {
  onmessage: ((event: MessageEvent<WordCountRequest>) => void) | null;
  postMessage: (message: WordCountResponse) => void;
};

const scope = self as unknown as WorkerScope;

scope.onmessage = (event) => {
  if (event.data.type !== 'word-count') return;

  try {
    scope.postMessage({ type: 'progress', value: 0.35 });
    const result = analyzeText(event.data.text);
    scope.postMessage({ type: 'progress', value: 1 });
    scope.postMessage({ type: 'result', result });
  } catch {
    scope.postMessage({ type: 'error', message: 'word-count-failed' });
  }
};
