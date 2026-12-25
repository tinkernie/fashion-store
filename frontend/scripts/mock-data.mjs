// Fixture data for the local-only mock API (`npm run dev:mock`).
// Never imported by the app: production builds and `npm run dev` do not touch this folder.
// Every image intentionally points at the storefront's default placeholder.

export const PLACEHOLDER_IMAGE = "/placeholder.webp";

const DAY_MS = 24 * 60 * 60 * 1000;

function daysAgo(days, hour = 10) {
  const date = new Date(Date.now() - days * DAY_MS);
  date.setHours(hour, 0, 0, 0);
  return date.toISOString();
}

function daysAhead(days) {
  return new Date(Date.now() + days * DAY_MS).toISOString();
}

export const CUSTOMER_USER = {
  id: "user-1",
  phone_number: "09121111111",
  first_name: "سارا",
  last_name: "محمدی",
  email: "sara@example.com",
  is_staff: false,
  is_superuser: false,
  is_active: true,
  birth_date: "1994-05-12",
  national_id: "",
  email_verified: true,
  phone_verified: true,
  created_at: daysAgo(400),
};

export const ADMIN_USER = {
  id: "user-admin",
  phone_number: "09120000000",
  first_name: "مدیر",
  last_name: "ماوی",
  email: "admin@maviposh.com",
  is_staff: true,
  is_superuser: true,
  is_active: true,
  birth_date: null,
  national_id: "",
  email_verified: true,
  phone_verified: true,
  created_at: daysAgo(800),
};

const CATEGORY_DEFS = [
  {
    id: "cat-1",
    slug: "blouse",
    name: "شومیز",
    description: "شومیزهای نخی، ساتن و حریر با دوخت تمیز برای استایل روزمره و مجلسی.",
  },
  {
    id: "cat-2",
    slug: "pants",
    name: "شلوار",
    description: "شلوارهای پارچه‌ای و کتان با فاق استاندارد و تن‌خور راحت.",
  },
  {
    id: "cat-3",
    slug: "dress",
    name: "پیراهن",
    description: "پیراهن‌های کتان، مخمل و کرپ برای مهمانی و روزهای کاری.",
  },
  {
    id: "cat-4",
    slug: "outerwear",
    name: "کت و پالتو",
    description: "کت، جکت، پالتو و مانتوی فصل با پارچه‌های گرم.",
    children: [
      {
        id: "cat-4-1",
        slug: "coat",
        name: "پالتو",
        description: "پالتوهای ترنچ و بلند برای روزهای سرد.",
      },
    ],
  },
  {
    id: "cat-5",
    slug: "skirt",
    name: "دامن",
    description: "دامن‌های پلیسه و راسته با قد استاندارد.",
  },
  {
    id: "cat-6",
    slug: "accessories",
    name: "اکسسوری",
    description: "شال و روسری ابریشمی برای تکمیل استایل.",
  },
];

