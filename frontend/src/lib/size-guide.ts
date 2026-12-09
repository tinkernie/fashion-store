import { getApiErrorMessage } from "./error-utils";

export const SIZE_GUIDE_MAX_SIZES = 12;
export const SIZE_GUIDE_MAX_MEASUREMENTS = 20;
export const SIZE_GUIDE_MAX_SIZE_LABEL = 40;
export const SIZE_GUIDE_MAX_MEASUREMENT_LABEL = 100;
export const SIZE_GUIDE_MAX_CELL_VALUE = 50;
export const SIZE_GUIDE_ID_REGEX = /^[\w-]{1,64}$/;

export interface SizeGuideColumn {
  id: string;
  label: string;
}

export interface SizeGuideMeasurement {
  id: string;
  label: string;
  values: Record<string, string>;
}

export interface PublicSizeGuide {
  sizes: SizeGuideColumn[];
  measurements: SizeGuideMeasurement[];
}

export interface AdminSizeGuidePayload extends PublicSizeGuide {
  version: number;
  updated_at: string | null;
}

export interface SizeGuideWritePayload extends PublicSizeGuide {
  version: number;
  confirm_deletions?: boolean;
}

export interface SizeGuideRemovedItem {
  label: string;
  values_count: number;
}

export interface SizeGuideRemovedSummary {
  sizes: SizeGuideRemovedItem[];
  measurements: SizeGuideRemovedItem[];
}

export type SizeGuideConflict =
  | {
      kind: "version_conflict";
      detail: string;
      expected_version: number;
      current_version: number;
      current_updated_at: string | null;
    }
  | {
      kind: "deletion_confirmation_required";
      detail: string;
      version: number;
      removed: SizeGuideRemovedSummary;
    };

/**
 * Generates an opaque client-side identity token matching the backend `^[\w-]{1,64}$` constraint.
 * Keeps renamed or reordered columns/rows bound to their cell values across saves.
 */
