// Local-only mock API server started by `npm run dev:mock`.
// Binds to loopback, refuses to run in production, and is never imported by the Next.js app.

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createMockStore, PLACEHOLDER_IMAGE } from "./mock-data.mjs";

const MODULE_DIR = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(MODULE_DIR, "../public");
const UUID_V4_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_BODY_BYTES = 1024 * 1024;
const ALLOWED_SITE_KEYS = [
  "homepage",
  "hero",
  "header",
  "footer",
  "announcement",
  "discount_section",
  "homepage_blog_section",
  "search_chips",
];

const PROVINCES = [
  { id: 1, name: "تهران", cities: [{ id: 1, name: "تهران" }, { id: 2, name: "شهریار" }, { id: 3, name: "اسلامشهر" }] },
  { id: 2, name: "البرز", cities: [{ id: 11, name: "کرج" }, { id: 12, name: "فردیس" }] },
  { id: 3, name: "اصفهان", cities: [{ id: 21, name: "اصفهان" }, { id: 22, name: "کاشان" }] },
  { id: 4, name: "فارس", cities: [{ id: 31, name: "شیراز" }, { id: 32, name: "مرودشت" }] },
  { id: 5, name: "خراسان رضوی", cities: [{ id: 41, name: "مشهد" }, { id: 42, name: "نیشابور" }] },
];

const SHIPPING_METHODS = [
  { method: "pishtaz", name: "پست پیشتاز", name_en: "Pishtaz Post", eta_days: 3 },
  { method: "vizheh", name: "ارسال ویژه", name_en: "Express Delivery", eta_days: 1 },
  { method: "pickup", name: "تحویل حضوری", name_en: "Store Pickup", eta_days: 0 },
];

function httpError(status, body) {
  const error = new Error(body?.detail || "Mock API error");
  error.status = status;
  error.body = body;
  return error;
}

function sendJson(res, status, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    ...extraHeaders,
  });
  res.end(body);
}

function setCors(req, res) {
  res.setHeader("Access-Control-Allow-Origin", req.headers.origin || "*");
  res.setHeader("Vary", "Origin");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PATCH, PUT, DELETE, OPTIONS");
  res.setHeader(
    "Access-Control-Allow-Headers",
    "Authorization, Content-Type, Accept, Accept-Language, Idempotency-Key, X-Cart-Session-Key, X-Internal-SSR-Secret"
  );
  res.setHeader("Access-Control-Expose-Headers", "Content-Disposition");
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(httpError(413, { detail: "Request body too large." }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      const contentType = String(req.headers["content-type"] || "");
      if (!contentType.includes("application/json")) {
        resolve({});
        return;
      }
      try {
        const parsed = JSON.parse(Buffer.concat(chunks).toString("utf8"));
        resolve(parsed && typeof parsed === "object" ? parsed : {});
      } catch {
        reject(httpError(400, { detail: "Invalid JSON body." }));
      }
    });
    req.on("error", reject);
  });
}

