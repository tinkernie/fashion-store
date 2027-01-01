import { api } from "./api";
import { toast } from "sonner";

export interface CategoryItem {
  id: string;
  name: string;
  slug: string;
  image?: string | null;
  description?: string;
  is_active?: boolean;
  parent_id?: string | null;
  product_count?: number;
  seo_metadata?: {
    meta_title?: string;
    meta_description?: string;
    [key: string]: any;
  };
  meta_title?: string;
  meta_description?: string;
  canonical_url?: string;
  hreflang?: Array<{ hreflang: string; href: string }>;
}

// Empty category array placeholder when database is empty
export const DEFAULT_CATEGORIES: CategoryItem[] = [];

const STORAGE_KEY = "fashion_custom_categories";

/**
 * Reads categories synchronously from localStorage or returns empty set
 */
export function getStoredCategories(): CategoryItem[] {
  if (typeof window === "undefined") {
    return DEFAULT_CATEGORIES;
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch (e) {
    console.error("Error reading categories from localStorage:", e);
  }
  return DEFAULT_CATEGORIES;
}

/**
 * Saves categories array to localStorage and optionally broadcasts update event.
 * Read-only cache refreshes must pass broadcast=false to avoid listener refetch loops.
 */
export function saveCategoriesToStore(categories: CategoryItem[], broadcast = true) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(categories));
    if (broadcast) {
      window.dispatchEvent(new CustomEvent("fashion_categories_updated", { detail: categories }));
    }
  } catch (e) {
    console.error("Error saving categories to localStorage:", e);
  }
}

/**
 * Fetches categories directly from backend database (/api/categories/flat/ or /api/categories/)
 */
export async function getCategories(): Promise<CategoryItem[]> {
  try {
    let remoteList: any[] = [];
    try {
      const res = await api.get("/api/categories/flat/");
      remoteList = Array.isArray(res.data) ? res.data : res.data.results || [];
    } catch {
      try {
        const res = await api.get("/api/categories/");
        remoteList = Array.isArray(res.data) ? res.data : res.data.results || [];
      } catch {
        remoteList = [];
      }
    }

    if (remoteList.length > 0) {
      const cleanCategories: CategoryItem[] = remoteList
        .filter((c: any) => c.is_active !== false && !c.name?.toLowerCase().includes("test"))
        .map((remote: any) => ({
          id: String(remote.id),
          name: remote.name || remote.title || String(remote.slug || remote.id),
          slug: remote.slug || String(remote.id),
          description: remote.description || "",
          is_active: remote.is_active !== undefined ? remote.is_active : true,
          parent_id: remote.parent_id || null,
          seo_metadata: remote.seo_metadata || {},
          meta_title: remote.meta_title,
          meta_description: remote.meta_description,
          canonical_url: remote.canonical_url,
          hreflang: remote.hreflang,
        }));

      saveCategoriesToStore(cleanCategories, false);
      return cleanCategories;
    }
  } catch (err) {
    console.warn("Backend categories load error:", err);
  }

  return getStoredCategories();
}

/**
 * Loads the public category tree and flattens it, keeping each category's image.
 * The flat endpoint omits `image`, so this is the only public loader that has it.
 */
interface CategoryNode {
  id: string | number;
  name?: string;
  title?: string;
  slug?: string;
  image?: string | null;
  description?: string;
  seo_metadata?: Record<string, unknown>;
  meta_title?: string;
  meta_description?: string;
  children?: CategoryNode[];
}

export async function getCategoriesWithImages(): Promise<CategoryItem[]> {
  const res = await api.get("/api/categories/");
  const roots = (Array.isArray(res.data) ? res.data : res.data?.results || []) as CategoryNode[];
  const flat: CategoryItem[] = [];
  const walk = (nodes: CategoryNode[], parentId: string | null) => {
    nodes.forEach((n) => {
      flat.push({
        id: String(n.id),
        name: n.name || n.title || String(n.slug),
        slug: n.slug || String(n.id),
        image: n.image || null,
        description: n.description || "",
        parent_id: parentId,
        is_active: true,
        seo_metadata: n.seo_metadata || {},
        meta_title: n.meta_title,
        meta_description: n.meta_description,
      });
      if (Array.isArray(n.children) && n.children.length) walk(n.children, String(n.id));
    });
  };
  walk(roots, null);
  return flat;
}

/**
 * Builds the multipart body a Django ImageField expects. The shared api client drops its
 * JSON content-type for FormData so the browser adds the multipart boundary.
 */
