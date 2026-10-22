'use client';

import dynamic from 'next/dynamic';
import type { ToolComponentKey } from '@/tools/registry';
import { ToolLoading } from './tool-loading';

const WordCountTool = dynamic(
  () => import('./word-count-tool').then((module) => module.WordCountTool),
  { ssr: false, loading: () => <ToolLoading /> },
);

/** Maps serializable registry keys to lazy client bundles. */
export function ToolLoader({ componentKey }: { componentKey: ToolComponentKey }) {
  switch (componentKey) {
    case 'word-count':
      return <WordCountTool />;
  }
}