const PRODUCT_DEFS = [
  {
    id: "p-1",
    insta_id: 100101,
    slug: "blouse-satin-ivory",
    title: "شومیز ساتن استخوانی",
    description: "شومیز ساتن با یقه کلاسیک و آستین بلند؛ مناسب محیط کار و مهمانی‌های شب.",
    categoryId: "cat-1",
    price: 1850000,
    discountPercent: 0,
    sizes: ["S", "M", "L", "XL"],
    stockBySize: [5, 3, 0, 2],
    sku: "MAV-1001",
    barcode: "6260000010011",
    createdAt: daysAgo(2),
    collectionSlugs: ["spring-2026", "best-sellers", "satin-edit"],
  },
  {
    id: "p-2",
    insta_id: 100102,
    slug: "pants-wide-black",
    title: "شلوار پارچه‌ای فاق‌بلند مشکی",
    description: "شلوار فاق‌بلند با کمر کشی و دوخت راسته؛ پارچه‌ای سبک برای استفاده طولانی.",
    categoryId: "cat-2",
    price: 2150000,
    discountPercent: 0,
    sizes: ["36", "38", "40", "42"],
    stockBySize: [4, 6, 0, 1],
    sku: "MAV-1002",
    barcode: "6260000010021",
    createdAt: daysAgo(4),
    collectionSlugs: ["spring-2026", "best-sellers"],
  },
  {
    id: "p-3",
    insta_id: 100103,
    slug: "dress-linen-blue",
    title: "پیراهن کتان آبی",
    description: "پیراهن کتان با برش راحت و دکمه‌های چوبی؛ انتخابی خنک برای روزهای گرم.",
    categoryId: "cat-3",
    price: 2480000,
    discountPercent: 20,
    sizes: ["S", "M", "L"],
    stockBySize: [3, 2, 4],
    sku: "MAV-1003",
    barcode: "6260000010031",
    createdAt: daysAgo(6),
    collectionSlugs: ["spring-2026", "satin-edit"],
  },
  {
    id: "p-4",
    insta_id: 100104,
    slug: "blazer-wool-camel",
    title: "کت جکت کاموایی شتری",
    description: "کت جکت کاموایی با یقه انگلیسی و دکمه‌های تک‌ردیفه؛ گرم و رسمی.",
    categoryId: "cat-4",
    price: 3900000,
    discountPercent: 0,
    sizes: ["S", "M", "L"],
    stockBySize: [0, 0, 0],
    sku: "MAV-1004",
    barcode: "6260000010041",
    createdAt: daysAgo(8),
    collectionSlugs: ["best-sellers"],
  },
  {
    id: "p-5",
    insta_id: 100105,
    slug: "top-knit-fog",
    title: "تاپ بافت مه‌آلود",
    description: "تاپ بافت نرم با یقه گرد و آستین کوتاه؛ زیر کت یا به‌تنهایی.",
    categoryId: "cat-1",
    price: 1290000,
    discountPercent: 0,
    sizes: ["S", "M", "L"],
    stockBySize: [6, 5, 4],
    sku: "MAV-1005",
    barcode: "6260000010051",
    createdAt: daysAgo(10),
    collectionSlugs: ["new-arrivals"],
  },
  {
    id: "p-6",
    insta_id: 100106,
    slug: "skirt-pleated-navy",
    title: "دامن پلیسه سرمه‌ای",
    description: "دامن پلیسه با کمر کشی و قد زیر زانو؛ پارچه‌ای که چین‌هایش را نگه می‌دارد.",
    categoryId: "cat-5",
    price: 1750000,
    discountPercent: 0,
    sizes: ["36", "38", "40"],
    stockBySize: [2, 4, 3],
    sku: "MAV-1006",
    barcode: "6260000010061",
    createdAt: daysAgo(12),
    collectionSlugs: ["spring-2026"],
  },
  {
    id: "p-7",
    insta_id: 100107,
    slug: "coat-trench-sand",
    title: "پالتو ترنچ شنی",
    description: "پالتو ترنچ با کمربند و آستر داخلی؛ مناسب پاییز و زمستان‌های ملایم.",
    categoryId: "cat-4-1",
    price: 4650000,
    discountPercent: 15,
    sizes: ["S", "M", "L"],
    stockBySize: [1, 2, 1],
    sku: "MAV-1007",
    barcode: "6260000010071",
    createdAt: daysAgo(14),
    collectionSlugs: ["new-arrivals"],
  },
  {
    id: "p-8",
    insta_id: 100108,
    slug: "blouse-chiffon-rose",
    title: "شومیز حریر گلی",
    description: "شومیز حریر سبک با آستین پفی و یقه بسته؛ برای مهمانی و استایل شب.",
    categoryId: "cat-1",
    price: 1690000,
    discountPercent: 0,
    sizes: ["S", "M", "L"],
    stockBySize: [3, 0, 2],
    sizeOptionName: "Size",
    sku: "MAV-1008",
    barcode: "6260000010081",
    createdAt: daysAgo(16),
    collectionSlugs: ["spring-2026", "satin-edit"],
  },
  {
    id: "p-9",
    insta_id: 100109,
    slug: "pants-tailored-grey",
    title: "شلوار راسته طوسی",
    description: "شلوار راسته با دوخت خیاطی و جیب‌های مورب؛ ست شدن با شومیز و کت.",
    categoryId: "cat-2",
    price: 2050000,
    discountPercent: 0,
    sizes: ["36", "38", "40"],
    stockBySize: [0, 0, 0],
    sku: "MAV-1009",
    barcode: "6260000010091",
    createdAt: daysAgo(18),
    collectionSlugs: [],
  },
  {
    id: "p-10",
    insta_id: 100110,
    slug: "dress-velvet-green",
    title: "پیراهن مخمل سبز",
    description: "پیراهن مخمل با یقه هفت و قد بلند؛ مناسب مهمانی‌های زمستانی.",
    categoryId: "cat-3",
    price: 3250000,
    discountPercent: 10,
    sizes: ["S", "M", "L"],
    stockBySize: [2, 3, 1],
    sku: "MAV-1010",
    barcode: "6260000010101",
    createdAt: daysAgo(20),
    collectionSlugs: ["best-sellers"],
  },
  {
    id: "p-11",
    insta_id: 100111,
    slug: "scarf-silk-pearl",
    title: "شال ابریشمی مرواریدی",
    description: "شال ابریشمی نرم با ریشه‌های دست‌دوز؛ اندازه ۹۰ در ۹۰ سانتی‌متر.",
    categoryId: "cat-6",
    price: 890000,
    discountPercent: 0,
    sizes: ["Free"],
    stockBySize: [8],
    sku: "MAV-1011",
    barcode: "6260000010111",
    createdAt: daysAgo(22),
    collectionSlugs: ["best-sellers"],
  },
  {
    id: "p-12",
    insta_id: 100112,
    slug: "manto-knit-coffee",
    title: "مانتو بافت قهوه‌ای",
    description: "مانتو بافت با یقه شال و جیب‌های روکار؛ گرم و راحت برای روزهای کاری.",
    categoryId: "cat-4",
    price: 2750000,
    discountPercent: 0,
    sizes: ["S", "M", "L"],
    stockBySize: [4, 2, 3],
    sku: "MAV-1012",
    barcode: "6260000010121",
    createdAt: daysAgo(24),
    collectionSlugs: ["new-arrivals"],
  },
  {
    id: "p-13",
    insta_id: 100113,
    slug: "blouse-silk-sage",
    title: "شومیز ابریشمی سبز",
    description: "شومیز ابریشمی با درخشش ملایم و یقه دیپلمات؛ مناسب محیط کار.",
    categoryId: "cat-1",
    price: 1980000,
    discountPercent: 0,
    sizes: ["S", "M", "L"],
    stockBySize: [2, 5, 0],
    sku: "MAV-1013",
    barcode: "6260000010131",
    createdAt: daysAgo(26),
    collectionSlugs: ["new-arrivals", "satin-edit"],
  },
  {
    id: "p-14",
    insta_id: 100114,
    slug: "pants-linen-cream",
    title: "شلوار کتان کرم",
    description: "شلوار کتان با کمر کشی و فاق متوسط؛ خنک و سبک برای تابستان.",
    categoryId: "cat-2",
    price: 1890000,
    discountPercent: 0,
    sizes: ["36", "38", "40"],
    stockBySize: [5, 5, 2],
    sku: "MAV-1014",
    barcode: "6260000010141",
    createdAt: daysAgo(28),
    collectionSlugs: ["spring-2026"],
  },
  {
    id: "p-15",
    insta_id: 100115,
    slug: "dress-shirt-stripe",
    title: "پیراهن شومیز راه‌راه",
    description: "پیراهن شومیز با پارچه راه‌راه و دکمه‌های سرتاسری؛ استایل روزمره و راحت.",
    categoryId: "cat-3",
    price: 2290000,
    discountPercent: 0,
    sizes: ["S", "M", "L"],
    stockBySize: [1, 1, 1],
    sku: "MAV-1015",
    barcode: "6260000010151",
    createdAt: daysAgo(35),
    collectionSlugs: ["new-arrivals"],
  },
  {
    id: "p-16",
    insta_id: 100116,
    slug: "blouse-linen-white",
    title: "شومیز کتان سفید",
    description: "شومیز کتان سفید با یقه کلاسیک؛ پایه‌ای برای هر ست تابستانی.",
    categoryId: "cat-1",
    price: 1590000,
    discountPercent: 0,
    sizes: ["S", "M", "L", "XL"],
    stockBySize: [3, 3, 3, 0],
    sku: "MAV-1016",
    barcode: "6260000010161",
    createdAt: daysAgo(40),
    collectionSlugs: [],
  },
];

