"use client";

import React, { useState } from "react";
import {
  MapPin,
  Plus,
  Check,
  Phone,
  User,
  Trash2,
  Loader2,
  Home,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { IranGeoSelect } from "@/components/ui/iran-geo-select";
import {
  UserAddress,
  Province,
  City,
  createUserAddress,
  deleteUserAddress,
} from "@/lib/address-shipping-api";
import { toast } from "sonner";
import { getApiErrorMessage } from "@/lib/error-utils";

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2";

const FIELD_CLASS =
  "h-11 text-sm bg-white border-sky-200 focus-visible:ring-2 focus-visible:ring-ring aria-[invalid=true]:border-rose-400";

interface AddressSelectorProps {
  addresses: UserAddress[];
  selectedAddressId: string | null;
  onSelectAddress: (address: UserAddress) => void;
  onAddressCreated: (address: UserAddress) => void;
  onAddressDeleted: (addressId: string) => void;
  isLoading?: boolean;
}

export function AddressSelector({
  addresses,
  selectedAddressId,
  onSelectAddress,
  onAddressCreated,
  onAddressDeleted,
  isLoading = false,
}: AddressSelectorProps) {
  const [isAddingNew, setIsAddingNew] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Form states for new address
  const [recipientName, setRecipientName] = useState("");
  const [recipientPhone, setRecipientPhone] = useState("");
  const [selectedProvince, setSelectedProvince] = useState<Province | null>(null);
  const [selectedCity, setSelectedCity] = useState<City | null>(null);
  const [street, setStreet] = useState("");
  const [buildingNo, setBuildingNo] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [isDefault, setIsDefault] = useState(false);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const isLimitReached = addresses.length >= 3;

  const validateForm = () => {
    const errors: Record<string, string> = {};
    if (!recipientName.trim()) {
      errors.recipientName = "نام تحویل‌گیرنده الزامی است.";
    }
    const cleanPhone = recipientPhone.replace(/\D/g, "");
    if (!cleanPhone || cleanPhone.length < 8 || cleanPhone.length > 15) {
      errors.recipientPhone = "شماره تماس معتبر نیست (حداقل ۸ و حداکثر ۱۵ رقم).";
    }
    if (!selectedProvince) {
      errors.province = "انتخاب استان الزامی است.";
    }
    if (!selectedCity) {
      errors.city = "انتخاب شهر الزامی است.";
    }
    if (!street.trim()) {
      errors.street = "نشانی و خیابان الزامی است.";
    }
    if (!buildingNo.trim()) {
      errors.buildingNo = "پلاک الزامی است.";
    }
    const cleanPostal = postalCode.replace(/\D/g, "");
    if (cleanPostal.length !== 10) {
      errors.postalCode = "کد پستی باید دقیقاً ۱۰ رقم باشد.";
    }
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const resetForm = () => {
    setRecipientName("");
    setRecipientPhone("");
    setSelectedProvince(null);
    setSelectedCity(null);
    setStreet("");
    setBuildingNo("");
    setPostalCode("");
    setIsDefault(false);
    setFormErrors({});
  };

  const handleSaveNewAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm()) return;

    if (isLimitReached) {
      toast.error("حداکثر ۳ آدرس در دفترچه مجاز است. لطفاً یکی از آدرس‌های قبلی را حذف کنید.");
      return;
    }

    setIsSubmitting(true);
    try {
      const created = await createUserAddress({
        recipient_name: recipientName.trim(),
        recipient_phone: recipientPhone.trim(),
        province_id: selectedProvince!.id,
        city_id: selectedCity!.id,
        street: street.trim(),
        building_no: buildingNo.trim(),
        postal_code: postalCode.trim(),
        is_default: isDefault,
      });
      toast.success("آدرس جدید با موفقیت ذخیره شد");
      onAddressCreated(created);
      setIsAddingNew(false);
      resetForm();
    } catch (err: any) {
      toast.error(getApiErrorMessage(err, "خطا در ثبت آدرس جدید"));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteUserAddress(id);
      toast.success("آدرس حذف شد");
      onAddressDeleted(id);
    } catch (err: any) {
      toast.error(getApiErrorMessage(err, "خطا در حذف آدرس"));
    }
  };

  return (
    <div className="space-y-6">
      {/* Header and Add Button */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2">
          <MapPin aria-hidden="true" className="w-5 h-5 text-primary" />
          <h3 className="text-base font-bold text-slate-900">آدرس تحویل سفارش</h3>
          <span className="text-xs text-slate-600 font-normal">
            ({addresses.length.toLocaleString("fa-IR")} از ۳ آدرس مجاز)
          </span>
        </div>

        {!isAddingNew && (
          <Button
            type="button"
            onClick={() => {
              if (isLimitReached) {
                toast.error("حداکثر ۳ آدرس مجاز است. برای ثبت آدرس جدید، ابتدا یکی از آدرس‌ها را حذف کنید.");
              } else {
                setIsAddingNew(true);
              }
            }}
            disabled={isLimitReached}
            className={`h-11 px-4 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-colors ${FOCUS_RING} ${
              isLimitReached
                ? "bg-slate-100 text-slate-600 cursor-not-allowed border-slate-200"
                : "bg-sky-50 text-primary border-sky-200 hover:bg-primary hover:text-white"
            }`}
          >
            <Plus aria-hidden="true" className="w-3.5 h-3.5" />
            افزودن آدرس جدید
          </Button>
        )}
      </div>

      {/* Loading state */}
      {isLoading && (
        <div
          role="status"
          className="p-8 text-center bg-sky-50/50 rounded-2xl border border-sky-100 flex items-center justify-center gap-2 text-slate-600 text-xs"
        >
          <Loader2 aria-hidden="true" className="w-4 h-4 animate-spin text-primary" />
          در حال بارگذاری دفترچه آدرس...
        </div>
      )}

      {/* Empty State */}
      {!isLoading && addresses.length === 0 && !isAddingNew && (
        <div className="text-center py-10 px-4 bg-sky-50/40 border border-dashed border-sky-200 rounded-2xl space-y-3">
          <Home aria-hidden="true" className="w-10 h-10 text-primary mx-auto" />
          <p className="text-sm font-bold text-slate-800">
            هنوز آدرسی در حساب خود ثبت نکرده‌اید
          </p>
          <p className="text-xs text-slate-600 max-w-sm mx-auto">
            برای ادامه خرید و محاسبه دقیق هزینه ارسال، آدرس تحویل سفارش را ثبت کنید.
          </p>
          <Button
            type="button"
            onClick={() => setIsAddingNew(true)}
            className={`h-11 px-5 rounded-xl bg-primary text-white hover:bg-primary-hover text-xs font-bold ${FOCUS_RING}`}
          >
            <Plus aria-hidden="true" className="w-4 h-4" />
            ثبت اولین آدرس تحویل
          </Button>
        </div>
      )}

      {/* Saved Addresses */}
      {!isLoading && addresses.length > 0 && !isAddingNew && (
        <div role="radiogroup" aria-label="انتخاب آدرس تحویل" className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {addresses.map((addr) => {
            const isSelected = addr.id === selectedAddressId;
            return (
              <div key={addr.id} className="relative">
                <label
                  className={`block h-full p-5 pe-14 rounded-2xl border cursor-pointer transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:ring-offset-2 ${
                    isSelected
                      ? "bg-sky-50/80 border-primary ring-2 ring-primary/30"
                      : "bg-white border-sky-100 hover:border-primary/50"
                  }`}
                >
                  <input
                    type="radio"
                    name="checkout-address"
                    value={addr.id}
                    checked={isSelected}
                    onChange={() => onSelectAddress(addr)}
                    className="sr-only"
                  />

                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-black text-slate-900">
                          {addr.recipient_name}
                        </span>
                        {addr.is_default && (
                          <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold">
                            پیش‌فرض
                          </span>
                        )}
                      </div>
                      <span className="text-xs text-slate-600 flex items-center gap-1 font-sans" dir="ltr">
                        <Phone aria-hidden="true" className="w-3 h-3 text-slate-500" />
                        {addr.recipient_phone}
                      </span>
                    </div>

                    <span
                      aria-hidden="true"
                      className={`flex h-5 w-5 items-center justify-center rounded-full border-2 shrink-0 ${
                        isSelected ? "border-primary bg-primary text-white" : "border-sky-300 bg-white"
                      }`}
                    >
                      {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                    </span>
                  </div>

                  <p className="text-xs text-slate-700 leading-relaxed mt-3">
                    {addr.province_name}، {addr.city_name}، {addr.street}، پلاک {addr.building_no}
                  </p>

                  <div className="mt-3 pt-2 border-t border-sky-100/70 text-[11px] text-slate-600 flex items-center justify-between">
                    <span>کد پستی:</span>
                    <span className="font-mono text-slate-700 font-semibold" dir="ltr">
                      {addr.postal_code}
                    </span>
                  </div>
                </label>

                <button
                  type="button"
                  onClick={() => handleDelete(addr.id)}
                  aria-label={`حذف آدرس ${addr.recipient_name}`}
                  className={`absolute top-2 end-2 inline-flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-colors ${FOCUS_RING}`}
                >
                  <Trash2 aria-hidden="true" className="w-4 h-4" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* New Address Form (inline) */}
      {isAddingNew && (
        <form
          onSubmit={handleSaveNewAddress}
          noValidate
          className="p-6 bg-sky-50/50 border border-sky-200 rounded-2xl space-y-5"
        >
          <div className="flex items-center justify-between border-b border-sky-100 pb-3">
            <h4 className="text-sm font-black text-slate-900 flex items-center gap-2">
              <Plus aria-hidden="true" className="w-4 h-4 text-primary" />
              مشخصات آدرس تحویل جدید
            </h4>
            {addresses.length > 0 && (
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setIsAddingNew(false);
                  resetForm();
                }}
                className={`h-11 px-2.5 text-xs text-slate-600 hover:text-slate-900 ${FOCUS_RING}`}
              >
                انصراف و انتخاب از لیست
              </Button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="address-recipient-name"
                className="text-xs font-bold text-slate-700 flex items-center gap-1.5"
              >
                <User aria-hidden="true" className="w-3.5 h-3.5 text-slate-500" />
                نام و نام خانوادگی تحویل‌گیرنده
              </label>
              <Input
                id="address-recipient-name"
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                placeholder="مثال: علی رضایی"
                aria-invalid={Boolean(formErrors.recipientName)}
                aria-describedby={formErrors.recipientName ? "address-recipient-name-error" : undefined}
                className={FIELD_CLASS}
              />
              {formErrors.recipientName && (
                <p id="address-recipient-name-error" role="alert" className="text-rose-600 text-xs">
                  {formErrors.recipientName}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="address-recipient-phone"
                className="text-xs font-bold text-slate-700 flex items-center gap-1.5"
              >
                <Phone aria-hidden="true" className="w-3.5 h-3.5 text-slate-500" />
                شماره تماس تحویل‌گیرنده
              </label>
              <Input
                id="address-recipient-phone"
                value={recipientPhone}
                onChange={(e) => setRecipientPhone(e.target.value)}
                placeholder="۰۹۱۲۳۴۵۶۷۸۹"
                aria-invalid={Boolean(formErrors.recipientPhone)}
                aria-describedby={formErrors.recipientPhone ? "address-recipient-phone-error" : undefined}
                className={`${FIELD_CLASS} text-left font-sans`}
                dir="ltr"
              />
              {formErrors.recipientPhone && (
                <p id="address-recipient-phone-error" role="alert" className="text-rose-600 text-xs">
                  {formErrors.recipientPhone}
                </p>
              )}
            </div>
          </div>

          {/* Cascading Iran Geo Select */}
          <IranGeoSelect
            provinceId={selectedProvince?.id}
            cityId={selectedCity?.id}
            onProvinceChange={(p) => setSelectedProvince(p)}
            onCityChange={(c) => setSelectedCity(c)}
            provinceError={formErrors.province}
            cityError={formErrors.city}
          />

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2 space-y-1.5">
              <label htmlFor="address-street" className="text-xs font-bold text-slate-700">
                نشانی دقیق پستی (خیابان، کوچه، طبقه، واحد)
              </label>
              <Input
                id="address-street"
                value={street}
                onChange={(e) => setStreet(e.target.value)}
                placeholder="خیابان اصلی، کوچه فرعی، طبقه ۲، واحد ۴"
                aria-invalid={Boolean(formErrors.street)}
                aria-describedby={formErrors.street ? "address-street-error" : undefined}
                className={FIELD_CLASS}
              />
              {formErrors.street && (
                <p id="address-street-error" role="alert" className="text-rose-600 text-xs">
                  {formErrors.street}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="address-building-no" className="text-xs font-bold text-slate-700">
                پلاک
              </label>
              <Input
                id="address-building-no"
                value={buildingNo}
                onChange={(e) => setBuildingNo(e.target.value)}
                placeholder="۱۲"
                aria-invalid={Boolean(formErrors.buildingNo)}
                aria-describedby={formErrors.buildingNo ? "address-building-no-error" : undefined}
                className={FIELD_CLASS}
              />
              {formErrors.buildingNo && (
                <p id="address-building-no-error" role="alert" className="text-rose-600 text-xs">
                  {formErrors.buildingNo}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
            <div className="space-y-1.5">
              <label htmlFor="address-postal-code" className="text-xs font-bold text-slate-700">
                کد پستی (۱۰ رقمی)
              </label>
              <Input
                id="address-postal-code"
                value={postalCode}
                onChange={(e) => setPostalCode(e.target.value)}
                placeholder="1234567890"
                maxLength={10}
                aria-invalid={Boolean(formErrors.postalCode)}
                aria-describedby={formErrors.postalCode ? "address-postal-code-error" : undefined}
                className={`${FIELD_CLASS} text-left font-sans`}
                dir="ltr"
              />
              {formErrors.postalCode && (
                <p id="address-postal-code-error" role="alert" className="text-rose-600 text-xs">
                  {formErrors.postalCode}
                </p>
              )}
            </div>

            <div className="pt-4 flex items-center gap-2">
              <input
                type="checkbox"
                id="default-address-chk"
                checked={isDefault}
                onChange={(e) => setIsDefault(e.target.checked)}
                className="w-4 h-4 rounded accent-primary cursor-pointer"
              />
              <label
                htmlFor="default-address-chk"
                className="text-xs font-bold text-slate-700 cursor-pointer select-none"
              >
                تنظیم به عنوان آدرس پیش‌فرض حساب
              </label>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            {addresses.length > 0 && (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setIsAddingNew(false);
                  resetForm();
                }}
                className={`h-11 px-5 rounded-xl border-sky-200 text-slate-700 text-xs font-bold ${FOCUS_RING}`}
              >
                انصراف
              </Button>
            )}
            <Button
              type="submit"
              disabled={isSubmitting}
              aria-busy={isSubmitting}
              className={`h-11 px-6 rounded-xl bg-primary text-white hover:bg-primary-hover text-xs font-bold disabled:opacity-50 disabled:cursor-not-allowed ${FOCUS_RING}`}
            >
              {isSubmitting ? (
                <>
                  <Loader2 aria-hidden="true" className="w-4 h-4 animate-spin" />
                  در حال ذخیره آدرس...
                </>
              ) : (
                "ذخیره و استفاده از این آدرس"
              )}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
