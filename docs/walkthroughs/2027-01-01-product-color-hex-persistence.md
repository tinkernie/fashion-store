# Walkthrough: حفظ هگز رنگ‌های انتخابی ادمین برای سوآچ‌های صفحه محصول (رفع سمت فرانت‌اند)

تاریخ: 2027-01-01 · وضعیت: اجراشده با تأیید صریح کاربر («اشکالات فرانت اند را حل کن … دیپلوی هم skip کن») · antislop: `during` (global preference)

## 1. Task Overview

وقتی ادمین چند رنگ (مثلاً طیف‌های قهوه‌ای) را در پنل برای واریانت‌های یک محصول انتخاب می‌کرد، صفحه محصول همه را یک رنگ نمایش می‌داد. کاربر خواست فقط اشکالات فرانت‌اند رفع شود، اشکالات بک‌اند در خلاصه کامیت برای مهندس بک‌اند مستند شود، و دیپلوی انجام نشود.

## 2. Confirmed Requirements

1. اصلاح سمت فرانت‌اند (پنل ادمین) بدون تغییر کد بک‌اند.
2. اشکالات بک‌اند در پیام کامیت نوشته شود تا مهندس بک‌اند بعداً رفع کند.
3. دیپلوی skip شد (به درخواست کاربر).

## 3. Current-State Analysis

- هگز رنگ فقط در `Product.metadata.colors` (`[{name, hex}]`) ذخیره می‌شود؛ `OptionValue` (`backend/product_options/models.py:30`) هیچ فیلد رنگ/هگز/`extra_data` ندارد.
- `ProductService._reconcile_option_metadata` (`backend/products/services.py:330`) در هر PATCH محصول و هر تغییر مقدار ویژگی (`OptionValueService` → `sync_option_metadata`، `backend/product_options/services.py:16`) لیست `metadata.colors` را از روی مقادیر `OptionValue` بازمی‌سازد: هگز فقط از روی نام از metadata ورودی برداشته می‌شود؛ نام ناشناس `hex: ""` می‌گیرد و نامی که مقدار ویژگی ندارد حذف می‌شود.
- صفحه محصول (`frontend/src/components/products/product-detail-client.tsx:318`) هگز را از `metadata.colors` می‌خواند، ورودی‌های `hex: ""` را رد می‌کند و به `getColorBackground` (`frontend/src/lib/color-utils.ts:93`) می‌افتد که هر نام شامل «قهوه/شکلات/موکا» را به `#4A2E18` نگاشت می‌کند (`color-utils.ts:126`).

## 4. Identified Problems

### فرانت‌اند (رفع شد)

1. `handleSaveProduct`: مقدارهای رنگ جدید فقط بعد از PATCH اصلی از طریق `createOptionValue` (بدون هگز) ساخته می‌شدند و شاخه mismatch در `syncAttributeOptionValues` هگز رنگ‌های جدید را از payload PATCH حذف می‌کرد؛ ظاهراً PATCH بعدی برای ارسال هگز وجود نداشت.
2. شاخه mismatch هگز ذخیره‌شده‌ی رنگ‌هایی که از picker حذف شده‌اند ولی در DB می‌مانند را با `COLOR_MAP` جایگزین می‌کرد و هگز واقعی را می‌توانست از دست بدهد.
3. مدیر ویژگی‌ها (`handleAddOptionValue`) مقدار رنگ را بدون هگز می‌ساخت.
4. ساخت ویژگی «رنگ» خالی (افزودن ویژگی متداول لباس یا فرم افزودن ویژگی) مقدارهای رنگ موجود محصول را نمی‌ساخت؛ اولین `create_value` بعدی لیست `metadata.colors` را فقط از روی همان یک مقدار بازمی‌ساخت و بقیه رنگ‌ها و هگزهایشان حذف می‌شد.
5. `ColorPickerField` امکان تغییر هگز یک رنگ موجود (و رنگ‌های بدون هگز جامانده در DB) را نداشت؛ ادمین باید رنگ را حذف و دوباره اضافه می‌کرد.

### بک‌اند (رفع نشد؛ برای مهندس بک‌اند)