const COLLECTION_DEFS = [
  {
    id: "col-1",
    slug: "spring-2026",
    name: "کالکشن بهاره ۲۰۲۶",
    description: "پارچه‌های سبک و رنگ‌های روشن برای روزهای گرم سال.",
  },
  {
    id: "col-2",
    slug: "best-sellers",
    name: "پرفروش‌ترین‌ها",
    description: "کالاهایی که بیشترین سفارش را در فروشگاه ماوی داشته‌اند.",
  },
  {
    id: "col-3",
    slug: "new-arrivals",
    name: "تازه‌های هفته",
    description: "جدیدترین کالاهایی که به کاتالوگ اضافه شده‌اند.",
  },
  {
    id: "col-4",
    slug: "satin-edit",
    name: "منتخب ساتن",
    description: "شومیزها و پیراهن‌های ساتن برای مهمانی‌های شب.",
  },
];

const BLOG_POST_DEFS = [
  {
    id: 1,
    slug: "spring-set-styling-guide",
    title: "راهنمای ست کردن شومیز و شلوار برای بهار",
    excerpt: "چند ترکیب ساده از شومیز ساتن و شلوار فاق‌بلند که برای محیط کار و بیرون‌رفتن‌های بهاری جواب می‌دهند.",
    tags: [{ id: 1, name: "استایل", slug: "style" }],
    reading_minutes: 4,
    published_at: daysAgo(3),
  },
  {
    id: 2,
    slug: "how-to-choose-size",
    title: "چطور سایز مناسب شومیز و پیراهن را انتخاب کنیم؟",
    excerpt: "اندازه‌گیری دور سینه، شانه و قد آستین و مقایسه با جدول سایز فروشگاه.",
    tags: [{ id: 2, name: "راهنمای خرید", slug: "buying-guide" }],
    reading_minutes: 5,
    published_at: daysAgo(9),
  },
  {
    id: 3,
    slug: "light-fabrics-for-warm-days",
    title: "پارچه‌های سبک برای روزهای گرم",
    excerpt: "کتان، حریر و ساتن؛ هر کدام برای چه هوایی مناسب‌اند و چطور از آن‌ها نگهداری کنیم.",
    tags: [{ id: 3, name: "جنس پارچه", slug: "fabric" }],
    reading_minutes: 3,
    published_at: daysAgo(15),
  },
];