function toBase64Url(value) {
  return Buffer.from(value, "utf8").toString("base64").replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

function createToken(user, tokenType, ttlSeconds) {
  const now = Math.floor(Date.now() / 1000);
  const header = toBase64Url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = toBase64Url(
    JSON.stringify({
      token_type: tokenType,
      exp: now + ttlSeconds,
      iat: now,
      jti: `mock-${user.id}-${tokenType}-${now}`,
      user_id: user.id,
      phone_number: user.phone_number,
      is_staff: user.is_staff,
      is_superuser: user.is_superuser,
    })
  );
  return `${header}.${payload}.mock-signature`;
}

function decodeToken(token) {
  try {
    const encoded = token.split(".")[1];
    if (!encoded) return null;
    const normalized = encoded.replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(Buffer.from(normalized, "base64").toString("utf8"));
  } catch {
    return null;
  }
}

function findUserByPayload(store, payload) {
  if (!payload || !payload.user_id) return null;
  if (payload.user_id === store.admin.id) return store.admin;
  if (payload.user_id === store.customer.id) return store.customer;
  return null;
}

function getAuthUser(req, store) {
  const header = String(req.headers.authorization || "");
  const match = /^Bearer\s+(.+)$/i.exec(header);
  if (!match) return null;
  return findUserByPayload(store, decodeToken(match[1]));
}

function requireAuth(req, store) {
  const user = getAuthUser(req, store);
  if (!user) {
    throw httpError(401, { detail: "Authentication credentials were not provided." });
  }
  return user;
}

function requireAdmin(req, store) {
  const user = requireAuth(req, store);
  if (!user.is_staff && !user.is_superuser) {
    throw httpError(403, { detail: "You do not have permission to perform this action." });
  }
  return user;
}

function pageUrl(req, route, page, pageSize) {
  return `http://${req.headers.host || "127.0.0.1"}${route}?page=${page}&page_size=${pageSize}`;
}

function parsePositiveInt(value, fallback) {
  const parsed = Number.parseInt(String(value ?? ""), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function paginate(req, route, items, page, pageSize) {
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const current = Math.min(Math.max(1, page), totalPages);
  const start = (current - 1) * pageSize;
  const results = items.slice(start, start + pageSize);
  return {
    count: total,
    next: current < totalPages ? pageUrl(req, route, current + 1, pageSize) : null,
    previous: current > 1 ? pageUrl(req, route, current - 1, pageSize) : null,
    results,
  };
}

function findProductBySlugOrId(store, value) {
  const key = String(value || "").trim();
  return (
    store.products.find((product) => product.slug === key) ||
    store.products.find((product) => product.id === key) ||
    store.products.find((product) => String(product.insta_id) === key) ||
    null
  );
}

function findProductByCode(store, value) {
  const code = String(value || "").trim().toLowerCase();
  const index = store.products.findIndex((product) => {
    const meta = store.productMeta.get(product.id);
    return meta ? meta.codes.has(code) || meta.codes.has(code.toUpperCase()) : false;
  });
  return index >= 0 ? store.products[index] : null;
}

function findVariant(store, variantId) {
  const key = String(variantId || "").trim();
  for (const product of store.products) {
    const variant = product.variants.find((item) => item.id === key);
    if (variant) return { product, variant };
  }
  return null;
}

function findOrder(store, lookup) {
  const key = String(lookup || "").trim();
  return store.orders.find((order) => order.id === key || order.order_number === key) || null;
}

function activeEntryList(store) {
  return store.products.map((detail, index) => ({
    detail,
    card: store.productCards[index],
    meta: store.productMeta.get(detail.id),
  }));
}

function filterEntries(store, params) {
  let entries = activeEntryList(store);

  const query = String(params.get("q") || params.get("search") || "").trim().toLowerCase();
  if (query) {
    entries = entries.filter(({ meta }) => meta.searchText.includes(query));
  }

  const code = String(params.get("code") || "").trim().toLowerCase();
  if (code) {
    entries = entries.filter(({ meta }) => meta.codes.has(code) || meta.codes.has(code.toUpperCase()));
  }

  const category = String(params.get("category") || "").trim();
  if (category) {
    entries = entries.filter(({ detail, meta }) => {
      const root = store.categories.byId.get(meta.rootCategoryId);
      return (
        detail.category_slug === category ||
        detail.category_id === category ||
        (root && (root.slug === category || root.id === category))
      );
    });
  }

  const collection = String(params.get("collection") || "").trim();
  if (collection) {
    entries = entries.filter(({ meta }) => meta.collectionSlugs.includes(collection));
  }

  const minPrice = Number(params.get("min_price")) || 0;
  const maxPrice = Number(params.get("max_price")) || 0;
  if (minPrice > 0) entries = entries.filter(({ meta }) => meta.effectivePrice >= minPrice);
  if (maxPrice > 0) entries = entries.filter(({ meta }) => meta.effectivePrice <= maxPrice);

  const hasDiscount = params.get("has_discount");
  if (hasDiscount === "true" || hasDiscount === "1") {
    entries = entries.filter(({ detail }) => detail.is_discount_active);
  } else if (hasDiscount === "false" || hasDiscount === "0") {
    entries = entries.filter(({ detail }) => !detail.is_discount_active);
  }
  if (params.get("exclude_discounted") === "true") {
    entries = entries.filter(({ detail }) => !detail.is_discount_active);
  }

  const inStock = params.get("in_stock");
  if (inStock === "true" || inStock === "1") {
    entries = entries.filter(({ detail }) => detail.stock_quantity > 0);
  } else if (inStock === "false" || inStock === "0") {
    entries = entries.filter(({ detail }) => detail.stock_quantity <= 0);
  }

  const sizeParam = String(params.get("size") || "").trim();
  if (sizeParam) {
    const wanted = sizeParam.split(",").map((value) => value.trim().toLowerCase()).filter(Boolean);
    entries = entries.filter(({ meta }) =>
      meta.sizes.some((size) => wanted.includes(String(size).toLowerCase()))
    );
  }

  const optionsParam = params.get("options");
  if (optionsParam) {
    try {
      const selected = JSON.parse(optionsParam);
      if (selected && typeof selected === "object") {
        const wantedSizes = Object.entries(selected)
          .filter(([name]) => ["size", "سایز"].includes(name.toLowerCase()))
          .flatMap(([, values]) => (Array.isArray(values) ? values : []))
          .map((value) => String(value).toLowerCase());
        if (wantedSizes.length > 0) {
          entries = entries.filter(({ meta }) =>
            meta.sizes.some((size) => wantedSizes.includes(String(size).toLowerCase()))
          );
        }
      }
    } catch {
      // Ignore malformed options JSON, matching a lenient filter.
    }
  }

  const sort = String(params.get("sort") || params.get("ordering") || "newest").toLowerCase();
  const sorted = [...entries];
  const byNewest = (a, b) => new Date(b.detail.created_at).getTime() - new Date(a.detail.created_at).getTime();

  if (sort === "price_asc" || sort === "price") {
    sorted.sort((a, b) => a.meta.effectivePrice - b.meta.effectivePrice);
  } else if (sort === "price_desc" || sort === "-price") {
    sorted.sort((a, b) => b.meta.effectivePrice - a.meta.effectivePrice);
  } else if (sort === "best_selling" || sort === "trending" || sort === "popularity") {
    const salesByProduct = new Map();
    for (const order of store.orders) {
      for (const item of order.items) {
        salesByProduct.set(item.product_id, (salesByProduct.get(item.product_id) || 0) + item.quantity);
      }
    }
    sorted.sort((a, b) => {
      const diff = (salesByProduct.get(b.detail.id) || 0) - (salesByProduct.get(a.detail.id) || 0);
      return diff !== 0 ? diff : byNewest(a, b);
    });
  } else {
    sorted.sort(byNewest);
  }

  return sorted;
}

function buildFacets(store) {
  const entries = activeEntryList(store);
  const prices = entries.map(({ meta }) => meta.effectivePrice);
  const sizes = [...new Set(entries.flatMap(({ meta }) => meta.sizes))];
  return {
    categories: store.categories.flat.map((category) => ({
      id: category.id,
      name: category.name,
      slug: category.slug,
    })),
    collections: store.collections.map((collection) => ({
      id: collection.id,
      name: collection.name,
      slug: collection.slug,
    })),
    price_range: {
      min: prices.length > 0 ? String(Math.min(...prices)) : null,
      max: prices.length > 0 ? String(Math.max(...prices)) : null,
    },
    options: sizes.length > 0 ? [{ name: "سایز", values: sizes }] : [],
  };
}

function collectionList(store) {
  return store.collections.map((collection) => {
    const item = { ...collection };
    delete item.products;
    return item;
  });
}

function cartKeyFromRequest(req, url, body, store) {
  const rawKey =
    req.headers["x-cart-session-key"] ||
    url.searchParams.get("session_key") ||
    (body && typeof body.session_key === "string" ? body.session_key : "");
  const user = getAuthUser(req, store);

  if (rawKey && String(rawKey).trim()) {
    const key = String(rawKey).trim();
    if (!UUID_V4_RE.test(key)) {
      throw httpError(400, { detail: "Invalid cart session key.", code: "invalid_cart_session_key" });
    }
    return `guest:${key.toLowerCase()}`;
  }
  if (user) return `user:${user.id}`;
  return "guest:anonymous";
}

function getCart(store, key) {
  if (!store.carts.has(key)) {
    store.carts.set(key, { id: `cart-${key}`, items: [], coupon: null });
  }
  return store.carts.get(key);
}

function cartPayload(cart) {
  const subtotal = cart.items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  let discountAmount = 0;
  if (cart.coupon) {
    discountAmount =
      cart.coupon.discount_type === "percent"
        ? Math.floor((subtotal * cart.coupon.discount_value) / 100)
        : Math.min(Number(cart.coupon.discount_value) || 0, subtotal);
  }
  return {
    id: cart.id,
    items: cart.items,
    coupon: cart.coupon,
    coupon_code: cart.coupon?.code || null,
    subtotal,
    discount_amount: discountAmount,
    total: Math.max(0, subtotal - discountAmount),
    item_count: cart.items.reduce((sum, item) => sum + item.quantity, 0),
  };
}

function wishlistPayload(store) {
  const items = store.userExtras.wishlist
    .map((productId) => store.products.find((product) => product.id === productId))
    .filter(Boolean)
    .map((product) => ({
      product_id: product.id,
      product_name: product.title,
      product_price: product.discount_price ?? product.price,
      product_image: PLACEHOLDER_IMAGE,
      category: product.category,
    }));
  return { items };
}

function orderItemFromCartItem(item) {
  return {
    id: item.id,
    product_id: item.product_id,
    product_slug: item.product_slug,
    product_title: item.product_title,
    product_name: item.product_title,
    variant_id: item.variant_id,
    sku: item.variant?.sku || "",
    size: item.option_details || "",
    quantity: item.quantity,
    price: item.price,
    unit_price: item.price,
    line_total: item.price * item.quantity,
    product_snapshot: {
      title: item.product_title,
      options: item.option_details,
      image: { url: PLACEHOLDER_IMAGE },
    },
  };
}

function buildNewOrder(store, req, body) {
  const user = getAuthUser(req, store) || store.customer;
  const shippingMethod = String(body.shipping_method || "pishtaz");
  const address =
    store.userExtras.addresses.find((item) => item.id === body.address_id) ||
    store.userExtras.addresses[0];

  let items = [];
  try {
    const cart = getCart(store, cartKeyFromRequest(req, new URL(req.url, "http://127.0.0.1"), body, store));
    items = cart.items.map(orderItemFromCartItem);
    cart.items = [];
    cart.coupon = null;
  } catch {
    items = [];
  }

  if (items.length === 0) {
    const product = store.products[0];
    const variant = product.variants.find((item) => item.inventory.available_quantity > 0) || product.variants[0];
    const price = product.discount_price ?? product.price;
    items = [
      {
        id: `oi-new-1`,
        product_id: product.id,
        product_slug: product.slug,
        product_title: product.title,
        product_name: product.title,
        variant_id: variant.id,
        sku: variant.sku,
        size: `سایز: ${variant.options[0]?.value || "Free"}`,
        quantity: 1,
        price,
        unit_price: price,
        line_total: price,
        product_snapshot: {
          title: product.title,
          options: `سایز: ${variant.options[0]?.value || "Free"}`,
          image: { url: PLACEHOLDER_IMAGE },
        },
      },
    ];
  }

  const subtotal = items.reduce((sum, item) => sum + item.line_total, 0);
  const shippingCost = shippingMethod === "pickup" ? 0 : shippingMethod === "vizheh" ? 120000 : 65000;
  const now = new Date().toISOString();
  const sequence = store.orders.length + 1;

  return {
    id: `ord-new-${Date.now()}`,
    order_number: `MAVI-${3000 + sequence}`,
    user_id: user.id,
    customer_name: address?.recipient_name || `${user.first_name} ${user.last_name}`.trim(),
    customer_phone: address?.recipient_phone || user.phone_number,
    customer_email: user.email || "",
    shipping_address: address
      ? {
          full_name: address.recipient_name,
          phone: address.recipient_phone,
          province: address.province_name,
          city: address.city_name,
          address: `${address.street}، پلاک ${address.building_no}`,
          postal_code: address.postal_code,
          type: shippingMethod === "pickup" ? "pickup" : "home",
        }
      : {
          full_name: user.phone_number,
          phone: user.phone_number,
          province: "تهران",
          city: "تهران",
          address: "تحویل حضوری در فروشگاه ماوی",
          postal_code: "",
          type: "pickup",
        },
    status: "pending",
    channel: "online",
    shipping_method: shippingMethod,
    items,
    items_count: items.length,
    subtotal,
    discount_amount: 0,
    shipping_cost: shippingCost,
    total: subtotal + shippingCost,
    total_amount: subtotal + shippingCost,
    placed_at: now,
    created_at: now,
    updated_at: now,
    paid_at: null,
    payment_info: null,
    note: "",
  };
}

async function handleRequest(req, res, store) {
  setCors(req, res);
  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }

  const url = new URL(req.url, "http://127.0.0.1");
  const route = url.pathname.replace(/\/+$/, "") || "/";
  const method = req.method || "GET";
  const params = url.searchParams;

  try {
    // Local placeholder image (order rows prefix relative media paths with the API base URL).
    if (method === "GET" && (route === PLACEHOLDER_IMAGE || route === "/media/placeholder.webp")) {
      const imagePath = path.join(PUBLIC_DIR, "placeholder.webp");
      if (fs.existsSync(imagePath)) {
        res.writeHead(200, { "Content-Type": "image/webp", "Cache-Control": "public, max-age=3600" });
        fs.createReadStream(imagePath).pipe(res);
        return;
      }
    }

    // ---------- Auth ----------
    if (route === "/api/auth/login" && method === "POST") {
      const body = await readBody(req);
      const phone = String(body.phone_number || "").trim();
      const password = String(body.password || "");
      if (!phone || !password) {
        throw httpError(400, { detail: "Phone number and password are required." });
      }
      const user = phone === store.admin.phone_number ? store.admin : store.customer;
      return sendJson(res, 200, {
        access: createToken(user, "access", 30 * 24 * 3600),
        refresh: createToken(user, "refresh", 60 * 24 * 3600),
        user: { ...user },
      });
    }

    if (route === "/api/auth/token/refresh" && method === "POST") {
      const body = await readBody(req);
      const payload = decodeToken(String(body.refresh || ""));
      const user = findUserByPayload(store, payload);
      if (!user) {
        return sendJson(res, 401, { detail: "Token is invalid or expired", code: "token_not_valid" });
      }
      return sendJson(res, 200, {
        access: createToken(user, "access", 30 * 24 * 3600),
        refresh: createToken(user, "refresh", 60 * 24 * 3600),
      });
    }

    if (route === "/api/auth/logout" && method === "POST") {
      return sendJson(res, 200, { detail: "Successfully logged out." });
    }

    if (route === "/api/auth/otp/request" && method === "POST") {
      return sendJson(res, 200, { detail: "OTP code sent.", message: "کد تایید ارسال شد" });
    }

    if (route === "/api/auth/otp/verify" && method === "POST") {
      return sendJson(res, 200, { detail: "Phone verified." });
    }

    if (route === "/api/auth/change-password" && method === "POST") {
      requireAuth(req, store);
      return sendJson(res, 200, { detail: "Password changed." });
    }

    // ---------- Users ----------
    if (route === "/api/users/me") {
      const user = requireAuth(req, store);
      if (method === "GET") {
        return sendJson(res, 200, { ...user });
      }
      if (method === "PATCH" || method === "PUT") {
        const body = await readBody(req);
        const editable = ["first_name", "last_name", "email", "birth_date", "national_id"];
        for (const key of editable) {
          if (key in body) user[key] = body[key];
        }
        return sendJson(res, 200, { ...user });
      }
    }

    if (route === "/api/users/me/addresses") {
      requireAuth(req, store);
      if (method === "GET") {
        return sendJson(res, 200, store.userExtras.addresses);
      }
      if (method === "POST") {
        const body = await readBody(req);
        const province = PROVINCES.find((item) => item.id === Number(body.province_id));
        const city = province?.cities.find((item) => item.id === Number(body.city_id));
        const address = {
          id: `addr-${Date.now()}`,
          recipient_name: String(body.recipient_name || ""),
          recipient_phone: String(body.recipient_phone || ""),
          province_id: Number(body.province_id) || 1,
          province_name: province?.name || "تهران",
          city_id: Number(body.city_id) || 1,
          city_name: city?.name || "تهران",
          street: String(body.street || ""),
          building_no: String(body.building_no || ""),
          postal_code: String(body.postal_code || ""),
          is_default: Boolean(body.is_default),
          created_at: new Date().toISOString(),
        };
        if (address.is_default) {
          store.userExtras.addresses.forEach((item) => {
            item.is_default = false;
          });
        }
        store.userExtras.addresses.push(address);
        return sendJson(res, 201, address);
      }
    }

    let match = route.match(/^\/api\/users\/me\/addresses\/([^/]+)$/);
    if (match) {
      requireAuth(req, store);
      const address = store.userExtras.addresses.find((item) => item.id === match[1]);
      if (!address) throw httpError(404, { detail: "Address not found." });
      if (method === "PATCH") {
        const body = await readBody(req);
        Object.assign(address, body, { id: address.id });
        return sendJson(res, 200, address);
      }
      if (method === "DELETE") {
        store.userExtras.addresses = store.userExtras.addresses.filter((item) => item.id !== match[1]);
        return sendJson(res, 200, { detail: "Address deleted." });
      }
    }

    match = route.match(/^\/api\/users\/me\/addresses\/([^/]+)\/default$/);
    if (match && method === "POST") {
      requireAuth(req, store);
      const address = store.userExtras.addresses.find((item) => item.id === match[1]);
      if (!address) throw httpError(404, { detail: "Address not found." });
      store.userExtras.addresses.forEach((item) => {
        item.is_default = item.id === address.id;
      });
      return sendJson(res, 200, address);
    }

    if ((route === "/api/users/me/change_phone" || route === "/api/users/me/confirm_phone") && method === "POST") {
      requireAuth(req, store);
      return sendJson(res, 200, { detail: "Phone updated." });
    }

    // ---------- Wishlist ----------
    if (route === "/api/wishlist" && method === "GET") {
      requireAuth(req, store);
      return sendJson(res, 200, wishlistPayload(store));
    }
    if (route === "/api/wishlist/add_item" && method === "POST") {
      requireAuth(req, store);
      const body = await readBody(req);
      const productId = String(body.product_id || "");
      if (productId && !store.userExtras.wishlist.includes(productId)) {
        store.userExtras.wishlist.push(productId);
      }
      return sendJson(res, 200, wishlistPayload(store));
    }
    if (route === "/api/wishlist/remove-item" && method === "POST") {
      requireAuth(req, store);
      const body = await readBody(req);
      store.userExtras.wishlist = store.userExtras.wishlist.filter((id) => id !== String(body.product_id || ""));
      return sendJson(res, 200, wishlistPayload(store));
    }

    // ---------- Notifications ----------
    if (route === "/api/notifications" && method === "GET") {
      const user = getAuthUser(req, store);
      const notifications = user ? store.userExtras.notifications : [];
      return sendJson(res, 200, {
        notifications,
        unread_count: notifications.filter((item) => !item.is_read).length,
      });
    }
    if (route === "/api/notifications/mark-read" && method === "POST") {
      requireAuth(req, store);
      const body = await readBody(req);
      const notification = store.userExtras.notifications.find((item) => item.id === body.notification_id);
      if (notification) notification.is_read = true;
      return sendJson(res, 200, { detail: "Notification marked as read." });
    }
    if (route === "/api/notifications/mark-all-read" && method === "POST") {
      requireAuth(req, store);
      store.userExtras.notifications.forEach((item) => {
        item.is_read = true;
      });
      return sendJson(res, 200, { detail: "All notifications marked as read." });
    }
    if (route === "/api/notifications/preferences") {
      requireAuth(req, store);
      if (method === "GET") return sendJson(res, 200, { ...store.userExtras.notificationPreferences });
      if (method === "PATCH" || method === "PUT") {
        const body = await readBody(req);
        Object.assign(store.userExtras.notificationPreferences, body);
        return sendJson(res, 200, { ...store.userExtras.notificationPreferences });
      }
    }

    // ---------- Stock alerts ----------
    if (route === "/api/stock-alerts") {
      requireAuth(req, store);
      if (method === "GET") return sendJson(res, 200, store.userExtras.stockAlerts);
      if (method === "POST") {
        const body = await readBody(req);
        const found = findVariant(store, body.variant_id);
        if (!found) throw httpError(404, { detail: "Variant not found." });
        const alert = {
          id: `alert-${Date.now()}`,
          variant_id: found.variant.id,
          sku: found.variant.sku,
          product_id: found.product.id,
          product_title: found.product.title,
          product_slug: found.product.slug,
          options: [{ option_name: "سایز", value: found.variant.options[0]?.value || "Free" }],
          in_stock_now: found.variant.inventory.available_quantity > 0,
          current_sellable: found.variant.inventory.available_quantity,
          last_notified_at: null,
          created_at: new Date().toISOString(),
        };
        store.userExtras.stockAlerts.unshift(alert);
        return sendJson(res, 201, alert);
      }
    }
    match = route.match(/^\/api\/stock-alerts\/([^/]+)$/);
    if (match && method === "DELETE") {
      requireAuth(req, store);
      store.userExtras.stockAlerts = store.userExtras.stockAlerts.filter((item) => item.id !== match[1]);
      return sendJson(res, 200, { detail: "Stock alert removed." });
    }

    // ---------- Cart ----------
    if (route === "/api/cart" && method === "GET") {
      const key = cartKeyFromRequest(req, url, {}, store);
      return sendJson(res, 200, cartPayload(getCart(store, key)));
    }
    if (route === "/api/cart/add_item" && method === "POST") {
      const body = await readBody(req);
      const key = cartKeyFromRequest(req, url, body, store);
      const cart = getCart(store, key);
      const found = findVariant(store, body.variant_id);
      if (!found) throw httpError(404, { detail: "Variant not found." });
      const { product, variant } = found;
      if ((variant.inventory?.available_quantity ?? 0) <= 0) {
        throw httpError(400, { detail: "This variant is out of stock.", code: "out_of_stock" });
      }
      const quantity = Math.max(1, Number(body.quantity) || 1);
      const existing = cart.items.find((item) => item.variant_id === variant.id);
      if (existing) {
        existing.quantity += quantity;
      } else {
        const price = product.discount_price ?? product.price;
        cart.items.push({
          id: `ci-${variant.id}`,
          variant_id: variant.id,
          product_id: product.id,
          product_slug: product.slug,
          product_title: product.title,
          name: product.title,
          price,
          image: { url: PLACEHOLDER_IMAGE },
          option_details: `سایز: ${variant.options[0]?.value || "Free"}`,
          quantity,
          weight: variant.weight || 450,
          variant: { id: variant.id, sku: variant.sku, weight: variant.weight || 450 },
        });
      }
      return sendJson(res, 200, cartPayload(cart));
    }
    if (route === "/api/cart/update-quantity" && method === "POST") {
      const body = await readBody(req);
      const key = cartKeyFromRequest(req, url, body, store);
      const cart = getCart(store, key);
      const quantity = Math.max(0, Number(body.quantity) || 0);
      const existing = cart.items.find((item) => item.variant_id === body.variant_id);
      if (existing) {
        if (quantity <= 0) {
          cart.items = cart.items.filter((item) => item.variant_id !== body.variant_id);
        } else {
          existing.quantity = quantity;
        }
      }
      return sendJson(res, 200, cartPayload(cart));
    }
    if (route === "/api/cart/remove-item" && method === "POST") {
      const body = await readBody(req);
      const key = cartKeyFromRequest(req, url, body, store);
      const cart = getCart(store, key);
      cart.items = cart.items.filter((item) => item.variant_id !== body.variant_id);
      return sendJson(res, 200, cartPayload(cart));
    }
    if (route === "/api/cart/clear" && method === "POST") {
      const body = await readBody(req);
      const key = cartKeyFromRequest(req, url, body, store);
      const cart = getCart(store, key);
      cart.items = [];
      cart.coupon = null;
      return sendJson(res, 200, cartPayload(cart));
    }
    if (route === "/api/cart/apply-coupon" && method === "POST") {
      const body = await readBody(req);
      const key = cartKeyFromRequest(req, url, body, store);
      const cart = getCart(store, key);
      const code = String(body.code || "").trim().toUpperCase();
      if (code !== "MAVI10") {
        throw httpError(400, { detail: "Invalid coupon code.", code: "invalid_coupon" });
      }
      const payload = cartPayload(cart);
      cart.coupon = {
        code,
        discount_type: "percent",
        discount_value: 10,
        discount_amount: Math.floor(payload.subtotal * 0.1),
      };
      return sendJson(res, 200, { ...cartPayload(cart), coupon: { ...cart.coupon }, discount_amount: cart.coupon.discount_amount });
    }
    if (route === "/api/cart/remove-coupon" && method === "POST") {
      const body = await readBody(req);
      const key = cartKeyFromRequest(req, url, body, store);
      const cart = getCart(store, key);
      cart.coupon = null;
      return sendJson(res, 200, cartPayload(cart));
    }
    if (route === "/api/cart/merge" && method === "POST") {
      const body = await readBody(req);
      const user = requireAuth(req, store);
      const guestKeyRaw = String(body.session_key || "").trim();
      if (guestKeyRaw && UUID_V4_RE.test(guestKeyRaw)) {
        const guestCart = getCart(store, `guest:${guestKeyRaw.toLowerCase()}`);
        const userCart = getCart(store, `user:${user.id}`);
        for (const item of guestCart.items) {
          const existing = userCart.items.find((entry) => entry.variant_id === item.variant_id);
          if (existing) existing.quantity += item.quantity;
          else userCart.items.push({ ...item });
        }
        guestCart.items = [];
      }
      return sendJson(res, 200, cartPayload(getCart(store, `user:${user.id}`)));
    }

    // ---------- Orders (customer) ----------
    if (route === "/api/orders/checkout" && method === "POST") {
      const body = await readBody(req);
      const idempotencyKey = String(req.headers["idempotency-key"] || "").trim();
      if (idempotencyKey && store.checkoutIdempotency.has(idempotencyKey)) {
        return sendJson(res, 200, store.checkoutIdempotency.get(idempotencyKey));
      }
      const order = buildNewOrder(store, req, body);
      store.orders.unshift(order);
      if (idempotencyKey) {
        store.checkoutIdempotency.set(idempotencyKey, order);
      }
      return sendJson(res, 201, order);
    }

    if (route === "/api/orders" && method === "GET") {
      const user = requireAuth(req, store);
      const orders = store.orders.filter((order) => order.user_id === user.id);
      const page = parsePositiveInt(params.get("page"), 1);
      const pageSize = Math.min(parsePositiveInt(params.get("page_size"), 20), 20);
      return sendJson(res, 200, paginate(req, route, orders, page, pageSize));
    }

    match = route.match(/^\/api\/orders\/([^/]+)$/);
    if (match && method === "GET") {
      requireAuth(req, store);
      const order = findOrder(store, decodeURIComponent(match[1]));
      if (!order) throw httpError(404, { detail: "Order not found.", code: "order_not_found" });
      return sendJson(res, 200, order);
    }

    // ---------- Payments ----------
    if (route === "/api/payments/initiate" && method === "POST") {
      const body = await readBody(req);
      const order = findOrder(store, body.order_id);
      if (!order) throw httpError(404, { detail: "Order not found.", code: "order_not_found" });
      const now = new Date().toISOString();
      const payment = {
        id: `pay-${Date.now()}`,
        status: "succeeded",
        gateway: String(body.gateway || "zarinpal"),
        gateway_name: "زرین‌پال",
        tracking_code: `ZP-${Date.now().toString().slice(-8)}`,
        amount: order.total,
        paid_at: now,
      };
      order.status = "paid";
      order.paid_at = now;
      order.payment_info = payment;
      return sendJson(res, 200, {
        id: payment.id,
        order_id: order.id,
        order_number: order.order_number,
        authority: `MOCK-AUTH-${Date.now()}`,
        amount: order.total,
        gateway: payment.gateway,
        status: "succeeded",
        gateway_reference: `MOCK-REF-${Date.now().toString().slice(-6)}`,
        created_at: now,
        redirect_url: null,
      });
    }

    // ---------- Geo & shipping ----------
    if (route === "/api/geo" && method === "GET") {
      return sendJson(res, 200, { provinces: PROVINCES.map(({ id, name }) => ({ id, name })) });
    }
    match = route.match(/^\/api\/geo\/provinces\/(\d+)\/cities$/);
    if (match && method === "GET") {
      const province = PROVINCES.find((item) => item.id === Number(match[1]));
      return sendJson(res, 200, {
        province_id: Number(match[1]),
        cities: province ? province.cities : [],
      });
    }
    if (route === "/api/shipping/methods" && method === "GET") {
      return sendJson(res, 200, { default_method: "pishtaz", methods: SHIPPING_METHODS });
    }
    if (route === "/api/shipping/quote" && method === "GET") {
      const options = [
        { method: "pishtaz", name: "پست پیشتاز", name_en: "Pishtaz Post", eta_days: 3, zone: "intra", base_fare: 65000, surcharge: 0, surcharge_percent: 0, insurance: 0, total: 65000, currency: "Toman" },
        { method: "vizheh", name: "ارسال ویژه", name_en: "Express Delivery", eta_days: 1, zone: "intra", base_fare: 120000, surcharge: 0, surcharge_percent: 0, insurance: 0, total: 120000, currency: "Toman" },
        { method: "pickup", name: "تحویل حضوری", name_en: "Store Pickup", eta_days: 0, zone: "intra", base_fare: 0, surcharge: 0, surcharge_percent: 0, insurance: 0, total: 0, currency: "Toman" },
      ];
      return sendJson(res, 200, {
        province: "تهران",
        zone: "intra",
        weight_grams: 900,
        default_method: "pishtaz",
        selected: options[0],
        options,
      });
    }

    // ---------- CMS site content (public) ----------
    match = route.match(/^\/api\/site-content\/([^/]+)$/);
    if (match && method === "GET") {
      const key = decodeURIComponent(match[1]);
      if (!(key in store.siteContent)) {
        throw httpError(404, { detail: `Unknown key '${key}'.` });
      }
      return sendJson(res, 200, { [key]: store.siteContent[key] });
    }

    // ---------- Categories (public) ----------
    if (route === "/api/categories" && method === "GET") {
      return sendJson(res, 200, store.categories.tree);
    }
    if (route === "/api/categories/flat" && method === "GET") {
      return sendJson(
        res,
        200,
        store.categories.flat.map((category) => ({
          id: category.id,
          name: category.name,
          slug: category.slug,
          parent_id: category.parent_id,
          is_active: category.is_active,
        }))
      );
    }
    match = route.match(/^\/api\/categories\/([^/]+)$/);
    if (match && method === "GET") {
      const category = store.categories.bySlug.get(decodeURIComponent(match[1])) || store.categories.byId.get(match[1]);
      if (!category) throw httpError(404, { detail: "Not found." });
      return sendJson(res, 200, category);
    }

    // ---------- Collections (public) ----------
    if (route === "/api/collections" && method === "GET") {
      return sendJson(res, 200, collectionList(store));
    }
    if (route === "/api/store-collections" && method === "GET") {
      return sendJson(res, 200, []);
    }
    match = route.match(/^\/api\/collections\/([^/]+)$/);
    if (match && method === "GET") {
      const key = decodeURIComponent(match[1]);
      const collection = store.collections.find((item) => item.slug === key || item.id === key);
      if (!collection) throw httpError(404, { detail: "Not found." });
      return sendJson(res, 200, collection);
    }

    // ---------- Products ----------
    if (route === "/api/products" && method === "GET") {
      const entries = filterEntries(store, params);
      const page = parsePositiveInt(params.get("page"), 1);
      const pageSize = Math.min(parsePositiveInt(params.get("page_size"), 20), 20);
      return sendJson(res, 200, paginate(req, route, entries.map((entry) => entry.card), page, pageSize));
    }

    match = route.match(/^\/api\/products\/by-code\/([^/]+)$/);
    if (match && method === "GET") {
      const product = findProductByCode(store, decodeURIComponent(match[1]));
      if (!product) throw httpError(404, { detail: "Not found." });
      return sendJson(res, 200, product);
    }

    match = route.match(/^\/api\/products\/([^/]+)\/(options|variants|reviews|related|complete-look)$/);
    if (match) {
      const product = findProductBySlugOrId(store, decodeURIComponent(match[1]));
      if (!product) throw httpError(404, { detail: "Not found." });
      const action = match[2];
      if (action === "options" && method === "GET") return sendJson(res, 200, product.options);
      if (action === "variants" && method === "GET") return sendJson(res, 200, product.variants);
      if (action === "complete-look" && method === "GET") return sendJson(res, 200, product.complete_look || []);
      if (action === "related" && method === "GET") {
        const limit = parsePositiveInt(params.get("limit"), 8);
        return sendJson(res, 200, (product.related_products || []).slice(0, limit));
      }
      if (action === "reviews" && method === "GET") {
        return sendJson(res, 200, store.reviewsByProductId.get(product.id) || []);
      }
      if (action === "reviews" && method === "POST") {
        const user = requireAuth(req, store);
        const body = await readBody(req);
        const reviews = store.reviewsByProductId.get(product.id) || [];
        const review = {
          id: `rev-${Date.now()}`,
          user_name: `${user.first_name || ""} ${user.last_name || ""}`.trim() || user.phone_number,
          rating: Math.min(5, Math.max(1, Number(body.rating) || 5)),
          text: String(body.text || body.comment || "").trim(),
          product_id: product.id,
          status: "approved",
          created_at: new Date().toISOString(),
        };
        reviews.unshift(review);
        store.reviewsByProductId.set(product.id, reviews);
        product.reviews_count = reviews.length;
        product.average_rating = Number(
          (reviews.reduce((sum, item) => sum + item.rating, 0) / reviews.length).toFixed(1)
        );
        return sendJson(res, 201, review);
      }
    }

    match = route.match(/^\/api\/products\/([^/]+)$/);
    if (match && method === "GET") {
      const product = findProductBySlugOrId(store, decodeURIComponent(match[1]));
      if (!product) throw httpError(404, { detail: "Not found." });
      return sendJson(res, 200, product);
    }

    // ---------- Search ----------
    if ((route === "/api/search/products" || route === "/api/search") && method === "GET") {
      const entries = filterEntries(store, params);
      const page = parsePositiveInt(params.get("page"), 1);
      const pageSize = Math.min(parsePositiveInt(params.get("page_size"), 20), 20);
      const total = entries.length;
      const totalPages = Math.max(1, Math.ceil(total / pageSize));
      const current = Math.min(Math.max(1, page), totalPages);
      const start = (current - 1) * pageSize;
      return sendJson(res, 200, {
        products: entries.slice(start, start + pageSize).map((entry) => entry.card),
        filters: buildFacets(store),
        pagination: {
          page: current,
          current_page: current,
          page_size: pageSize,
          total_pages: totalPages,
          total_count: total,
        },
      });
    }

    // ---------- Blog ----------
    if (route === "/api/blog/posts/homepage-section" && method === "GET") {
      return sendJson(res, 200, store.blog.homepageSection);
    }
    if (route === "/api/blog/tags" && method === "GET") {
      return sendJson(res, 200, store.blog.tags);
    }
    if (route === "/api/blog/posts" && method === "GET") {
      const page = parsePositiveInt(params.get("page"), 1);
      const pageSize = parsePositiveInt(params.get("page_size"), 9);
      return sendJson(res, 200, paginate(req, route, store.blog.posts, page, pageSize));
    }
    match = route.match(/^\/api\/blog\/posts\/([^/]+)$/);
    if (match && method === "GET") {
      const slug = decodeURIComponent(match[1]);
      const post = store.blog.posts.find((item) => item.slug === slug);
      if (!post) throw httpError(404, { detail: "Not found." });
      return sendJson(res, 200, {
        ...post,
        body_html: `<p>${post.excerpt}</p>`,
        has_language: true,
        slugs: { fa: post.slug },
        canonical_url: `/blog/${post.slug}`,
      });
    }

    // ---------- Admin ----------
    if (route.startsWith("/api/admin/")) {
      requireAdmin(req, store);
    }

    if (route === "/api/admin/orders" && method === "GET") {
      const page = parsePositiveInt(params.get("page"), 1);
      const pageSize = Math.min(parsePositiveInt(params.get("page_size"), 50), 100);
      return sendJson(res, 200, paginate(req, route, store.orders, page, pageSize));
    }

    match = route.match(/^\/api\/admin\/orders\/([^/]+)\/transition$/);
    if (match && method === "POST") {
      const body = await readBody(req);
      const order = findOrder(store, decodeURIComponent(match[1]));
      if (!order) throw httpError(404, { detail: "Order not found.", code: "order_not_found" });
      const nextStatus = String(body.status || "");
      const allowed = ["pending", "awaiting_payment", "paid", "packing", "shipping", "delivered", "cancelled", "returned", "refunded"];
      if (!allowed.includes(nextStatus)) {
        throw httpError(400, { detail: "Invalid status.", code: "invalid_status" });
      }
      order.status = nextStatus;
      order.updated_at = new Date().toISOString();
      return sendJson(res, 200, order);
    }

    match = route.match(/^\/api\/admin\/orders\/([^/]+)$/);
    if (match && method === "GET") {
      const order = findOrder(store, decodeURIComponent(match[1]));
      if (!order) throw httpError(404, { detail: "Order not found.", code: "order_not_found" });
      return sendJson(res, 200, order);
    }

    if (route === "/api/admin/cms/site-content") {
      if (method === "GET") {
        return sendJson(
          res,
          200,
          Object.entries(store.siteContent).map(([key, content]) => ({ [key]: content }))
        );
      }
      if (method === "POST") {
        const body = await readBody(req);
        const key = String(body.key || "");
        if (!ALLOWED_SITE_KEYS.includes(key)) {
          throw httpError(400, { detail: `Unknown key '${key}'. Allowed: ${ALLOWED_SITE_KEYS.join(", ")}.` });
        }
        store.siteContent[key] = body.content ?? {};
        return sendJson(res, 201, { [key]: store.siteContent[key] });
      }
    }

    match = route.match(/^\/api\/admin\/cms\/site-content\/([^/]+)$/);
    if (match) {
      const key = decodeURIComponent(match[1]);
      if (!ALLOWED_SITE_KEYS.includes(key)) {
        throw httpError(400, { detail: `Unknown key '${key}'.` });
      }
      if (method === "PATCH") {
        const body = await readBody(req);
        store.siteContent[key] = body.content ?? {};
        return sendJson(res, 200, { [key]: store.siteContent[key] });
      }
      if (method === "DELETE") {
        store.siteContent[key] = {};
        return sendJson(res, 200, { message: `Site content '${key}' deleted.` });
      }
    }

    if (route === "/api/admin/cms/pages" && method === "GET") {
      return sendJson(res, 200, { count: 0, next: null, previous: null, results: [] });
    }

    if (route === "/api/admin/categories") {
      if (method === "GET") {
        return sendJson(
          res,
          200,
          store.categories.flat.map((category) => ({
            ...category,
            product_count: store.products.filter((product) => product.category_id === category.id).length,
          }))
        );
      }
      if (method === "POST") {
        const body = await readBody(req);
        const id = `cat-${Date.now()}`;
        const category = {
          id,
          name: String(body.name || "دسته‌بندی جدید"),
          slug: String(body.slug || id),
          description: String(body.description || ""),
          image: PLACEHOLDER_IMAGE,
          is_active: true,
          parent_id: body.parent_id || null,
          seo_metadata: body.seo_metadata || {},
          meta_title: body.meta_title || "",
          meta_description: body.meta_description || "",
          canonical_url: `/categories/${body.slug || id}`,
          hreflang: {},
          children: [],
        };
        store.categories.flat.push(category);
        store.categories.byId.set(id, category);
        store.categories.bySlug.set(category.slug, category);
        store.categories.tree.push(category);
        return sendJson(res, 201, category);
      }
    }

    match = route.match(/^\/api\/admin\/categories\/([^/]+)$/);
    if (match) {
      const category = store.categories.byId.get(match[1]);
      if (!category) throw httpError(404, { detail: "Category not found." });
      if (method === "GET") {
        return sendJson(res, 200, category);
      }
      if (method === "PATCH" || method === "PUT") {
        const body = await readBody(req);
        const editable = ["name", "slug", "description", "is_active", "parent_id", "seo_metadata", "meta_title", "meta_description", "canonical_url", "hreflang"];
        for (const key of editable) {
          if (key in body) category[key] = body[key];
        }
        if (typeof body.image === "string" && body.image) category.image = body.image;
        store.categories.bySlug.set(category.slug, category);
        return sendJson(res, 200, {
          ...category,
          image: category.image || PLACEHOLDER_IMAGE,
          seo_metadata: category.seo_metadata || {},
          product_count: store.products.filter((product) => product.category_id === category.id).length,
        });
      }
      if (method === "DELETE") {
        store.categories.flat = store.categories.flat.filter((item) => item.id !== category.id);
        store.categories.byId.delete(category.id);
        store.categories.bySlug.delete(category.slug);
        store.categories.tree = store.categories.tree.filter((item) => item.id !== category.id);
        return sendJson(res, 200, { detail: "Category deleted." });
      }
    }

    if (route === "/api/admin/collections" && method === "GET") {
      return sendJson(res, 200, collectionList(store));
    }

    if (route === "/api/admin/analytics/sales" && method === "GET") {
      const paidStatuses = new Set(["paid", "packing", "shipping", "delivered"]);
      const paidOrders = store.orders.filter((order) => paidStatuses.has(order.status));
      const totalRevenue = paidOrders.reduce((sum, order) => sum + order.total, 0);
      const orderCount = paidOrders.length;
      return sendJson(res, 200, {
        total_revenue: totalRevenue,
        order_count: orderCount,
        average_order_value: orderCount > 0 ? Math.round(totalRevenue / orderCount) : 0,
      });
    }
    if (route === "/api/admin/analytics/popular_products" && method === "GET") {
      const limit = parsePositiveInt(params.get("limit"), 5);
      const sold = new Map();
      for (const order of store.orders) {
        for (const item of order.items) {
          sold.set(item.product_id, (sold.get(item.product_id) || 0) + item.quantity);
        }
      }
      const ranked = [...sold.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit);
      return sendJson(
        res,
        200,
        ranked.map(([productId, quantity]) => {
          const product = store.products.find((item) => item.id === productId);
          return {
            id: productId,
            title: product?.title || "",
            name: product?.title || "",
            slug: product?.slug || "",
            image: PLACEHOLDER_IMAGE,
            image_url: PLACEHOLDER_IMAGE,
            imageUrl: PLACEHOLDER_IMAGE,
            price: product?.price || 0,
            sold_count: quantity,
            quantity_sold: quantity,
          };
        })
      );
    }
    if (route === "/api/admin/analytics/cart_abandonment" && method === "GET") {
      return sendJson(res, 200, { abandoned_carts: 0, completed_orders: 0, abandonment_rate: 0 });
    }

    if (route === "/api/admin/coupons" && method === "GET") {
      return sendJson(res, 200, []);
    }

    if (route === "/api/admin/products" && method === "GET") {
      const page = parsePositiveInt(params.get("page"), 1);
      const pageSize = Math.min(parsePositiveInt(params.get("page_size"), 50), 100);
      return sendJson(res, 200, paginate(req, route, store.productCards, page, pageSize));
    }

    if (route === "/api/admin/media_libm/upload" && method === "POST") {
      return sendJson(res, 201, {
        url: PLACEHOLDER_IMAGE,
        image_url: PLACEHOLDER_IMAGE,
        relative_url: PLACEHOLDER_IMAGE,
        width: 800,
        height: 1000,
      });
    }

    if (route === "/api/admin/blog/posts" && method === "GET") {
      return sendJson(res, 200, { count: 0, next: null, previous: null, results: [] });
    }

    // ---------- Misc ----------
    if (route === "/api/analytics/track" && method === "POST") {
      res.writeHead(204);
      res.end();
      return;
    }

    return sendJson(res, 404, { detail: `Mock API has no handler for ${method} ${route}` });
  } catch (error) {
    if (error && error.status) {
      sendJson(res, error.status, error.body || { detail: error.message });
      return;
    }
    console.error("[mock-api]", error);
    sendJson(res, 500, { detail: "Mock server error." });
  }
}

export function createMockServer() {
  const store = createMockStore();
  const server = http.createServer((req, res) => {
    void handleRequest(req, res, store);
  });
  return { server, store };
}

export function startMockServer({ port = 4010, host = "127.0.0.1" } = {}) {
  if (process.env.NODE_ENV === "production") {
    return Promise.reject(new Error("Mock API server is disabled in production."));
  }
  const { server, store } = createMockServer();
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, host, () => {
      const address = server.address();
      const actualPort = typeof address === "object" && address ? address.port : port;
      resolve({
        port: actualPort,
        host,
        store,
        close: () =>
          new Promise((closeResolve) => {
            server.close(() => closeResolve());
          }),
      });
    });
  });
}
