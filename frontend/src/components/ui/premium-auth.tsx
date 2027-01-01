'use client';

import * as React from 'react';
import { AlertTriangle } from 'lucide-react';

export interface PasswordStrength {
  score: number;
  feedback: string[];
  requirements: {
    length: boolean;
    uppercase: boolean;
    lowercase: boolean;
    number: boolean;
    special: boolean;
  };
}

export const calculatePasswordStrength = (password: string): PasswordStrength => {
  const requirements = {
    length: password.length >= 6,
    uppercase: /[A-Z]/.test(password),
    lowercase: /[a-z]/.test(password),
    number: /\d/.test(password),
    special: /[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(password),
  };

  const score = Object.values(requirements).filter(Boolean).length;
  const feedback: string[] = [];

  if (!requirements.length) feedback.push('حداقل ۶ کاراکتر');

  return { score, feedback, requirements };
};

const strengthColor = (score: number) => {
  if (score <= 1) return 'bg-rose-500';
  if (score <= 2) return 'bg-orange-500';
  if (score <= 3) return 'bg-amber-500';
  if (score <= 4) return 'bg-primary';
  return 'bg-emerald-600';
};

const strengthLabel = (score: number) => {
  if (score <= 1) return 'بسیار ضعیف';
  if (score <= 2) return 'ضعیف';
  if (score <= 3) return 'متوسط';
  if (score <= 4) return 'خوب';
  return 'بسیار قوی';
};

export const PasswordStrengthIndicator: React.FC<{ password: string }> = ({ password }) => {
  if (!password) return null;
  const strength = calculatePasswordStrength(password);

  return (
    <div className="mt-2 space-y-2" dir="rtl">
      <div className="flex items-center gap-2">
        <div
          role="progressbar"
          aria-label="قدرت رمز عبور"
          aria-valuemin={0}
          aria-valuemax={5}
          aria-valuenow={strength.score}
          className="flex-1 bg-slate-100 rounded-full h-1.5 overflow-hidden"
        >
          <div
            className={`h-full w-full ${strengthColor(strength.score)} origin-right rounded-full transition-transform duration-300 ease-out`}
            style={{ transform: `scaleX(${strength.score / 5})` }}
          />
        </div>
        <span className="text-[11px] font-bold text-slate-600 min-w-[65px] text-left">
          {strengthLabel(strength.score)}
        </span>
      </div>
      {strength.feedback.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
          {strength.feedback.map((item, index) => (
            <div key={index} className="flex items-center gap-1 text-[11px] text-amber-700 font-medium">
              <AlertTriangle className="h-3 w-3 shrink-0" />
              <span>{item}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};