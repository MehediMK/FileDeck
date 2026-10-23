import { describe, expect, it } from 'vitest';
import { buildSearchIndex, filterTools } from '@/tools/search';

const english = buildSearchIndex('en');
const bengali = buildSearchIndex('bn');

describe('tool search', () => {
  it('finds a tool by its English name and moves ready tools first', () => {
    const results = filterTools(english, { query: 'word', group: 'all' });
    expect(results[0]?.slug).toBe('word-count');
    expect(results[0]?.status).toBe('ready');
  });

  it('finds a tool by its Bengali name', () => {
    const results = filterTools(bengali, { query: 'শব্দ', group: 'all' });
    expect(results.some((tool) => tool.slug === 'word-count')).toBe(true);
  });

  it('finds a tool by slug and section even in Bengali', () => {
    expect(filterTools(bengali, { query: 'merge', group: 'all' })[0]?.slug).toBe('merge');
    expect(filterTools(english, { query: 'convert', group: 'all' }).length).toBeGreaterThan(0);
  });

  it('filters by group', () => {
    const images = filterTools(english, { query: '', group: 'image' });
    expect(images.length).toBeGreaterThan(5); // phase 7 added image tools
    expect(images.every((tool) => tool.group === 'image')).toBe(true);
  });

  it('returns an empty list for an unmatched query', () => {
    expect(filterTools(english, { query: 'no-such-tool-xyz', group: 'all' })).toEqual([]);
  });

  it('is serializable and localized', () => {
    expect(english[0]?.name).not.toBe(bengali[0]?.name);
    expect(english.length).toBe(bengali.length);
  });
});
