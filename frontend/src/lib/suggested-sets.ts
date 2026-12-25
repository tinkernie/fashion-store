// Stored under the existing CMS `homepage` key; backend ALLOWED_KEYS has no dedicated key yet.
export interface SuggestedSetItem {
  label: string;
  url: string;
}

export interface SuggestedSet {
  id: string;
  name: string;
  image_url: string;
  items: SuggestedSetItem[];
}

export interface SuggestedSetsContent {
  enabled: boolean;
  title: string;
  sets: SuggestedSet[];
}

export const DEFAULT_SUGGESTED_SETS_TITLE = "ست‌های پیشنهادی ماوی";

/** Merchandisers type link targets; accept site paths and http(s) URLs only. */
export function isSafeLinkUrl(url: string): boolean {
  const value = (url || "").trim();
  if (!value) return false;
  if (value.startsWith("/")) return !value.startsWith("//");
  return /^https?:\/\//i.test(value);
}

export function isExternalLinkUrl(url: string): boolean {
  return /^https?:\/\//i.test((url || "").trim());
}

export function normalizeSuggestedSets(raw: unknown): SuggestedSetsContent {
  const source = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const sets: SuggestedSet[] = Array.isArray(source.sets)
    ? source.sets.map((value, index) => {
        const set = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
        const items: SuggestedSetItem[] = Array.isArray(set.items)
          ? set.items.flatMap((item) => {
              if (!item || typeof item !== "object") return [];
              const entry = item as Record<string, unknown>;
              const url = typeof entry.url === "string" ? entry.url.trim() : "";
              if (!url) return [];
              const label = typeof entry.label === "string" ? entry.label.trim() : "";
              return [{ label: label || "مشاهده محصول", url }];
            })
          : [];
        return {
          id: typeof set.id === "string" && set.id ? set.id : `set-${index + 1}`,
          name: typeof set.name === "string" ? set.name : "",
          image_url: typeof set.image_url === "string" ? set.image_url : "",
          items,
        };
      })
    : [];
  return {
    enabled: source.enabled === true,
    title:
      typeof source.title === "string" && source.title.trim()
        ? source.title.trim()
        : DEFAULT_SUGGESTED_SETS_TITLE,
    sets,
  };
}