1. `OptionValue` فیلد رنگ ندارد (`backend/product_options/models.py:30-38`) و `extra_data` که کلاینت ادمین می‌فرستد در `backend/product_options/serializers.py` نادیده گرفته می‌شود؛ هگز فقط در `Product.metadata.colors` قابل نگهداری است.
2. `OptionValueService.create_value` (`backend/product_options/services.py:72-88`) راهی برای انتقال هگز ندارد؛ هر مقدار ساخته‌شده از API بعد از `sync_option_metadata` با `hex: ""` ثبت می‌شود.
3. `_reconcile_option_metadata` (`backend/products/services.py:330-400`) در حالت «مقدارهای خالی» `color` و `colors` را پاک می‌کند (در `_update_product` / PATCH) و در مقداردهی بعدی هر نامی که در `metadata.colors` نباشد `hex: ""` می‌گیرد؛ همچنین نام‌های `metadata.colors` که مقدار ویژگی ندارند حذف می‌شوند.
4. `update_value` هگز را فقط وقتی با تغییر نام منتقل می‌کند که نام ویژگی دقیقاً «رنگ» یا «color» باشد (`backend/product_options/services.py:90-108`)؛ ویژگی رنگ با نام دیگر مثل «رنگ لباس» هگز را در rename از دست می‌دهد.
5. `AdminProductViewSet` / `ProductDetailSerializer` عین `metadata` را برمی‌گردانند؛ داده ناقص (`hex: ""`) مستقیم به صفحه محصول می‌رسد.

پیشنهاد بک‌اند: هگز رنگ را روی خود `OptionValue` (یا `extra_data`) ذخیره و در serializer مقدار قبول کنید؛ `_reconcile_option_metadata` را از بازساخت مخرب لیست به merge نام‌محور تغییر دهید؛ rename رنگ را بر اساس نوع ویژگی (نه نام دقیق) تشخیص دهید.

## 5. Proposed Solution

رفع فرانت‌اند به‌صورت پل روی رفتار فعلی بک‌اند: هگزها بعد از ساخته‌شدن مقدارهای رنگ دوباره با یک PATCH `metadata.colors` (فقط همان فیلد) فرستاده می‌شوند تا reconcile آن‌ها را بر اساس نام از ورودی بردارد. هر جا مقدار رنگ بدون هگز ساخته می‌شد، یا هگز گرفته می‌شود (ورودی رنگ در مدیر ویژگی‌ها) یا مقدارهای رنگ موجود قبل از ساخت ویژگی رنگ جدید seed می‌شوند.

## 6. Files and Components Affected

- `frontend/src/app/admin/products/page.tsx`
- `frontend/src/components/admin/color-picker-field.tsx`
- `docs/walkthroughs/2027-01-01-product-color-hex-persistence.md` (این سند)

## 7. Implementation Sequence

1. توابع کمکی `colorHexMap`، `colorSnapshot`، `persistColorHexes`، `seedColorOptionValues` در `page.tsx`.
2. `handleSaveProduct`: ثبت مقدارهای رنگ ساخته‌شده در provisioning و PATCH نهایی هگزها بعد از ساخت واریانت‌ها.
3. `syncAttributeOptionValues`: fallback هگز از `metadata.colors` ذخیره‌شده در شاخه mismatch.
4. `handleAddOptionValue`: ورودی `<input type="color">` برای ویژگی رنگ + PATCH هگزها بعد از افزودن مقدار.
5. `handleAddProductOption` و `handleCreateDefaultClothingOptions`: seed مقدارهای رنگ از metadata محصول هنگام ساخت ویژگی رنگ.
6. `ColorPickerField`: سوآچ کلیک‌پذیر برای تغییر هگز + برچسب «بدون کد رنگ» + کلید پایدار `name`.

## 8. Dependencies and Integration Points

- `adminApi.getProductOptions` / `getProduct` / `updateProduct` / `createOptionValue` (`frontend/src/lib/admin-api.ts`).
- PATCH فقط با `{ metadata: { colors } }` توسط `ProductUpdateSerializer` (partial) و `_update_product` پذیرفته می‌شود؛ قیمت و تخفیف دست نمی‌خورد (با تست موقت تأیید شد).
- صفحه محصول تغییری لازم نداشت؛ پس از ذخیره‌ی درست هگزها، `colorHexByName` همان را نمایش می‌دهد.