// Suggested look sets shown on the homepage (`homepage.suggested_sets`).
const SUGGESTED_SETS_DEF = {
  enabled: true,
  title: "ست‌های پیشنهادی ماوی",
  sets: [
    {
      id: "set-1",
      name: "ست اداری بهاره",
      image_url: PLACEHOLDER_IMAGE,
      items: [
        { label: "شومیز ساتن", url: "/products/blouse-satin-ivory" },
        { label: "شلوار فاق‌بلند", url: "/products/pants-wide-black" },
        { label: "شال ابریشمی", url: "/products/scarf-silk-pearl" },
      ],
    },
    {
      id: "set-2",
      name: "ست مهمانی شب",
      image_url: PLACEHOLDER_IMAGE,
      items: [
        { label: "پیراهن مخمل سبز", url: "/products/dress-velvet-green" },
        { label: "شال ابریشمی", url: "/products/scarf-silk-pearl" },
      ],
    },
    {
      id: "set-3",
      name: "ست پاییزه کتان",
      image_url: PLACEHOLDER_IMAGE,
      items: [
        { label: "شومیز حریر گلی", url: "/products/blouse-chiffon-rose" },
        { label: "شلوار راسته طوسی", url: "/products/pants-tailored-grey" },
        { label: "پالتو ترنچ شنی", url: "/products/coat-trench-sand" },
      ],
    },
    {
      id: "set-4",
      name: "ست روزمره و راحت",
      image_url: PLACEHOLDER_IMAGE,
      items: [
        { label: "تاپ بافت", url: "/products/top-knit-fog" },
        { label: "دامن پلیسه", url: "/products/skirt-pleated-navy" },
        { label: "مانتو بافت", url: "/products/manto-knit-coffee" },
      ],
    },
  ],
};

const REVIEW_TEMPLATES = [
  { user_name: "کاربر خریدار", rating: 5, text: "کیفیت دوخت و پارچه خیلی خوب بود؛ دقیقاً همون‌طور که در تصاویر دیده می‌شد." },
  { user_name: "کاربر خریدار", rating: 4, text: "سایز مطابق جدول بود و ارسال سریع انجام شد. از خرید راضی‌ام." },
];

function buildCategory(node, parentId) {
  return {
    id: node.id,
    name: node.name,
    slug: node.slug,
    description: node.description || "",
    image: PLACEHOLDER_IMAGE,
    is_active: true,
    parent_id: parentId,
    seo_metadata: {},
    meta_title: `${node.name} | ماوی`,
    meta_description: node.description || "",
    canonical_url: `/categories/${node.slug}`,
    hreflang: {},
    children: [],
  };
}

function buildCategories() {
  const byId = new Map();
  const bySlug = new Map();
  const flat = [];

  const tree = CATEGORY_DEFS.map((def) => {
    const root = buildCategory(def, null);
    byId.set(root.id, root);
    bySlug.set(root.slug, root);
    flat.push(root);
    root.children = (def.children || []).map((childDef) => {
      const child = buildCategory(childDef, root.id);
      byId.set(child.id, child);
      bySlug.set(child.slug, child);
      flat.push(child);
      return child;
    });
    return root;
  });

  return { tree, flat, byId, bySlug };
}

