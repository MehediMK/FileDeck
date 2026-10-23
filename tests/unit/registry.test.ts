import { describe, expect, it } from 'vitest';
import {
  countToolsByGroup,
  getPopularTools,
  getReadyTools,
  getTool,
  relatedTools,
  tools,
  type ToolGroup,
} from '@/tools/registry';

const groups: ToolGroup[] = ['pdf', 'image', 'write', 'file'];

describe('tool registry', () => {
  it('has unique slugs', () => {
    const slugs = tools.map((tool) => tool.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it('has bilingual copy and a usable SEO fallback for every tool', () => {
    for (const tool of tools) {
      for (const locale of ['en', 'bn'] as const) {
        expect(tool.name[locale].trim(), `${tool.slug} name ${locale}`).not.toBe('');
        expect(tool.blurb[locale].trim(), `${tool.slug} blurb ${locale}`).not.toBe('');
        expect(tool.seo.title[locale].trim(), `${tool.slug} seo title ${locale}`).not.toBe('');
        expect(
          tool.seo.description[locale].trim(),
          `${tool.slug} seo description ${locale}`,
        ).not.toBe('');
      }
    }
  });

  it('only marks implemented tools ready and gives them a component', () => {
    for (const tool of tools) {
      if (tool.status === 'ready') {
        expect(tool.componentKey, `${tool.slug} needs a component key`).toBeDefined();
      } else {
        expect(tool.componentKey, `${tool.slug} is planned but has a component`).toBeUndefined();
      }
    }
  });

  it('has one ready tool for each delivered phase', () => {
    const ready = getReadyTools();
    expect(ready.length).toBeGreaterThan(0);
    for (const phase of [2, 3, 4, 6] as const) {
      expect(
        ready.some((tool) => tool.phase === phase),
        `phase ${phase} has a ready tool`,
      ).toBe(true);
    }
    expect(getTool('word-count')?.status).toBe('ready');
  });

  it('fills all four catalogue groups', () => {
    const counts = countToolsByGroup();
    for (const group of groups) {
      expect(counts[group], `${group} group is empty`).toBeGreaterThan(0);
    }
    expect(Object.values(counts).reduce((sum, count) => sum + count, 0)).toBe(tools.length);
  });

  it('ships the 23 Tier 3 AI tools with the shared client', () => {
    const aiTools = tools.filter((tool) => tool.runsOn === 'ai-server');
    expect(aiTools).toHaveLength(23);
    expect(
      aiTools.every(
        (tool) => tool.status === 'ready' && tool.phase === 6 && tool.componentKey === 'ai-tool',
      ),
    ).toBe(true);
  });

  it('returns a small related list from the same group', () => {
    const wordCount = getTool('word-count');
    expect(wordCount).toBeDefined();
    if (!wordCount) return;

    const related = relatedTools(wordCount);
    expect(related.length).toBeLessThanOrEqual(3);
    expect(related.every((tool) => tool.group === wordCount.group)).toBe(true);
    expect(related.some((tool) => tool.slug === wordCount.slug)).toBe(false);
  });

  it('marks the word counter as popular', () => {
    expect(getPopularTools().some((tool) => tool.slug === 'word-count')).toBe(true);
  });
});