## 9. Preservation Requirements

- رفتار رفع‌نشدنی موارد خارج از فرانت: رنگ‌هایی که هنوز در DB `hex: ""` دارند تا وقتی ادمین هگزشان را انتخاب کند همان fallback قبلی را نشان می‌دهند.
- `OptionValue` بک‌اند، مدل‌ها و APIها تغییر نکردند.
- رنگ‌های حذف‌شده از picker که هنوز مقدار ویژگی دارند با هگز ذخیره‌شده‌ی قبلی‌شان حفظ می‌شوند.

## 10. Security, Accessibility, Performance, and UX Considerations

- ورودی‌های رنگ با `aria-label` و `title`؛ کلید پایدار تا native color picker هنگام تغییر هگز unmount نشود.
- تنها درخواست‌های اضافه: یک PATCH در هر ذخیره‌ای که مقدار رنگ جدید ساخته، یک GET + PATCH هنگام افزودن مقدار رنگ در مدیر ویژگی‌ها، و seed فقط هنگام ساخت ویژگی رنگ جدید.
- هیچ تغییر مجوز، احراز هویت یا قرارداد API.

## 11. Testing and Verification Plan

- `npx tsc --noEmit` → موفق.
- `npx eslint` روی دو فایل: `color-picker-field.tsx` بدون خطا؛ `page.tsx` نسبت به HEAD بدون افزایش (۵۵ خطا / ۱۷ اخطار قبلی).
- `npm run build` → موفق.
- تست موقت pytest روی سرویس‌های واقعی بک‌اند (سپس حذف شد، کامیت نشد): ۴ سناریو — edit + افزودن دو قهوه‌ای جدید + PATCH نهایی (هگزها برمی‌گردند)، محصول جدید از طریق provisioning + PATCH نهایی، افزودن مقدار رنگ در مدیر ویژگی‌ها + PATCH، و PATCH فقط-metadata بدون تغییر قیمت/تخفیف. همه پاس شدند و رفتار فعلی بک‌اند (hex خالی برای نام جدید) بازتولید شد.

## 12. Acceptance Criteria

- افزودن رنگ‌های جدید با هگز در فرم ویرایش (با ساخت واریانت) و ذخیره → `metadata.colors` شامل همه رنگ‌ها با هگز دقیق.
- افزودن مقدار رنگ از مدیر ویژگی‌ها → هگز انتخاب‌شده ذخیره شود.
- ساخت ویژگی رنگ روی محصولی با رنگ‌های موجود → رنگ‌ها و هگزها حفظ شوند.
- رنگ بدون هگز در picker قابل اصلاح با کلیک روی سوآچ باشد.

## 13. Risks and Contingencies

- وابسته به رفتار reconcile فعلی؛ اگر مهندس بک‌اند آن را تغییر دهد، PATCH نهایی می‌تواند بی‌اثر یا اضافه شود؛ کامنت‌های `persistColorHexes` و `seedColorOptionValues` محل حذف را مشخص می‌کنند.
- در صورت خطای شبکه در میانه‌ی seed یا PATCH نهایی، toast هشدار نمایش داده می‌شود و ادمین می‌تواند با ویرایش محصول مجدداً هگزها را ثبت کند.
- PATCH نهایی برای رنگ‌هایی که فقط در `metadata.colors` هستند (مقدار ویژگی ندارند) نمی‌تواند کاری کند؛ بک‌اند آن‌ها را حذف می‌کند.

## 14. Documentation Updates

- همین سند؛ خلاصه مشکلات بک‌اند در پیام کامیت.

## 15. Completion Checklist

- [x] توابع کمکی و مسیر ذخیره محصول
- [x] مدیر ویژگی‌ها و seed رنگ
- [x] تغییر هگز در `ColorPickerField`
- [x] tsc / eslint / build / تست موقت بک‌اند
- [ ] کامیت به main و push (بدون دیپلوی)