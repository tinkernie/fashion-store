import { api } from './api';
import {
  AdminSizeGuidePayload,
  SizeGuideWritePayload,
  normalizeAdminSizeGuide,
} from './size-guide';

// --- CMS APIs ---
export interface CMSPage {
  slug: string;
  title: string;
  status: 'draft' | 'published';
  content?: Array<{
    type?: string;
    heading?: string;
    body?: string;
    [key: string]: any;
  }>;
  seo_metadata?: {
    meta_title?: string;
    meta_description?: string;
    [key: string]: any;
  };
  updated_at?: string;
}

export interface HeroSlideData {
  id?: string | number;
  title: string;
  subtitle?: string;
  badge?: string;
  cta_label?: string;
  cta_link?: string;
  image_url: string;
}

export interface SiteContentData {
  announcement?: {
    enabled?: boolean;
    text?: string;
    link?: string;
    badge?: string;
  };
  hero?: {
    badge?: string;
    headline?: string;
    subtitle?: string;
    cta_label?: string;
    cta_link?: string;
    image_url?: string;
    slides?: HeroSlideData[];
  };
  footer?: {
    description?: string;
    phone?: string;
    email?: string;
    address?: string;
    working_hours?: string;
  };
  [key: string]: any;
}

export interface AdminSetItem {
  id: string;
  product_id?: string;
  title: string;
  name?: string;
  slug: string;
  sort_order: number;
  main_image?: string;
  thumbnail?: string;
  price?: number;
}

