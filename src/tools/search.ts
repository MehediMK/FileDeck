import {
  tools,
  type Locale,
  type ToolGroup,
  type ToolRunsOn,
  type ToolSection,
  type ToolStatus,
} from './registry';

export type SearchableTool = {
  slug: string;
  group: ToolGroup;
  section: ToolSection;
  name: string;
  blurb: string;
  status: ToolStatus;
  phase: number;
  runsOn: ToolRunsOn;
  popular: boolean;
};

export type ToolGroupFilter = ToolGroup | 'all';

/** Serializable index used by the header search and the catalogue. */
export function buildSearchIndex(locale: Locale): SearchableTool[] {
  return tools.map((tool) => ({
    slug: tool.slug,
    group: tool.group,
    section: tool.section,
    name: tool.name[locale],
    blurb: tool.blurb[locale],
    status: tool.status,
    phase: tool.phase,
    runsOn: tool.runsOn,
    popular: Boolean(tool.popular),
  }));
}

/**
 * Case-insensitive match over the localized name, blurb, slug and section.
 * The slug means English terms still find tools in the Bengali catalogue.
 */
export function filterTools(
  index: readonly SearchableTool[],
  { query, group }: { query: string; group: ToolGroupFilter },
): SearchableTool[] {
  const needle = query.trim().toLowerCase();

  return index
    .filter((tool) => group === 'all' || tool.group === group)
    .filter((tool) => {
      if (!needle) return true;
      return [tool.name, tool.blurb, tool.slug, tool.section, tool.runsOn].some((value) =>
        value.toLowerCase().includes(needle),
      );
    })
    .sort((a, b) => {
      const score = searchScore(b, needle) - searchScore(a, needle);
      if (score !== 0) return score;
      if (a.status !== b.status) return a.status === 'ready' ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
}

function searchScore(tool: SearchableTool, needle: string): number {
  if (!needle) return 0;
  const name = tool.name.toLowerCase();
  const slug = tool.slug.toLowerCase();
  if (name === needle || slug === needle) return 100;
  if (name.startsWith(needle)) return 80;
  if (name.includes(needle)) return 60;
  if (slug.includes(needle)) return 50;
  if (tool.section.toLowerCase().includes(needle)) return 30;
  if (tool.blurb.toLowerCase().includes(needle)) return 20;
  if (tool.runsOn.toLowerCase().includes(needle)) return 10;
  return 0;
}
