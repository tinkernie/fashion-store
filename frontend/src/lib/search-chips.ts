import { api } from "@/lib/api";
import { getCategories, type CategoryItem } from "@/lib/categories";

// Native CMS key (backend cms/models.py ALLOWED_KEYS). Older installs stored
// the config inside the "header" key; reads fall back to that until re-saved.
export const CHIPS_HOST_KEY = "search_chips";
const LEGACY_HOST_KEY = "header";
const LEGACY_NAMESPACE = "search_chips";

export interface SearchChip {
  slug: string;
  label: string;
}

export interface ChipConfigItem {
  category_id: string;
  label?: string;
}

function parseItems(data: unknown): { items: ChipConfigItem[] } | null {
  const content = data && typeof data === "object" ? (data as Record<string, unknown>) : null;
  const cfg = content?.items && typeof content.items === "object" ? (content as { items?: unknown }) : null;
  if (!cfg || !Array.isArray(cfg.items)) return null;
  return { items: cfg.items as ChipConfigItem[] };
}

/** Reads the raw { items } config, or null when absent/unreachable. */
export async function fetchChipConfig(): Promise<{ items: ChipConfigItem[] } | null> {
  try {
    const res = await api.get(`/api/site-content/${CHIPS_HOST_KEY}/`);
    const data = res.data as Record<string, unknown> | null;
    const native = parseItems(data?.[CHIPS_HOST_KEY] ?? data);
    if (native) return native;
  } catch {
    // fall through to legacy lookup
  }

  try {
    const res = await api.get(`/api/site-content/${LEGACY_HOST_KEY}/`);
    const data = res.data as Record<string, unknown> | null;
    const content = (data?.[LEGACY_HOST_KEY] ?? data) as Record<string, unknown> | null;
    return parseItems(content?.[LEGACY_NAMESPACE]);
  } catch {
    return null;
  }
}

/**
 * Resolves the curated chips to real categories, dropping ids that no longer exist.
 * Falls back to the first six top-level categories when nothing is curated.
 */
export async function getSearchChips(preloadedCategories?: CategoryItem[]): Promise<SearchChip[]> {
  const [cfg, categories] = await Promise.all([
    fetchChipConfig(),
    preloadedCategories
      ? Promise.resolve(preloadedCategories)
      : getCategories().catch(() => [] as CategoryItem[]),
  ]);

  const byId = new Map(categories.map((c) => [String(c.id), c]));
  const items = cfg?.items ?? [];

  const resolved = items
    .map((it) => {
      const cat = byId.get(String(it.category_id));
      if (!cat) return null; // category deleted: drop silently
      return { slug: cat.slug, label: (it.label || cat.name || "").trim() };
    })
    .filter((c): c is SearchChip => Boolean(c?.slug && c?.label));

  if (resolved.length > 0) return resolved;

  return categories
    .filter((c) => !c.parent_id)
    .slice(0, 6)
    .map((c) => ({ slug: c.slug, label: c.name }));
}