export const adminApi = {
  // CMS Pages
  async getPages(): Promise<CMSPage[]> {
    const res = await api.get('/api/admin/cms/pages/');
    return Array.isArray(res.data) ? res.data : res.data.results || [];
  },
  async getPage(slug: string): Promise<CMSPage> {
    const res = await api.get(`/api/admin/cms/pages/${slug}/`);
    return res.data;
  },
  async createPage(data: Partial<CMSPage>): Promise<CMSPage> {
    const res = await api.post('/api/admin/cms/pages/', data);
    return res.data;
  },
  async updatePage(slug: string, data: Partial<CMSPage>): Promise<CMSPage> {
    const res = await api.patch(`/api/admin/cms/pages/${slug}/`, data);
    return res.data;
  },
  async deletePage(slug: string) {
    const res = await api.delete(`/api/admin/cms/pages/${slug}/`);
    return res.data;
  },
  async publishPage(slug: string) {
    const res = await api.post(`/api/admin/cms/pages/${slug}/publish/`);
    return res.data;
  },

  // Site Content
  async getSiteContent(key: string): Promise<any> {
    try {
      const res = await api.get(`/api/site-content/${key}/`);
      return res.data[key] || res.data;
    } catch {
      return null;
    }
  },
  async updateSiteContent(key: string, content: any) {
    const res = await api.post('/api/admin/cms/site-content/', {
      key,
      content,
    });
    return res.data;
  },

  // Discount Campaign & Storefront Section
  async activateDiscountCampaign(data: {
    product_ids: string[];
    discount_percent: number;
    expires_at?: string | null;
    title?: string;
    subtitle?: string;
    cta_text?: string;
    background_image?: string;
    collection_slug?: string;
  }) {
    const res = await api.post('/api/admin/products/discount-section/activate/', data);
    return res.data;
  },
  async deactivateDiscountCampaign() {
    const res = await api.post('/api/admin/products/discount-section/deactivate/');
    return res.data;
  },
  async addOneToDiscountCampaign(productId: string, discountPercent?: number) {
    const res = await api.post('/api/admin/products/discount-section/add-one/', {
      product_id: productId,
      discount_percent: discountPercent,
    });
    return res.data;
  },
  async removeOneFromDiscountCampaign(productId: string) {
    const res = await api.post('/api/admin/products/discount-section/remove-one/', {
      product_id: productId,
    });
    return res.data;
  },
  async setDiscountCampaignPercent(discountPercent: number, productIds?: string[], expiresAt?: string | null) {
    const payload: any = { discount_percent: discountPercent };
    if (productIds) payload.product_ids = productIds;
    if (expiresAt !== undefined) payload.expires_at = expiresAt;
    const res = await api.post('/api/admin/products/discount-section/set-percent/', payload);
    return res.data;
  },
  async updateDiscountCampaignContent(data: {
    title?: string;
    subtitle?: string;
    cta_text?: string;
    cta_link?: string;
    background_image?: string;
    collection_slug?: string;
    enabled?: boolean;
  }) {
    const res = await api.post('/api/admin/products/discount-section/content/', data);
    return res.data;
  },

  // Products
  async getProducts(params?: {
    search?: string;
    code?: string | number;
    status?: string;
    category?: string;
    page?: number | string;
    page_size?: number | string;
  }): Promise<any[]> {
    const cleanParams: Record<string, string> = {};
    if (params) {
      Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined && v !== null && v !== "") {
          cleanParams[k] = String(v);
        }
      });
    }

    const fetchSinglePage = async (endpoint: string, pageParams: Record<string, string>) => {
      const q = new URLSearchParams(pageParams).toString();
      const res = await api.get(`${endpoint}${q ? `?${q}` : ""}`);
      return res.data;
    };

    const fetchAllPages = async (endpoint: string, defaultPageSize: number): Promise<any[]> => {
      const pageSize = cleanParams.page_size || String(defaultPageSize);
      const firstData = await fetchSinglePage(endpoint, {
        ...cleanParams,
        page: "1",
        page_size: pageSize,
      });
      if (Array.isArray(firstData)) return firstData;

      const merged: any[] = [];
      const seenIds = new Set<string>();
      const appendUnique = (items: any[]) => {
        for (const item of items) {
          const key = item?.id !== undefined && item?.id !== null ? String(item.id) : "";
          if (key) {
            if (seenIds.has(key)) continue;
            seenIds.add(key);
          }
          merged.push(item);
        }
      };

      const firstResults = Array.isArray(firstData?.results) ? firstData.results : [];
      appendUnique(firstResults);
      if (!firstData?.next) return merged;

      const MAX_PAGES = 50;
      const totalCount = typeof firstData?.count === "number" ? firstData.count : null;
      const effectiveSize = Math.max(firstResults.length || Number(pageSize) || defaultPageSize, 1);

      if (totalCount !== null && totalCount > firstResults.length) {
        const totalPages = Math.min(Math.ceil(totalCount / effectiveSize), MAX_PAGES);
        const BATCH_SIZE = 4;
        for (let start = 2; start <= totalPages; start += BATCH_SIZE) {
          const batchPages: number[] = [];
          for (let p = start; p < start + BATCH_SIZE && p <= totalPages; p++) {
            batchPages.push(p);
          }
          const responses = await Promise.all(
            batchPages.map((p) =>
              fetchSinglePage(endpoint, { ...cleanParams, page: String(p), page_size: pageSize })
            )
          );
          for (const data of responses) {
            appendUnique(Array.isArray(data) ? data : data?.results || []);
          }
        }
        return merged;
      }

      let page = 2;
      let hasNext = Boolean(firstData?.next);
      while (hasNext && page <= MAX_PAGES) {
        const data = await fetchSinglePage(endpoint, {
          ...cleanParams,
          page: String(page),
          page_size: pageSize,
        });
        if (Array.isArray(data)) {
          appendUnique(data);
          break;
        }
        appendUnique(data?.results || []);
        hasNext = Boolean(data?.next);
        page += 1;
      }
      return merged;
    };

    if (cleanParams.page !== undefined) {
      try {
        const data = await fetchSinglePage('/api/admin/products/', cleanParams);
        return Array.isArray(data) ? data : data?.results || [];
      } catch {
        try {
          const data = await fetchSinglePage('/api/products/', cleanParams);
          return Array.isArray(data) ? data : data?.results || [];
        } catch {
          return [];
        }
      }
    }

    try {
      return await fetchAllPages('/api/admin/products/', 100);
    } catch {
      try {
        return await fetchAllPages('/api/products/', 20);
      } catch {
        return [];
      }
    }
  },
  async getProductsPaginated(params?: {
    search?: string;
    code?: string | number;
    status?: string;
    category?: string;
    page?: number | string;
    page_size?: number | string;
  }): Promise<{ count: number; next: string | null; previous: string | null; results: any[] }> {
    const cleanParams: Record<string, string> = {};
    if (params) {
      Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined && v !== null && v !== "") {
          cleanParams[k] = String(v);
        }
      });
    }
    const query = new URLSearchParams(cleanParams).toString();
    try {
      const res = await api.get(`/api/admin/products/${query ? `?${query}` : ""}`);
      if (Array.isArray(res.data)) {
        return { count: res.data.length, next: null, previous: null, results: res.data };
      }
      return {
        count: res.data.count ?? (res.data.results ? res.data.results.length : 0),
        next: res.data.next || null,
        previous: res.data.previous || null,
        results: res.data.results || [],
      };
    } catch {
      const res = await api.get(`/api/products/${query ? `?${query}` : ""}`);
      if (Array.isArray(res.data)) {
        return { count: res.data.length, next: null, previous: null, results: res.data };
      }
      return {
        count: res.data.count ?? (res.data.results ? res.data.results.length : 0),
        next: res.data.next || null,
        previous: res.data.previous || null,
        results: res.data.results || [],
      };
    }
  },
  async getProduct(id: string): Promise<any> {
    const res = await api.get(`/api/admin/products/${id}/`);
    return res.data;
  },
  async createProduct(data: any): Promise<any> {
    const res = await api.post('/api/admin/products/', data);
    return res.data;
  },
  async updateProduct(id: string, data: any): Promise<any> {
    const res = await api.patch(`/api/admin/products/${id}/`, data);
    return res.data;
  },
  async archiveProduct(id: string): Promise<any> {
    const res = await api.post(`/api/admin/products/${id}/archive/`);
    return res.data;
  },
  async deleteProduct(id: string): Promise<any> {
    const res = await api.delete(`/api/admin/products/${id}/`);
    return res.data;
  },

  // Product Size Guide (optimistic version lock)
  async getProductSizeGuide(productId: string): Promise<AdminSizeGuidePayload> {
    const res = await api.get(`/api/admin/products/${productId}/size-guide/`);
    return normalizeAdminSizeGuide(res.data);
  },
  async saveProductSizeGuide(
    productId: string,
    payload: SizeGuideWritePayload
  ): Promise<AdminSizeGuidePayload> {
    const res = await api.put(`/api/admin/products/${productId}/size-guide/`, payload);
    return normalizeAdminSizeGuide(res.data);
  },

  // Complete the Look & Related Products
  async getCompleteLook(productId: string): Promise<any[]> {
    const res = await api.get(`/api/admin/products/${productId}/complete-look/`);
    return Array.isArray(res.data) ? res.data : [];
  },
  async updateCompleteLook(productId: string, target_ids: string[], positions?: number[]): Promise<any> {
    const res = await api.post(`/api/admin/products/${productId}/complete-look/`, {
      target_ids,
      positions: positions || target_ids.map((_, i) => i),
    });
    return res.data;
  },
  async deleteCompleteLookItem(productId: string, targetId: string): Promise<any> {
    const res = await api.delete(`/api/admin/products/${productId}/complete-look/${targetId}/`);
    return res.data;
  },
  async getRelatedProducts(productId: string): Promise<any[]> {
    const res = await api.get(`/api/products/${productId}/related/?limit=8`);
    return Array.isArray(res.data) ? res.data : [];
  },
  async updateRelatedProducts(productId: string, target_ids: string[], positions?: number[]): Promise<any> {
    const res = await api.post(`/api/admin/products/${productId}/related/`, {
      target_ids,
      positions: positions || target_ids.map((_, i) => i),
    });
    return res.data;
  },
  async deleteRelatedItem(productId: string, targetId: string): Promise<any> {
    const res = await api.delete(`/api/admin/products/${productId}/related/${targetId}/`);
    return res.data;
  },
  async autoFillRelatedProducts(productId: string, limit = 8): Promise<{
    filled: number;
    total: number;
    limit: number;
    auto_filled_ids: string[];
    target_ids: string[];
    message: string;
    items?: any[];
  }> {
    const res = await api.post(`/api/admin/products/${productId}/related/auto-fill/`, { limit });
    return res.data;
  },

  // Set items (bidirectional look links, max 8 per side)
  async getSetItems(productId: string): Promise<AdminSetItem[]> {
    const res = await api.get(`/api/admin/products/${productId}/`);
    return Array.isArray(res.data?.set_items) ? res.data.set_items : [];
  },
  async updateSetItems(
    productId: string,
    items: { product_id: string; sort_order: number }[]
  ): Promise<AdminSetItem[]> {
    const res = await api.patch(`/api/admin/products/${productId}/`, { set_items: items });
    return Array.isArray(res.data?.set_items) ? res.data.set_items : [];
  },

  // Media Upload
  async uploadImage(file: File): Promise<{ url: string; image_url: string; relative_url?: string; width?: number; height?: number }> {
    const formData = new FormData();
    formData.append('file', file);
    const res = await api.post('/api/admin/media_libm/upload/', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
    return res.data;
  },

  // Categories & Collections
  async getCategories(): Promise<any[]> {
    try {
      const res = await api.get('/api/admin/categories/');
      const list = Array.isArray(res.data) ? res.data : res.data?.results || [];
      if (list.length > 0) {
        return list.map((c: any) => ({
          id: String(c.id),
          name: c.name || c.title || String(c.slug || c.id),
          slug: c.slug || String(c.id),
          image: c.image || null,
          description: c.description || "",
          is_active: c.is_active !== undefined ? c.is_active : true,
          parent_id: c.parent_id || null,
          product_count: c.product_count,
          seo_metadata: c.seo_metadata || {},
          meta_title: c.meta_title,
          meta_description: c.meta_description,
          canonical_url: c.canonical_url,
          hreflang: c.hreflang,
        }));
      }
    } catch {
      // Fall back to public category loader if admin endpoint fails.
    }
    const { getCategories } = await import('./categories');
    return getCategories();
  },
  async createCategory(data: {
    name: string;
    slug?: string;
    description?: string;
    imageFile?: File;
    seo_metadata?: {
      meta_title?: string;
      meta_description?: string;
      [key: string]: any;
    };
  }): Promise<any> {
    const { createCategory } = await import('./categories');
    return createCategory(data);
  },
  async updateCategory(id: string, data: any): Promise<any> {
    const { updateCategory } = await import('./categories');
    return updateCategory(id, data);
  },
  async deleteCategory(id: string): Promise<any> {
    const { deleteCategory } = await import('./categories');
    return deleteCategory(id);
  },

  // Orders
  async getOrdersPage(page = 1, pageSize = 50): Promise<{ orders: any[]; count: number }> {
    const res = await api.get(`/api/admin/orders/?page=${page}&page_size=${pageSize}`);
    if (Array.isArray(res.data)) return { orders: res.data, count: res.data.length };
    const orders = res.data.results || [];
    return { orders, count: res.data.count ?? orders.length };
  },
  async getOrders(): Promise<any[]> {
    const { orders } = await this.getOrdersPage(1, 100);
    return orders;
  },
  async getOrder(orderId: string): Promise<any> {
    const res = await api.get(`/api/admin/orders/${orderId}/`);
    return res.data;
  },
  async transitionOrderStatus(orderId: string, status: string, note?: string): Promise<any> {
    const res = await api.post(`/api/admin/orders/${orderId}/transition/`, {
      status,
      note: note || `وضعیت به ${status} تغییر یافت`,
    });
    return res.data;
  },

  // Inventory
  async getInventory(variantId: string): Promise<any> {
    const res = await api.get(`/api/admin/inventory/${variantId}/`);
    return res.data;
  },
  async adjustStock(variantId: string, delta: number): Promise<any> {
    const res = await api.post(`/api/admin/inventory/${variantId}/adjust-stock/`, { delta });
    return res.data;
  },
  async setStockQuantity(variantOrProdId: string, quantity: number): Promise<any> {
    const res = await api.post(`/api/admin/inventory/${variantOrProdId}/set-quantity/`, {
      quantity: Math.max(0, quantity),
    });
    return res.data;
  },
  async setSafetyStock(variantId: string, safetyStock: number): Promise<any> {
    const res = await api.post(`/api/admin/inventory/${variantId}/safety-stock/`, { safety_stock: safetyStock });
    return res.data;
  },

  // Coupons
  async getCoupons(): Promise<any[]> {
    const res = await api.get('/api/admin/coupons/');
    return Array.isArray(res.data) ? res.data : res.data.results || [];
  },
  async createCoupon(data: any): Promise<any> {
    const res = await api.post('/api/admin/coupons/', data);
    return res.data;
  },
  async deleteCoupon(id: string): Promise<any> {
    const res = await api.delete(`/api/admin/coupons/${id}/`);
    return res.data;
  },

  // Analytics
  async getSalesSummary(startDate?: string, endDate?: string): Promise<any> {
    try {
      const now = new Date();
      const start = startDate || new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split('T')[0];
      const end = endDate || now.toISOString().split('T')[0];
      const res = await api.get(`/api/admin/analytics/sales/?start_date=${start}&end_date=${end}`);
      return res.data;
    } catch {
      return { total_revenue: 0, total_orders: 0, order_count: 0, average_order_value: 0 };
    }
  },
  async getPopularProducts(limit = 5): Promise<any[]> {
    try {
      const res = await api.get(`/api/admin/analytics/popular_products/?limit=${limit}`);
      return Array.isArray(res.data) ? res.data : [];
    } catch {
      return [];
    }
  },
  async getCartAbandonment(): Promise<any> {
    try {
      const res = await api.get('/api/admin/analytics/cart_abandonment/');
      return res.data;
    } catch {
      return { abandoned_count: 0, abandonment_rate: 0 };
    }
  },

  // Users
  async getUsers(params?: { search?: string; is_active?: boolean }): Promise<{ items: any[]; count: number }> {
    const query = new URLSearchParams();
    if (params?.search) query.set('search', params.search);
    if (params?.is_active !== undefined) query.set('is_active', String(params.is_active));

    // The users endpoint pages at 20 rows; walk every page so admin filters and totals see the full list.
    const fetchPage = async (page: number) => {
      query.set('page', String(page));
      const res = await api.get(`/api/admin/users/?${query.toString()}`);
      return res.data;
    };

    const first = await fetchPage(1);
    if (Array.isArray(first)) return { items: first, count: first.length };

    const items: any[] = [...(first.results || [])];
    const total = typeof first.count === 'number' ? first.count : items.length;
    let page = 2;
    while (items.length < total) {
      const next = await fetchPage(page);
      const batch = Array.isArray(next?.results) ? next.results : [];
      if (batch.length === 0) break;
      items.push(...batch);
      page += 1;
    }
    return { items, count: total };
  },
  async quickCreateUser(data: { phone_number: string; birth_date: string }): Promise<any> {
    const res = await api.post('/api/admin/users/quick-create/', data);
    return res.data;
  },
  async exportUsers(
    filetype: 'csv' | 'xlsx' = 'xlsx',
    params?: { search?: string; is_active?: boolean }
  ): Promise<{ blob: Blob; filename: string }> {
    const searchParams = new URLSearchParams();
    searchParams.set('filetype', filetype);
    if (params?.search) {
      searchParams.set('search', params.search);
    }
    if (params?.is_active !== undefined) {
      searchParams.set('is_active', String(params.is_active));
    }

    const res = await api.get(`/api/admin/users/export/?${searchParams.toString()}`, {
      responseType: 'blob',
    });

    let filename = `mavi-customers.${filetype}`;
    const disposition = res.headers['content-disposition'] || res.headers['Content-Disposition'];
    if (disposition) {
      const match = String(disposition).match(/filename="?([^";]+)"?/i);
      if (match && match[1]) {
        filename = match[1];
      }
    }
    return { blob: res.data as Blob, filename };
  },
  async toggleUserActive(userId: string, activate: boolean): Promise<any> {
    const action = activate ? 'activate' : 'deactivate';
    const res = await api.post(`/api/admin/users/${userId}/${action}/`);
    return res.data;
  },
  async getUserOrders(userId: string, userEmail?: string): Promise<any[]> {
    try {
      const res = await api.get(`/api/admin/users/${userId}/orders/`);
      return Array.isArray(res.data) ? res.data : res.data.results || [];
    } catch {
      try {
        const res = await api.get(`/api/admin/orders/?user_id=${userId}`);
        const list = Array.isArray(res.data) ? res.data : res.data.results || [];
        if (list.length > 0) return list;
      } catch {}

      try {
        const all = await this.getOrders();
        return all.filter((o: any) => {
          if (o.user_id === userId || o.user === userId || o.user?.id === userId) return true;
          if (userEmail && o.shipping_address?.email && o.shipping_address.email.toLowerCase() === userEmail.toLowerCase()) return true;
          if (userEmail && o.user?.email && o.user.email.toLowerCase() === userEmail.toLowerCase()) return true;
          return false;
        });
      } catch {
        return [];
      }
    }
  },

  // Reviews
  async getReviews(params?: { status?: string; product_id?: string; search?: string }): Promise<ProductReview[]> {
    // The reviews endpoint pages at 20 rows; walk every page so admin tab counts and filters cover all reviews.
    const buildQuery = (page: number) => {
      const query = new URLSearchParams(params as any);
      query.set('page', String(page));
      return query.toString();
    };
    const first = (await api.get(`/api/admin/reviews/?${buildQuery(1)}`)).data;
    if (Array.isArray(first)) return first;
    const items: ProductReview[] = [...(first.results || [])];
    const total = typeof first.count === 'number' ? first.count : items.length;
    let page = 2;
    while (items.length < total) {
      const next = (await api.get(`/api/admin/reviews/?${buildQuery(page)}`)).data;
      const batch = Array.isArray(next?.results) ? next.results : [];
      if (batch.length === 0) break;
      items.push(...batch);
      page += 1;
    }
    return items;
  },
  async approveReview(id: string): Promise<ProductReview> {
    const res = await api.post(`/api/admin/reviews/${id}/approve/`);
    return res.data;
  },
  async rejectReview(id: string): Promise<ProductReview> {
    const res = await api.post(`/api/admin/reviews/${id}/reject/`);
    return res.data;
  },
  async deleteReview(id: string) {
    const res = await api.delete(`/api/admin/reviews/${id}/`);
    return res.data;
  },

  // Product Options & Values
  async getProductOptions(productId: string): Promise<any[]> {
    const res = await api.get(`/api/admin/products/${productId}/options/`);
    return Array.isArray(res.data) ? res.data : res.data.results || [];
  },
  async createProductOption(productId: string, data: { name: string; position?: number }): Promise<any> {
    const res = await api.post(`/api/admin/products/${productId}/options/`, data);
    return res.data;
  },
  async updateProductOption(productId: string, optionId: string, data: { name: string }): Promise<any> {
    const res = await api.patch(`/api/admin/products/${productId}/options/${optionId}/`, data);
    return res.data;
  },
  async deleteProductOption(productId: string, optionId: string): Promise<any> {
    const res = await api.delete(`/api/admin/products/${productId}/options/${optionId}/`);
    return res.data;
  },
  async createOptionValue(productId: string, optionId: string, data: { value: string; extra_data?: any }): Promise<any> {
    const res = await api.post(`/api/admin/products/${productId}/options/${optionId}/values/`, data);
    return res.data;
  },
  async updateOptionValue(productId: string, optionId: string, valueId: string, data: { value?: string; extra_data?: any }): Promise<any> {
    const res = await api.patch(`/api/admin/products/${productId}/options/${optionId}/values/${valueId}/`, data);
    return res.data;
  },
  async deleteOptionValue(productId: string, optionId: string, valueId: string): Promise<any> {
    const res = await api.delete(`/api/admin/products/${productId}/options/${optionId}/values/${valueId}/`);
    return res.data;
  },

  // Product Variants
  async getVariants(productId?: string, status?: string): Promise<any[]> {
    const params = new URLSearchParams();
    if (productId) params.set('product_id', productId);
    if (status) params.set('status', status);
    const query = params.toString();
    const res = await api.get(`/api/admin/variants/${query ? `?${query}` : ''}`);
    return Array.isArray(res.data) ? res.data : res.data.results || [];
  },
  async getVariant(id: string): Promise<any> {
    const res = await api.get(`/api/admin/variants/${id}/`);
    return res.data;
  },
  async createVariant(data: {
    product_id: string;
    sku: string;
    barcode?: string;
    price: number | string;
    weight: number;
    availability?: 'in_stock' | 'out_of_stock' | 'pre_order';
    status?: 'draft' | 'published' | 'discontinued';
    option_values: Array<{ option_id: string; value_id: string }>;
    metadata?: any;
  }): Promise<any> {
    const res = await api.post('/api/admin/variants/', data);
    return res.data;
  },
  async updateVariant(id: string, data: Partial<{
    sku: string;
    barcode?: string;
    price: number | string;
    weight: number;
    availability: string;
    status: string;
    option_values: Array<{ option_id: string; value_id: string }>;
    metadata: any;
  }>): Promise<any> {
    const res = await api.patch(`/api/admin/variants/${id}/`, data);
    return res.data;
  },
  async bulkUpdateVariantPrices(
    items: Array<{ id: string; price: number }>
  ): Promise<{ updated_count: number; variants: any[] }> {
    const res = await api.post('/api/admin/variants/bulk-price/', { items });
    return res.data;
  },
  async deleteVariant(id: string): Promise<any> {
    const res = await api.delete(`/api/admin/variants/${id}/`);
    return res.data;
  },

  // Admin Notifications
  async getAdminNotifications(): Promise<{ items: any[]; count: number }> {
    // The admin notifications endpoint pages at 20 rows; walk every page so the admin table shows the full log.
    const res = await api.get('/api/admin/notifications/?page=1');
    const first = res.data;
    if (Array.isArray(first)) return { items: first, count: first.length };
    const items: any[] = [...(first.results || [])];
    const total = typeof first.count === 'number' ? first.count : items.length;
    let page = 2;
    while (items.length < total) {
      const next = await api.get(`/api/admin/notifications/?page=${page}`);
      const batch = Array.isArray(next?.data?.results) ? next.data.results : [];
      if (batch.length === 0) break;
      items.push(...batch);
      page += 1;
    }
    return { items, count: total };
  },

  // Collections Management
  async getCollections(): Promise<any[]> {
    try {
      const res = await api.get('/api/admin/collections/');
      return Array.isArray(res.data) ? res.data : res.data.results || [];
    } catch {
      // Graceful fallback to public endpoint if admin list action isn't available yet
      const res = await api.get('/api/collections/');
      return Array.isArray(res.data) ? res.data : res.data.results || [];
    }
  },

  async getCollection(idOrSlug: string): Promise<any> {
    const res = await api.get(`/api/collections/${idOrSlug}/`);
    return res.data;
  },

  async createCollection(data: {
    name: string;
    slug: string;
    description?: string;
    hero_banner?: any;
    priority?: number;
    is_active?: boolean;
    published_from?: string | null;
    published_until?: string | null;
  }): Promise<any> {
    const res = await api.post('/api/admin/collections/', data);
    return res.data;
  },

  async updateCollection(id: string, data: any): Promise<any> {
    const res = await api.patch(`/api/admin/collections/${id}/`, data);
    return res.data;
  },

  async deleteCollection(id: string): Promise<any> {
    const res = await api.delete(`/api/admin/collections/${id}/`);
    return res.data;
  },

  async addProductToCollection(collectionId: string, productId: string, position: number = 0): Promise<any> {
    const res = await api.post(`/api/admin/collections/${collectionId}/add-product/`, {
      product_id: productId,
      position,
    });
    return res.data;
  },

  async removeProductFromCollection(collectionId: string, productId: string): Promise<any> {
    const res = await api.post(`/api/admin/collections/${collectionId}/remove-product/`, {
      product_id: productId,
    });
    return res.data;
  },

  async setCollectionProducts(collectionId: string, items: Array<{ product_id: string; position: number }>): Promise<any> {
    const res = await api.post(`/api/admin/collections/${collectionId}/set_products/`, {
      items,
    });
    return res.data;
  },

  async batchAddProductsToCollection(
    collectionId: string,
    data: {
      product_ids: string[];
      discount_percent: number;
      expires_at?: string | null;
      position?: number;
    }
  ): Promise<{
    message: string;
    collection_id: string;
    discount_percent: number;
    expires_at: string | null;
    discounted_count: number;
    cleared_discounts: number;
    items: Array<{
      product_id: string;
      previous_percent: number | null;
      applied_percent: number;
    }>;
  }> {
    const res = await api.post(`/api/admin/collections/${collectionId}/add-products/`, data);
    return res.data;
  },

  // POS (Point of Sale) & In-store Counter Terminal
  async scanPosBarcode(barcode: string): Promise<PosVariant> {
    const clean = encodeURIComponent(barcode.trim());
    const res = await api.get(`/api/admin/pos/scan/${clean}/`);
    return res.data;
  },

  async checkoutPosSale(payload: PosCheckoutPayload): Promise<PosSaleResponse> {
    const res = await api.post('/api/admin/pos/sales/', payload);
    return res.data;
  },

  async updatePosSale(saleId: string, payload: PosSaleUpdatePayload): Promise<PosSaleResponse> {
    const res = await api.patch(`/api/admin/pos/sales/${saleId}/`, payload);
    return res.data;
  },

  async downloadInvoicePdf(orderRef: string): Promise<{ blob: Blob; filename: string }> {
    const res = await api.get(`/api/admin/orders/${encodeURIComponent(orderRef)}/invoice.pdf`, {
      responseType: 'blob',
    });
    let filename = `invoice-${orderRef}.pdf`;
    const disposition = res.headers['content-disposition'] || res.headers['Content-Disposition'];
    if (disposition) {
      const match = String(disposition).match(/filename="?([^";]+)"?/i);
      if (match && match[1]) {
        filename = match[1];
      }
    }
    return { blob: res.data as Blob, filename };
  },

  async exportVariantLabels(
    variantIds?: string[],
    format: 'csv' | 'tsv' = 'tsv',
    includeOutOfStock: boolean = true
  ): Promise<{ blob: Blob; filename: string; rowsCount: number }> {
    const params = new URLSearchParams();
    params.set('format', format);
    if (includeOutOfStock) {
      params.set('include_out_of_stock', '1');
    }
    const query = `?${params.toString()}`;
    const payload = variantIds && variantIds.length > 0 ? { variant_ids: variantIds } : {};
    const res = await api.post(`/api/admin/variants/export-labels/${query}`, payload, {
      responseType: 'blob',
    });
    const rowsHeader = res.headers['x-label-rows'] || res.headers['X-Label-Rows'];
    const rowsCount = rowsHeader ? parseInt(rowsHeader, 10) : 0;
    let filename = `variant-labels-${new Date().toISOString().slice(0, 10)}.${format}`;
    const disposition = res.headers['content-disposition'] || res.headers['Content-Disposition'];
    if (disposition) {
      const match = String(disposition).match(/filename="?([^";]+)"?/i);
      if (match && match[1]) {
        filename = match[1];
      }
    }
    return { blob: res.data as Blob, filename, rowsCount };
  },
};

