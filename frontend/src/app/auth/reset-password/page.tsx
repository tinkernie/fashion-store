"use client";

import { useState, Suspense, useEffect } from "react";
import { useRouter } from "next/navigation";
import { motion, useReducedMotion } from "framer-motion";
import { Eye, EyeOff, Phone, KeyRound, ShieldCheck, ArrowRight, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { getApiErrorMessage } from "@/lib/error-utils";
import { normalizePersianDigits } from "@/lib/utils";
import { toPersianDigits } from "@/lib/price-utils";
import Link from "next/link";

const OTP_COOLDOWN_SECONDS = 120; // 2 minutes cooldown

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2";

const INPUT_CLASS =
  "bg-sky-50/40 border-sky-200 h-12 text-slate-900 placeholder:text-slate-500 focus-visible:ring-2 focus-visible:ring-ring aria-[invalid=true]:border-rose-400";

const SUBMIT_CLASS = `w-full h-12 rounded-xl bg-primary text-white hover:bg-primary-hover text-sm font-bold transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${FOCUS_RING}`;

function formatCooldown(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return toPersianDigits(`${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`);
}

type FieldErrors = Partial<Record<"phone" | "code" | "newPassword" | "confirmPassword", string>>;

function ResetPasswordForm() {
  const router = useRouter();
  const [step, setStep] = useState<"phone" | "verify">("phone");
  const [phone, setPhone] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [errors, setErrors] = useState<FieldErrors>({});

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const requestOtp = async (cleanPhone: string) => {
    await api.post("/api/auth/otp/request/", {
      phone_number: cleanPhone,
      purpose: "reset",
    });
    setCooldown(OTP_COOLDOWN_SECONDS);
    toast.success("کد تأیید بازیابی پیامک شد");
  };

  // Step 1: Request OTP for password reset
  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPhone = normalizePersianDigits(phone);
    if (!/^09\d{9}$/.test(cleanPhone)) {
      setErrors({
        phone: "شماره موبایل باید ۱۱ رقم بوده و با 09 شروع شود (مثال: 09123456789).",
      });
      return;
    }
    setErrors({});
    setIsLoading(true);
    try {
      await requestOtp(cleanPhone);
      setPhone(cleanPhone);
      setStep("verify");
    } catch (error: any) {
      toast.error(getApiErrorMessage(error, "خطا در ارسال کد بازیابی پیامکی"));
    } finally {
      setIsLoading(false);
    }
  };

  // Step 2: Confirm OTP & set new password via /api/auth/password-reset-otp/
  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPhone = normalizePersianDigits(phone);
    const cleanCode = normalizePersianDigits(otpCode);

    const nextErrors: FieldErrors = {};
    if (!cleanCode || cleanCode.length < 4) {
      nextErrors.code = "کد تأیید پیامک‌شده را به طور کامل وارد کنید.";
    }
    if (!newPassword || newPassword.length < 8) {
      nextErrors.newPassword = "رمز عبور جدید باید حداقل ۸ کاراکتر باشد.";
    }
    if (newPassword !== confirmPassword) {
      nextErrors.confirmPassword = "تکرار رمز عبور با رمز عبور جدید مطابقت ندارد.";
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setIsLoading(true);
    try {
      await api.post("/api/auth/password-reset-otp/", {
        phone_number: cleanPhone,
        code: cleanCode,
        new_password: newPassword,
        new_password_confirm: confirmPassword,
      });
      toast.success("رمز عبور با موفقیت تغییر یافت", {
        description: "اکنون می‌توانید با رمز عبور جدید وارد حساب خود شوید.",
      });
      router.push("/auth");
    } catch (error: any) {
      toast.error(getApiErrorMessage(error, "کد تأیید اشتباه است یا منقضی شده است"));
    } finally {
      setIsLoading(false);
    }
  };

  const handleResend = async () => {
    if (cooldown > 0 || isLoading) return;
    setIsLoading(true);
    try {
      await requestOtp(normalizePersianDigits(phone));
    } catch (error: any) {
      toast.error(getApiErrorMessage(error, "خطا در ارسال مجدد کد بازیابی"));
    } finally {
      setIsLoading(false);
    }
  };

  if (step === "phone") {
    return (
      <form onSubmit={handleRequestOtp} noValidate className="space-y-5" dir="rtl">
        <div className="space-y-2">
          <label
            htmlFor="reset-phone"
            className="text-xs font-bold text-slate-700 flex items-center gap-1.5"
          >
            <Phone aria-hidden="true" className="w-3.5 h-3.5 text-primary" />
            <span>شماره موبایل حساب کاربری</span>
          </label>
          <Input
            id="reset-phone"
            type="tel"
            placeholder="09123456789"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            aria-invalid={Boolean(errors.phone)}
            aria-describedby={errors.phone ? "reset-phone-error" : undefined}
            className={INPUT_CLASS}
            dir="ltr"
            autoFocus
          />
          {errors.phone ? (
            <p id="reset-phone-error" role="alert" className="text-xs text-rose-600">
              {errors.phone}
            </p>
          ) : (
            <p className="text-[11px] text-slate-600">
              کد یک‌بارمصرف پیامکی برای بازیابی رمز عبور به این شماره ارسال خواهد شد.
            </p>
          )}
        </div>

        <Button disabled={isLoading} aria-busy={isLoading} type="submit" className={SUBMIT_CLASS}>
          {isLoading ? "در حال ارسال کد..." : "ارسال کد تأیید پیامکی"}
        </Button>

        <div className="pt-4 border-t border-slate-100 text-center">
          <Link
            href="/auth"
            className={`inline-flex min-h-11 items-center gap-1 rounded-lg text-xs text-slate-600 hover:text-primary transition-colors ${FOCUS_RING}`}
          >
            <span>بازگشت به صفحه ورود</span>
            <ArrowRight aria-hidden="true" className="w-3.5 h-3.5" />
          </Link>
        </div>
      </form>
    );
  }

  return (
    <form onSubmit={handleResetPassword} noValidate className="space-y-4" dir="rtl">
      <div className="p-3 bg-sky-50 border border-sky-200 rounded-xl text-xs text-sky-900 flex items-center justify-between gap-2">
        <span dir="ltr" className="font-mono font-bold">{phone}</span>
        <button
          type="button"
          onClick={() => {
            setErrors({});
            setStep("phone");
          }}
          className={`inline-flex min-h-11 items-center rounded-lg px-2 text-xs font-bold text-primary hover:underline ${FOCUS_RING}`}
        >
          ویرایش شماره
        </button>
      </div>

      <div className="space-y-2">
        <label
          htmlFor="reset-otp"
          className="text-xs font-bold text-slate-700 flex items-center gap-1.5"
        >
          <KeyRound aria-hidden="true" className="w-3.5 h-3.5 text-primary" />
          <span>کد تأیید پیامک‌شده</span>
        </label>
        <Input
          id="reset-otp"
          type="text"
          inputMode="numeric"
          maxLength={8}
          placeholder="12345"
          value={otpCode}
          onChange={(e) => setOtpCode(e.target.value)}
          aria-invalid={Boolean(errors.code)}
          aria-describedby={errors.code ? "reset-otp-error" : undefined}
          className={`${INPUT_CLASS} text-center text-lg tracking-widest font-sans`}
          dir="ltr"
          autoFocus
        />
        {errors.code && (
          <p id="reset-otp-error" role="alert" className="text-xs text-rose-600">
            {errors.code}
          </p>
        )}
      </div>

      <div className="space-y-2">
        <label
          htmlFor="reset-new-password"
          className="text-xs font-bold text-slate-700 flex items-center gap-1.5"
        >
          <ShieldCheck aria-hidden="true" className="w-3.5 h-3.5 text-primary" />
          <span>رمز عبور جدید</span>
        </label>
        <div className="relative">
          <Input
            id="reset-new-password"
            type={showPassword ? "text" : "password"}
            placeholder="حداقل ۸ کاراکتر"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            aria-invalid={Boolean(errors.newPassword)}
            aria-describedby={errors.newPassword ? "reset-new-password-error" : undefined}
            className={`${INPUT_CLASS} pe-4 ps-12 font-sans`}
            dir="ltr"
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            className={`absolute start-1 top-1/2 -translate-y-1/2 inline-flex h-11 w-11 items-center justify-center rounded-xl text-slate-600 hover:text-slate-900 transition-colors ${FOCUS_RING}`}
            aria-label={showPassword ? "پنهان کردن رمز" : "نمایش رمز"}
            aria-pressed={showPassword}
          >
            {showPassword ? (
              <EyeOff aria-hidden="true" className="w-4 h-4" />
            ) : (
              <Eye aria-hidden="true" className="w-4 h-4" />
            )}
          </button>
        </div>
        {errors.newPassword && (
          <p id="reset-new-password-error" role="alert" className="text-xs text-rose-600">
            {errors.newPassword}
          </p>
        )}
      </div>

      <div className="space-y-2">
        <label
          htmlFor="reset-confirm-password"
          className="text-xs font-bold text-slate-700 flex items-center gap-1.5"
        >
          <ShieldCheck aria-hidden="true" className="w-3.5 h-3.5 text-primary" />
          <span>تکرار رمز عبور جدید</span>
        </label>
        <div className="relative">
          <Input
            id="reset-confirm-password"
            type={showConfirmPassword ? "text" : "password"}
            placeholder="حداقل ۸ کاراکتر"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            aria-invalid={Boolean(errors.confirmPassword)}
            aria-describedby={errors.confirmPassword ? "reset-confirm-password-error" : undefined}
            className={`${INPUT_CLASS} pe-4 ps-12 font-sans`}
            dir="ltr"
          />
          <button
            type="button"
            onClick={() => setShowConfirmPassword((prev) => !prev)}
            className={`absolute start-1 top-1/2 -translate-y-1/2 inline-flex h-11 w-11 items-center justify-center rounded-xl text-slate-600 hover:text-slate-900 transition-colors ${FOCUS_RING}`}
            aria-label={showConfirmPassword ? "پنهان کردن تکرار رمز" : "نمایش تکرار رمز"}
            aria-pressed={showConfirmPassword}
          >
            {showConfirmPassword ? (
              <EyeOff aria-hidden="true" className="w-4 h-4" />
            ) : (
              <Eye aria-hidden="true" className="w-4 h-4" />
            )}
          </button>
        </div>
        {errors.confirmPassword && (
          <p id="reset-confirm-password-error" role="alert" className="text-xs text-rose-600">
            {errors.confirmPassword}
          </p>
        )}
      </div>

      <div className="flex items-center justify-between text-xs text-slate-600 min-h-11">
        {cooldown > 0 ? (
          <span className="text-slate-600">
            ارسال مجدد کد تا <span className="font-sans font-bold text-slate-700" dir="ltr">{formatCooldown(cooldown)}</span> دیگر
          </span>
        ) : (
          <button
            type="button"
            onClick={handleResend}
            disabled={isLoading}
            className={`inline-flex min-h-11 items-center gap-1 rounded-lg text-primary hover:underline font-bold transition-colors disabled:opacity-50 ${FOCUS_RING}`}
          >
            <RefreshCw aria-hidden="true" className="w-3 h-3" />
            <span>ارسال مجدد پیامک</span>
          </button>
        )}
      </div>

      <Button disabled={isLoading} aria-busy={isLoading} type="submit" className={SUBMIT_CLASS}>
        {isLoading ? "در حال تغییر رمز عبور..." : "ثبت رمز عبور جدید"}
      </Button>

      <div className="pt-4 border-t border-slate-100 text-center">
        <Link
          href="/auth"
          className={`inline-flex min-h-11 items-center gap-1 rounded-lg text-xs text-slate-600 hover:text-primary transition-colors ${FOCUS_RING}`}
        >
          <span>انصراف و بازگشت به ورود</span>
          <ArrowRight aria-hidden="true" className="w-3.5 h-3.5" />
        </Link>
      </div>
    </form>
  );
}

export default function ResetPasswordPage() {
  const reduceMotion = useReducedMotion();
  return (
    <main className="min-h-screen bg-background text-foreground pt-32 pb-24 px-4 sm:px-6 flex items-center justify-center" dir="rtl">
      <motion.div
        initial={reduceMotion ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: reduceMotion ? 0 : 0.3, ease: [0.23, 1, 0.32, 1] }}
        className="w-full max-w-md"
      >
        <div className="bg-white border border-sky-100 rounded-2xl p-8">
          <div className="text-center mb-8">
            <div aria-hidden="true" className="w-14 h-14 bg-sky-50 rounded-2xl mx-auto mb-4 border border-sky-100 flex items-center justify-center text-primary">
              <KeyRound className="w-7 h-7" />
            </div>
            <h1 className="text-2xl font-black text-slate-900 mb-2">بازیابی رمز عبور</h1>
            <p className="text-slate-600 text-xs">
              تغییر رمز عبور با دریافت کد تأیید پیامکی (OTP)
            </p>
          </div>
          <Suspense fallback={<div className="text-slate-600 text-center py-6 text-sm">در حال بارگذاری...</div>}>
            <ResetPasswordForm />
          </Suspense>
        </div>
      </motion.div>
    </main>
  );
}