function categoryFormData(data: {
  name?: string;
  slug?: string;
  description?: string;
  seo_metadata?: Record<string, unknown>;
  imageFile: File;
}): FormData {
  const fd = new FormData();
  if (data.name) fd.append("name", data.name);
  if (data.slug) fd.append("slug", data.slug);
  if (data.description) fd.append("description", data.description);
  if (data.seo_metadata) fd.append("seo_metadata", JSON.stringify(data.seo_metadata));
  fd.append("image", data.imageFile);
  return fd;
}

/**
 * Creates a new category: attempts backend creation and guarantees local persistence
 */
export async function createCategory(data: {
  name: string;
  slug?: string;
  description?: string;
  imageFile?: File;
  seo_metadata?: {
    meta_title?: string;
    meta_description?: string;
    [key: string]: any;
  };
}): Promise<CategoryItem> {
  const cleanName = data.name.trim();
  const cleanSlug = (data.slug || cleanName)
    .trim()
    .toLowerCase()
    .replace(/[^\w\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/^-+|-+$/g, "") || `cat-${Date.now()}`;

  let newCat: CategoryItem = {
    id: `cat-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    name: cleanName,
    slug: cleanSlug,
    description: data.description || "",
    is_active: true,
    seo_metadata: data.seo_metadata || {},
    meta_title: data.seo_metadata?.meta_title || `${cleanName} — دسته ${cleanName} | Luxe`,
    meta_description: data.seo_metadata?.meta_description || data.description || "",
  };

  // Attempt backend persistence. Category.image is an ImageField, so a file is posted
  // as multipart; a failure there must surface instead of silently saving a local copy.
  try {
    const res = data.imageFile
      ? await api.post("/api/admin/categories/", categoryFormData({
          name: cleanName,
          slug: cleanSlug,
          description: data.description || "",
          seo_metadata: data.seo_metadata || {},
          imageFile: data.imageFile,
        }))
      : await api.post("/api/admin/categories/", {
          name: cleanName,
          slug: cleanSlug,
          description: data.description || "",
          is_active: true,
          seo_metadata: data.seo_metadata || {},
        });
    if (res?.data && res.data.id) {
      newCat = {
        ...newCat,
        ...res.data,
        id: String(res.data.id),
      };
    }
  } catch (err: any) {
    if (data.imageFile) throw err;
    console.warn("Backend category create endpoint not available or returned error, saved locally:", err?.message);
  }

  const current = getStoredCategories();
  // Check if slug or id already exists
  const updated = [newCat, ...current.filter((c) => c.slug !== cleanSlug && c.id !== newCat.id)];
  saveCategoriesToStore(updated);
  return newCat;
}

/**
 * Updates an existing category: updates local store and attempts backend PATCH
 */
export async function updateCategory(
  id: string,
  data: Partial<CategoryItem> & { imageFile?: File }
): Promise<CategoryItem> {
  // The backend PATCH is the source of truth. The localStorage mirror is a cache and
  // must never be a precondition: an admin opening /admin/products directly has none.
  const { imageFile, ...fields } = data;

  const payload = {
    name: fields.name?.trim() || undefined,
    slug: fields.slug?.trim().replace(/[^\w\s-]/g, "").replace(/\s+/g, "-").replace(/^-+|-+$/g, "") || undefined,
    description: fields.description?.trim() || undefined,
    seo_metadata: fields.seo_metadata,
  };

  let serverFields: Partial<CategoryItem> = {};
  try {
    const res = imageFile
      ? await api.patch(`/api/admin/categories/${id}/`, categoryFormData({ ...payload, imageFile }))
      : await api.patch(`/api/admin/categories/${id}/`, payload);
    if (res?.data && res.data.id) {
      // Write responses carry the persisted seo_metadata and resolved image URL.
      serverFields = res.data;
    }
  } catch (err: any) {
    if (imageFile) throw err;
    console.warn("Backend category patch endpoint returned error, updated locally:", err?.message);
  }

  const current = getStoredCategories();
  const index = current.findIndex((c) => c.id === id || c.slug === id);
  const updatedItem: CategoryItem =
    index === -1
      ? ({ id, ...fields, ...serverFields } as CategoryItem)
      : { ...current[index], ...fields, ...serverFields };

  if (index !== -1) {
    current[index] = updatedItem;
    saveCategoriesToStore([...current]);
  }

  return updatedItem;
}

/**
 * Deletes a category: removes from local store and attempts backend DELETE
 */
export async function deleteCategory(id: string): Promise<void> {
  // Attempt backend DELETE
  try {
    await api.delete(`/api/admin/categories/${id}/`);
  } catch (err: any) {
    console.warn("Backend category delete returned error, removed locally:", err?.message);
  }

  const current = getStoredCategories();
  const filtered = current.filter((c) => c.id !== id && c.slug !== id);
  saveCategoriesToStore(filtered);
}