export interface PosVariant {
  id: string;
  barcode: string;
  sku: string;
  product_id: string;
  product_title: string;
  product_slug?: string;
  price: number;
  status: string;
  availability: string;
  is_active: boolean;
  stock: number;
  reserved: number;
  sellable: number;
  is_sellable: boolean;
  options?: Array<{ option_name: string; value: string }>;
}

export interface PosCheckoutItem {
  variant_id: string;
  quantity: number;
}

export interface PosCheckoutPayload {
  client_reference: string;
  pos_terminal?: string;
  allow_reserved_override?: boolean;
  items: PosCheckoutItem[];
}

export interface PosSaleUpdatePayload {
  customer_phone?: string;
  discount_type?: 'percent' | 'flat';
  discount_value?: string;
  notes?: string;
}

export interface PosSaleResponse {
  id: string;
  order_number: string;
  status: string;
  channel: string;
  pos_terminal?: string;
  client_reference: string;
  cashier?: { id: string; name: string };
  subtotal: number;
  discount_amount: number;
  tax_amount: number;
  shipping_cost: number;
  total: number;
  customer?: { id: string | null; full_name: string; phone: string; email: string };
  customer_name?: string;
  customer_phone?: string;
  shipping_method?: string;
  placed_at: string;
  paid_at: string;
  items: Array<{
    id: string;
    product_snapshot: {
      title: string;
      options: string;
      sku: string;
      image?: string;
    };
    quantity: number;
    price: number;
    line_total: number;
  }>;
  replayed?: boolean;
}

export interface ProductReview {
  id: string;
  product_id: string;
  product_title: string;
  product_slug: string;
  product_image?: string;
  user_name: string;
  rating: number;
  text: string;
  status: 'pending' | 'approved' | 'rejected';
  created_at: string;
  updated_at?: string;
}