function buildProducts(categories) {
  const details = PRODUCT_DEFS.map((def) => {
    const category = categories.byId.get(def.categoryId);
    const rootCategoryId = category.parent_id || category.id;
    const sizeOptionName = def.sizeOptionName || "سایز";
    const sizeOptionId = `${def.id}-opt-size`;
    const sizeValues = def.sizes.map((value, index) => ({
      id: `${def.id}-val-size-${index + 1}`,
      option_id: sizeOptionId,
      value,
      display_order: index + 1,
    }));

    const variants = def.sizes.map((size, index) => {
      const stock = def.stockBySize[index] ?? 0;
      const stockStatus = stock > 0 ? "in_stock" : "out_of_stock";
      return {
        id: `${def.id}-var-${index + 1}`,
        product_id: def.id,
        sku: `${def.sku}-${size}`,
        barcode: `${def.barcode}${String(index + 1).padStart(2, "0")}`,
        price: def.price,
        weight: 450,
        dimensions: { length: 30, width: 22, height: 5 },
        availability: stockStatus,
        status: "published",
        metadata: {},
        options: [
          {
            option_id: sizeOptionId,
            option_name: sizeOptionName,
            value_id: sizeValues[index].id,
            value: size,
          },
        ],
        inventory: {
          available_quantity: stock,
          reserved_quantity: 0,
          safety_stock: 0,
          status: stockStatus,
        },
        stock,
        is_placeholder: false,
      };
    });

    const stockTotal = def.stockBySize.reduce((sum, value) => sum + value, 0);
    const hasDiscount = def.discountPercent > 0;
    const discountPrice = hasDiscount
      ? Math.round((def.price * (100 - def.discountPercent)) / 100 / 1000) * 1000
      : null;
    const reviews = REVIEW_TEMPLATES.map((review, index) => ({
      id: `rev-${def.id}-${index + 1}`,
      ...review,
      product_id: def.id,
      status: "approved",
      created_at: daysAgo(index * 5 + 2),
    }));
    const averageRating = Number(
      (reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length).toFixed(1)
    );

    const detail = {
      id: def.id,
      insta_id: def.insta_id,
      title: def.title,
      name: def.title,
      slug: def.slug,
      description: def.description,
      category_id: category.id,
      category_name: category.name,
      category_slug: category.slug,
      category: category.name,
      price: def.price,
      imageUrl: PLACEHOLDER_IMAGE,
      image_url: PLACEHOLDER_IMAGE,
      images: [0, 1, 2].map((position) => ({
        id: `${def.id}-img-${position + 1}`,
        url: PLACEHOLDER_IMAGE,
        image_url: PLACEHOLDER_IMAGE,
        alt_text: def.title,
        position,
        is_cover: position === 0,
      })),
      stock_quantity: stockTotal,
      inventory_count: stockTotal,
      status: "published",
      seo_metadata: {},
      metadata: {},
      collections: def.collectionSlugs.map((collectionSlug) => {
        const collection = COLLECTION_DEFS.find((item) => item.slug === collectionSlug);
        return { id: collection.id, slug: collection.slug, name: collection.name };
      }),
      variants,
      options: [
        {
          id: sizeOptionId,
          name: sizeOptionName,
          position: 1,
          display_order: 1,
          values: sizeValues,
        },
      ],
      average_rating: averageRating,
      reviews_count: reviews.length,
      discount_percent: hasDiscount ? def.discountPercent : null,
      discount_price: discountPrice,
      discount_expires_at: null,
      is_discount_active: hasDiscount,
      related_products: [],
      complete_look: [],
      set_items: [],
      seo_schema: null,
      meta_title: def.title,
      meta_description: def.description,
      canonical_url: `/products/${def.slug}`,
      breadcrumbs: [],
      og_image: PLACEHOLDER_IMAGE,
      hreflang: {},
      size_guide: null,
      created_at: def.createdAt,
      updated_at: def.createdAt,
    };

    const card = {
      id: def.id,
      insta_id: def.insta_id,
      title: def.title,
      name: def.title,
      slug: def.slug,
      description: def.description.slice(0, 200),
      category: category.name,
      category_id: category.id,
      category_name: category.name,
      category_slug: category.slug,
      collections: def.collectionSlugs.map(
        (collectionSlug) => COLLECTION_DEFS.find((item) => item.slug === collectionSlug).name
      ),
      price: String(def.price),
      discount_price: discountPrice,
      discount_percent: hasDiscount ? def.discountPercent : null,
      discount_expires_at: null,
      is_discount_active: hasDiscount,
      image: PLACEHOLDER_IMAGE,
      imageUrl: PLACEHOLDER_IMAGE,
      image_url: PLACEHOLDER_IMAGE,
      is_new: Date.now() - new Date(def.createdAt).getTime() < 30 * DAY_MS,
      stock_quantity: stockTotal,
      is_in_stock: stockTotal > 0,
      created_at: def.createdAt,
    };

    const codes = new Set([
      def.sku,
      def.sku.toLowerCase(),
      def.barcode,
      String(def.insta_id),
      ...variants.flatMap((variant) => [variant.sku, variant.sku.toLowerCase(), variant.barcode]),
    ]);

    const meta = {
      sizes: def.sizes,
      sizeOptionName,
      codes,
      rootCategoryId,
      collectionSlugs: def.collectionSlugs,
      effectivePrice: discountPrice ?? def.price,
      searchText: `${def.title} ${def.description} ${category.name} ${(def.collectionSlugs || []).join(" ")}`.toLowerCase(),
    };

    return { detail, card, meta, reviews };
  });

  // Wire related_products and set_items only after every product exists.
  const cardById = new Map(details.map((item) => [item.detail.id, item.card]));
  const relatedFor = (index) =>
    [1, 2, 3, 4].map((offset) => cardById.get(details[(index + offset) % details.length].detail.id));

  const lookLinks = {
    "p-1": ["p-2", "p-11"],
    "p-2": ["p-1", "p-6"],
    "p-3": ["p-7", "p-11"],
    "p-5": ["p-6", "p-12"],
    "p-8": ["p-9", "p-7"],
    "p-12": ["p-5", "p-14"],
  };

  const setItemFor = (linkedId, sortOrder) => {
    const linked = details.find((item) => item.detail.id === linkedId).detail;
    return {
      id: linked.id,
      name: linked.title,
      title: linked.title,
      slug: linked.slug,
      main_image: PLACEHOLDER_IMAGE,
      thumbnail: PLACEHOLDER_IMAGE,
      price: linked.price,
      discount_price: linked.discount_price,
      discount_percent: linked.discount_percent,
      in_stock: linked.stock_quantity > 0,
      sort_order: sortOrder,
      variants: linked.variants.map((variant) => ({
        id: variant.id,
        sku: variant.sku,
        price: variant.price,
        discount_price: linked.discount_price,
        available_quantity: variant.inventory.available_quantity,
        in_stock: variant.inventory.available_quantity > 0,
        options: variant.options,
      })),
    };
  };

  details.forEach((item, index) => {
    item.detail.related_products = relatedFor(index);
    const linkedIds = lookLinks[item.detail.id] || [];
    item.detail.set_items = linkedIds.map((linkedId, sortOrder) => setItemFor(linkedId, sortOrder));
  });

  return details;
}

