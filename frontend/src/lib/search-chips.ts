import { api } from "@/lib/api";
import { getCategories, type CategoryItem } from "@/lib/categories";

// The backend CMS whitelist (cms/models.py, cms/serializers.py) does not include
// "search_chips". Until it does, the config is namespaced inside an allowed key.
// Migration: set CHIPS_HOST_KEY = "search_chips" and drop the namespace once the
// backend adds the key. Nothing else changes.
export const CHIPS_HOST_KEY = "header";
export const CHIPS_NAMESPACE = "search_chips";

export interface SearchChip {
  slug: string;
  label: string;
}

export interface ChipConfigItem {
  category_id: string;
  label?: string;
}

/** Reads the raw { items } config, or null when absent/unreachable. */
export async function fetchChipConfig(): Promise<{ items: ChipConfigItem[] } | null> {
  try {
    const res = await api.get(`/api/site-content/${CHIPS_HOST_KEY}/`);
    const data = res.data as Record<string, unknown> | null;
    const content = (data?.[CHIPS_HOST_KEY] ?? data) as Record<string, unknown> | null;
    const cfg = content?.[CHIPS_NAMESPACE] as { items?: unknown } | undefined;
    if (!cfg || !Array.isArray(cfg.items)) return null;
    return { items: cfg.items as ChipConfigItem[] };
  } catch {
    return null;
  }
}

/**
 * Resolves the curated chips to real categories, dropping ids that no longer exist.
 * Falls back to the first six top-level categories when nothing is curated.
 */
export async function getSearchChips(): Promise<SearchChip[]> {
  const [cfg, categories] = await Promise.all([
    fetchChipConfig(),
    getCategories().catch(() => [] as CategoryItem[]),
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