export function createSizeGuideId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `sg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

function normalizeGuideArrays(raw: unknown): PublicSizeGuide {
  const source = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};

  const sizes: SizeGuideColumn[] = [];
  const seenSizeIds = new Set<string>();
  const rawSizes = Array.isArray(source.sizes) ? source.sizes : [];

  for (const item of rawSizes) {
    if (!item || typeof item !== "object") continue;
    const record = item as Record<string, unknown>;
    const id = typeof record.id === "string" ? record.id : "";
    const label = typeof record.label === "string" ? record.label.trim() : "";
    if (!SIZE_GUIDE_ID_REGEX.test(id) || seenSizeIds.has(id) || !label) continue;
    seenSizeIds.add(id);
    sizes.push({ id, label });
  }

  const measurements: SizeGuideMeasurement[] = [];
  const seenMeasurementIds = new Set<string>();
  const rawMeasurements = Array.isArray(source.measurements) ? source.measurements : [];

  for (const item of rawMeasurements) {
    if (!item || typeof item !== "object") continue;
    const record = item as Record<string, unknown>;
    const id = typeof record.id === "string" ? record.id : "";
    const label = typeof record.label === "string" ? record.label.trim() : "";
    if (!SIZE_GUIDE_ID_REGEX.test(id) || seenMeasurementIds.has(id) || !label) continue;

    const values: Record<string, string> = {};
    const rawValues =
      record.values && typeof record.values === "object"
        ? (record.values as Record<string, unknown>)
        : {};
    for (const [sizeId, cellVal] of Object.entries(rawValues)) {
      if (!seenSizeIds.has(sizeId) || typeof cellVal !== "string") continue;
      const cleaned = cellVal.trim();
      if (cleaned) {
        values[sizeId] = cleaned;
      }
    }

    seenMeasurementIds.add(id);
    measurements.push({ id, label, values });
  }

  return { sizes, measurements };
}

export function normalizePublicSizeGuide(raw: unknown): PublicSizeGuide | null {
  if (!raw || typeof raw !== "object") return null;
  const normalized = normalizeGuideArrays(raw);
  if (normalized.sizes.length === 0 && normalized.measurements.length === 0) {
    return null;
  }
  return normalized;
}

export function hasUsableSizeGuide(raw: unknown): boolean {
  return normalizePublicSizeGuide(raw) !== null;
}

export function normalizeAdminSizeGuide(raw: unknown): AdminSizeGuidePayload {
  const source = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const arrays = normalizeGuideArrays(source);
  const rawVersion = Number(source.version);
  const version = Number.isInteger(rawVersion) && rawVersion >= 0 ? rawVersion : 0;
  const updated_at = typeof source.updated_at === "string" ? source.updated_at : null;
  return {
    ...arrays,
    version,
    updated_at,
  };
}

export function serializeSizeGuideDraft(
  sizes: SizeGuideColumn[],
  measurements: SizeGuideMeasurement[]
): PublicSizeGuide {
  const cleanedSizes = sizes.map((size) => ({
    id: size.id,
    label: size.label.trim(),
  }));
  const validSizeIds = new Set(cleanedSizes.map((s) => s.id));

  const cleanedMeasurements = measurements.map((measurement) => {
    const cleanedValues: Record<string, string> = {};
    for (const [sizeId, cellValue] of Object.entries(measurement.values || {})) {
      if (!validSizeIds.has(sizeId)) continue;
      const trimmed = typeof cellValue === "string" ? cellValue.trim() : "";
      if (trimmed) {
        cleanedValues[sizeId] = trimmed;
      }
    }
    return {
      id: measurement.id,
      label: measurement.label.trim(),
      values: cleanedValues,
    };
  });

  return {
    sizes: cleanedSizes,
    measurements: cleanedMeasurements,
  };
}

export function validateSizeGuideDraft(
  sizes: SizeGuideColumn[],
  measurements: SizeGuideMeasurement[]
): string | null {
  if (sizes.length > SIZE_GUIDE_MAX_SIZES) {
    return `حداکثر ${SIZE_GUIDE_MAX_SIZES.toLocaleString("fa-IR")} ستون سایز مجاز است.`;
  }
  if (measurements.length > SIZE_GUIDE_MAX_MEASUREMENTS) {
    return `حداکثر ${SIZE_GUIDE_MAX_MEASUREMENTS.toLocaleString("fa-IR")} ردیف اندازه‌گیری مجاز است.`;
  }

  const seenSizeIds = new Set<string>();
  const seenSizeLabels = new Set<string>();
  for (let i = 0; i < sizes.length; i++) {
    const s = sizes[i];
    const trimmed = s.label.trim();
    if (!SIZE_GUIDE_ID_REGEX.test(s.id)) {
      return `شناسه سایز شماره ${(i + 1).toLocaleString("fa-IR")} نامعتبر است.`;
    }
    if (!trimmed) {
      return `نام سایز ستون ${(i + 1).toLocaleString("fa-IR")} نباید خالی باشد.`;
    }
    if (trimmed.length > SIZE_GUIDE_MAX_SIZE_LABEL) {
      return `نام سایز «${trimmed}» بیشتر از ${SIZE_GUIDE_MAX_SIZE_LABEL.toLocaleString("fa-IR")} کاراکتر است.`;
    }
    const folded = trimmed.toLowerCase();
    if (seenSizeLabels.has(folded)) {
      return `نام سایز «${trimmed}» تکراری است.`;
    }
    if (seenSizeIds.has(s.id)) {
      return "شناسه سایزها باید یکتا باشد.";
    }
    seenSizeIds.add(s.id);
    seenSizeLabels.add(folded);
  }

  const seenMeasurementIds = new Set<string>();
  const seenMeasurementLabels = new Set<string>();
  for (let i = 0; i < measurements.length; i++) {
    const m = measurements[i];
    const trimmed = m.label.trim();
    if (!SIZE_GUIDE_ID_REGEX.test(m.id) || seenSizeIds.has(m.id)) {
      return `شناسه ردیف «${trimmed || i + 1}» نامعتبر یا تکراری است.`;
    }
    if (!trimmed) {
      return `عنوان اندازه‌گیری ردیف ${(i + 1).toLocaleString("fa-IR")} نباید خالی باشد.`;
    }
    if (trimmed.length > SIZE_GUIDE_MAX_MEASUREMENT_LABEL) {
      return `عنوان ردیف «${trimmed}» بیشتر از ${SIZE_GUIDE_MAX_MEASUREMENT_LABEL.toLocaleString("fa-IR")} کاراکتر است.`;
    }
    const folded = trimmed.toLowerCase();
    if (seenMeasurementLabels.has(folded)) {
      return `عنوان اندازه‌گیری «${trimmed}» تکراری است.`;
    }
    if (seenMeasurementIds.has(m.id)) {
      return "شناسه ردیف‌های اندازه‌گیری باید یکتا باشد.";
    }
    seenMeasurementIds.add(m.id);
    seenMeasurementLabels.add(folded);

    for (const [sizeId, rawValue] of Object.entries(m.values || {})) {
      if (!seenSizeIds.has(sizeId)) continue;
      if (typeof rawValue === "string" && rawValue.trim().length > SIZE_GUIDE_MAX_CELL_VALUE) {
        return `مقدار واردشده در ردیف «${trimmed}» نباید بیشتر از ${SIZE_GUIDE_MAX_CELL_VALUE.toLocaleString("fa-IR")} کاراکتر باشد.`;
      }
    }
  }

  return null;
}

export function parseSizeGuideConflict(error: unknown): SizeGuideConflict | null {
  const errObj = error as { response?: { status?: number; data?: Record<string, unknown> } } | null;
  if (errObj?.response?.status !== 409 || !errObj.response.data) {
    return null;
  }

  const data = errObj.response.data;
  const nestedError =
    data.error && typeof data.error === "object"
      ? (data.error as Record<string, unknown>)
      : undefined;
  const code = data.code || nestedError?.code;

  if (code === "version_conflict") {
    return {
      kind: "version_conflict",
      detail:
        typeof data.detail === "string" && data.detail
          ? data.detail
          : "این راهنمای سایز در جای دیگری تغییر کرده است. اطلاعات را دوباره بارگذاری کنید.",
      expected_version: Number(data.expected_version ?? 0),
      current_version: Number(data.current_version ?? 0),
      current_updated_at:
        typeof data.current_updated_at === "string" ? data.current_updated_at : null,
    };
  }

  if (code === "deletion_confirmation_required") {
    const rawRemoved =
      data.removed && typeof data.removed === "object"
        ? (data.removed as Record<string, unknown>)
        : {};
    const parseItems = (list: unknown): SizeGuideRemovedItem[] =>
      Array.isArray(list)
        ? list
            .filter((entry): entry is Record<string, unknown> => Boolean(entry && typeof entry === "object"))
            .map((entry) => ({
              label: typeof entry.label === "string" ? entry.label : "",
              values_count: Number(entry.values_count ?? 0),
            }))
        : [];

    return {
      kind: "deletion_confirmation_required",
      detail:
        typeof data.detail === "string" && data.detail
          ? data.detail
          : "حذف ستون یا سطر دارای مقدار، آن مقادیر را برای همیشه پاک می‌کند.",
      version: Number(data.version ?? 0),
      removed: {
        sizes: parseItems(rawRemoved.sizes),
        measurements: parseItems(rawRemoved.measurements),
      },
    };
  }

  return null;
}

export function formatSizeGuideError(error: unknown): string {
  const errObj = error as { response?: { data?: Record<string, unknown> } } | null;
  const nestedError =
    errObj?.response?.data?.error && typeof errObj.response.data.error === "object"
      ? (errObj.response.data.error as Record<string, unknown>)
      : undefined;
  const errors =
    nestedError?.errors && typeof nestedError.errors === "object"
      ? (nestedError.errors as Record<string, unknown>)
      : undefined;
  if (errors && typeof errors === "object") {
    const messages: string[] = [];
    for (const key of ["sizes", "measurements", "version", "non_field_errors"]) {
      const val = errors[key];
      if (Array.isArray(val) && val.length > 0) {
        messages.push(String(val[0]));
      } else if (typeof val === "string" && val) {
        messages.push(val);
      }
    }
    if (messages.length > 0) {
      const first = messages[0];
      if (!/[a-zA-Z]/.test(first)) return first;
    }
  }
  return getApiErrorMessage(error, "خطا در ذخیره‌سازی راهنمای سایز.");
}