function buildCollections(details) {
  const cardById = new Map(details.map((item) => [item.detail.id, item.card]));
  const collectionProducts = {
    "spring-2026": ["p-1", "p-2", "p-3", "p-6", "p-8", "p-14"],
    "best-sellers": ["p-1", "p-2", "p-4", "p-10", "p-11"],
    "new-arrivals": ["p-5", "p-7", "p-12", "p-13", "p-15"],
    "satin-edit": ["p-1", "p-3", "p-8", "p-13"],
  };

  return COLLECTION_DEFS.map((def) => ({
    id: def.id,
    slug: def.slug,
    name: def.name,
    title: def.name,
    description: def.description,
    hero_banner: PLACEHOLDER_IMAGE,
    image_url: PLACEHOLDER_IMAGE,
    image: PLACEHOLDER_IMAGE,
    seo_metadata: {},
    is_active: true,
    products: (collectionProducts[def.slug] || []).map((id) => cardById.get(id)),
  }));
}

function buildBlog() {
  const posts = BLOG_POST_DEFS.map((def) => ({
    ...def,
    cover_image: PLACEHOLDER_IMAGE,
    status: "published",
    author_name: "تیم ماوی",
  }));
  return {
    posts,
    tags: [
      { id: 1, name: "استایل", slug: "style" },
      { id: 2, name: "راهنمای خرید", slug: "buying-guide" },
      { id: 3, name: "جنس پارچه", slug: "fabric" },
    ],
    homepageSection: {
      enabled: true,
      titles: {
        fa: "آخرین مقالات و مجله مد",
        en: "Latest Journal Articles",
        ar: "آخر المقالات ومجلة الموضة",
      },
      max_items: 3,
      posts,
    },
  };
}

const ORDER_STATUS_CYCLE = [
  "delivered",
  "shipping",
  "packing",
  "paid",
  "cancelled",
  "pending",
  "delivered",
  "shipping",
  "delivered",
  "refunded",
  "paid",
  "delivered",
];

const SHIPPING_METHOD_CYCLE = ["pishtaz", "vizheh", "pickup", "pishtaz"];
const CUSTOMER_NAMES = [
  "سارا محمدی",
  "نگار رضایی",
  "مریم احمدی",
  "الهام کریمی",
  "زهرا موسوی",
  "فاطمه حسینی",
];

function buildOrders(details) {
  const orders = [];
  const total = 120;

  for (let i = 0; i < total; i += 1) {
    const status = ORDER_STATUS_CYCLE[i % ORDER_STATUS_CYCLE.length];
    const shippingMethod = SHIPPING_METHOD_CYCLE[i % SHIPPING_METHOD_CYCLE.length];
    const placedAt = daysAgo(i * 2 + 1, 9 + (i % 9));
    const itemCount = (i % 3) + 1;
    const items = [];

    for (let j = 0; j < itemCount; j += 1) {
      const product = details[(i * 3 + j * 5) % details.length].detail;
      const inStockVariant = product.variants.find((variant) => variant.inventory.available_quantity > 0);
      const variant = inStockVariant || product.variants[0];
      const size = variant.options[0]?.value || "Free";
      const unitPrice = product.discount_price ?? product.price;
      const quantity = ((i + j) % 2) + 1;
      items.push({
        id: `oi-${i + 1}-${j + 1}`,
        product_id: product.id,
        product_slug: product.slug,
        product_title: product.title,
        product_name: product.title,
        variant_id: variant.id,
        sku: variant.sku,
        size,
        quantity,
        price: unitPrice,
        unit_price: unitPrice,
        line_total: unitPrice * quantity,
        product_snapshot: {
          title: product.title,
          options: `سایز: ${size}`,
          image: { url: PLACEHOLDER_IMAGE },
        },
      });
    }

    const subtotal = items.reduce((sum, item) => sum + item.line_total, 0);
    const discountAmount = i % 4 === 0 ? 50000 : 0;
    const shippingCost = shippingMethod === "pickup" ? 0 : shippingMethod === "vizheh" ? 120000 : 65000;
    const totalValue = subtotal - discountAmount + shippingCost;
    const customerName = i === 0 ? "سارا محمدی" : CUSTOMER_NAMES[i % CUSTOMER_NAMES.length];
    const customerPhone = i === 0 ? CUSTOMER_USER.phone_number : `0912${String(1000000 + i * 137).slice(0, 7)}`;
    const isPaidStatus = ["paid", "packing", "shipping", "delivered"].includes(status);
    const isPaymentIssue = ["pending", "cancelled"].includes(status);
    const paymentInfo = isPaymentIssue
      ? null
      : {
          id: `pay-${i + 1}`,
          status: status === "refunded" ? "refunded" : "succeeded",
          gateway: "zarinpal",
          gateway_name: "زرین‌پال",
          tracking_code: `ZP-${String(100000 + i)}`,
          amount: totalValue,
          paid_at: placedAt,
        };

    orders.push({
      id: `ord-${i + 1}`,
      order_number: `MAVI-${1001 + i}`,
      user_id: i < 27 ? CUSTOMER_USER.id : `user-${(i % 12) + 2}`,
      customer_name: customerName,
      customer_phone: customerPhone,
      customer_email: i === 0 ? CUSTOMER_USER.email : `customer${i + 1}@example.com`,
      shipping_address: {
        full_name: customerName,
        phone: customerPhone,
        province: "تهران",
        city: "تهران",
        address: `خیابان ولیعصر، کوچه ${i + 1}، پلاک ${i + 10}`,
        postal_code: `12345${String(10000 + i * 7).slice(0, 5)}`,
        type: shippingMethod === "pickup" ? "pickup" : "home",
      },
      status,
      channel: "online",
      shipping_method: shippingMethod,
      items,
      items_count: items.length,
      subtotal,
      discount_amount: discountAmount,
      shipping_cost: shippingCost,
      total: totalValue,
      total_amount: totalValue,
      placed_at: placedAt,
      created_at: placedAt,
      updated_at: placedAt,
      paid_at: isPaidStatus || status === "refunded" ? placedAt : null,
      payment_info: paymentInfo,
      note: "",
    });
  }

  return orders;
}

function buildSiteContent() {
  const slides = [
    {
      id: "slide-1",
      title: "کالکشن بهاره ماوی",
      subtitle: "پارچه‌های سبک و رنگ‌های روشن برای روزهای گرم سال",
      badge: "کالکشن جدید ۲۰۲۶",
      cta_label: "مشاهده جدیدترین‌ها",
      cta_link: "/products?sort=newest",
      image_url: PLACEHOLDER_IMAGE,
    },
    {
      id: "slide-2",
      title: "ست‌های پیشنهادی ماوی",
      subtitle: "ترکیب‌های آماده از شومیز، شلوار و اکسسوری برای استایل روزمره",
      badge: "استایل برتر فصل",
      cta_label: "مشاهده کالکشن بهاره",
      cta_link: "/collections/spring-2026",
      image_url: PLACEHOLDER_IMAGE,
    },
    {
      id: "slide-3",
      title: "تخفیفات ویژه این هفته",
      subtitle: "تخفیف روی پیراهن کتان، پالتو ترنچ و پیراهن مخمل",
      badge: "پیشنهاد ویژه",
      cta_label: "مشاهده تخفیف‌ها",
      cta_link: "/products?has_discount=true",
      image_url: PLACEHOLDER_IMAGE,
    },
  ];

  return {
    hero: {
      slides,
      headline: slides[0].title,
      subtitle: slides[0].subtitle,
      badge: slides[0].badge,
      cta_label: slides[0].cta_label,
      cta_link: slides[0].cta_link,
      image_url: PLACEHOLDER_IMAGE,
    },
    announcement: {
      enabled: true,
      badge: "جشنواره",
      text: "ارسال رایگان برای سفارش‌های بالای ۷۰۰ هزار تومان به سراسر کشور",
      link: "/products?has_discount=true",
    },
    discount_section: {
      enabled: true,
      title: "جشنواره تخفیفات استثنایی ماوی",
      subtitle: "تخفیف‌های ویژه روی پیراهن کتان، پالتو ترنچ و پیراهن مخمل",
      cta_text: "مشاهده محصولات جشنواره",
      cta_link: "/products?has_discount=true",
      background_image: PLACEHOLDER_IMAGE,
      collection_slug: "spring-2026",
      expires_at: daysAhead(14),
    },
    homepage: {
      suggested_sets: SUGGESTED_SETS_DEF,
    },
    homepage_blog_section: {
      enabled: true,
      titles: {
        fa: "آخرین مقالات و مجله مد",
        en: "Latest Journal Articles",
        ar: "آخر المقالات ومجلة الموضة",
      },
      max_items: 3,
    },
    search_chips: {
      items: [
        { category_id: "cat-1", label: "شومیز" },
        { category_id: "cat-2", label: "شلوار" },
        { category_id: "cat-3", label: "پیراهن" },
        { category_id: "cat-4", label: "کت و پالتو" },
        { category_id: "cat-6", label: "اکسسوری" },
      ],
    },
    header: {},
    footer: {},
  };
}

function buildUserExtras() {
  return {
    addresses: [
      {
        id: "addr-1",
        recipient_name: "سارا محمدی",
        recipient_phone: CUSTOMER_USER.phone_number,
        province_id: 1,
        province_name: "تهران",
        city_id: 1,
        city_name: "تهران",
        street: "خیابان ولیعصر، بالاتر از پارک ساعی",
        building_no: "۱۲",
        postal_code: "1234567890",
        is_default: true,
        created_at: daysAgo(60),
      },
    ],
    notifications: [
      {
        id: "notif-1",
        type: "order_status_change",
        subject: "Order status update",
        message: "Order MAVI-1002 is now shipping",
        context_json: { order_number: "MAVI-1002", old_status: "packing", new_status: "shipping" },
        is_read: false,
        created_at: daysAgo(1),
      },
      {
        id: "notif-2",
        type: "order_confirmation",
        subject: "Order confirmed",
        message: "Your order MAVI-1001 has been confirmed.",
        context_json: { order_number: "MAVI-1001", status: "paid" },
        is_read: false,
        created_at: daysAgo(2),
      },
      {
        id: "notif-3",
        type: "back_in_stock",
        subject: "Back in stock",
        message: "کت جکت کاموایی شتری is back in stock.",
        context_json: {
          product_title: "کت جکت کاموایی شتری",
          product_slug: "blazer-wool-camel",
        },
        is_read: true,
        created_at: daysAgo(5),
      },
    ],
    notificationPreferences: {
      sms_order_updates: true,
      sms_promotions: false,
      sms_account: true,
      email_order_updates: true,
      email_promotions: false,
      in_app_order_updates: true,
      in_app_promotions: true,
    },
    wishlist: ["p-1", "p-3"],
    stockAlerts: [
      {
        id: "alert-1",
        variant_id: "p-4-var-1",
        sku: "MAV-1004-S",
        product_id: "p-4",
        product_title: "کت جکت کاموایی شتری",
        product_slug: "blazer-wool-camel",
        options: [{ option_name: "سایز", value: "S" }],
        in_stock_now: false,
        current_sellable: 0,
        last_notified_at: null,
        created_at: daysAgo(3),
      },
    ],
  };
}

export function createMockStore() {
  const categories = buildCategories();
  const productEntries = buildProducts(categories);
  const products = productEntries.map((entry) => entry.detail);
  const productCards = productEntries.map((entry) => entry.card);
  const productMeta = new Map(productEntries.map((entry) => [entry.detail.id, entry.meta]));
  const reviewsByProductId = new Map(productEntries.map((entry) => [entry.detail.id, entry.reviews]));
  const collections = buildCollections(productEntries);
  const blog = buildBlog();
  const orders = buildOrders(productEntries);
  const siteContent = buildSiteContent();
  const userExtras = buildUserExtras();

  return {
    customer: { ...CUSTOMER_USER },
    admin: { ...ADMIN_USER },
    categories,
    products,
    productCards,
    productMeta,
    reviewsByProductId,
    collections,
    blog,
    orders,
    siteContent,
    userExtras,
    carts: new Map(),
    checkoutIdempotency: new Map(),
  };
}
