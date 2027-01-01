"use client";

import React, { useEffect, useState } from "react";
import { Building, Loader2 } from "lucide-react";
import {
  fetchProvinces,
  fetchCities,
  Province,
  City,
} from "@/lib/address-shipping-api";

interface IranGeoSelectProps {
  provinceId?: number;
  cityId?: number;
  onProvinceChange: (province: Province | null) => void;
  onCityChange: (city: City | null) => void;
  provinceError?: string;
  cityError?: string;
  disabled?: boolean;
}

export function IranGeoSelect({
  provinceId,
  cityId,
  onProvinceChange,
  onCityChange,
  provinceError,
  cityError,
  disabled = false,
}: IranGeoSelectProps) {
  const [provinces, setProvinces] = useState<Province[]>([]);
  const [cities, setCities] = useState<City[]>([]);
  const [isLoadingProvinces, setIsLoadingProvinces] = useState(false);
  const [isLoadingCities, setIsLoadingCities] = useState(false);

  // Load provinces on initial render
  useEffect(() => {
    let isMounted = true;
    async function load() {
      setIsLoadingProvinces(true);
      try {
        const data = await fetchProvinces();
        if (isMounted) {
          setProvinces(data);
        }
      } catch (e) {
        console.error("Failed to load Iranian provinces:", e);
      } finally {
        if (isMounted) {
          setIsLoadingProvinces(false);
        }
      }
    }
    load();
    return () => {
      isMounted = false;
    };
  }, []);

  // Load cities whenever provinceId changes
  useEffect(() => {
    let isMounted = true;
    if (!provinceId) {
      setCities([]);
      return;
    }

    async function load() {
      setIsLoadingCities(true);
      try {
        const data = await fetchCities(provinceId!);
        if (isMounted) {
          setCities(data);
        }
      } catch (e) {
        console.error(`Failed to load cities for province ${provinceId}:`, e);
      } finally {
        if (isMounted) {
          setIsLoadingCities(false);
        }
      }
    }
    load();
    return () => {
      isMounted = false;
    };
  }, [provinceId]);

  const uid = React.useId();
  const provinceSelectId = `${uid}-province`;
  const citySelectId = `${uid}-city`;

  const handleProvinceSelect = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const val = e.target.value;
    if (!val) {
      onProvinceChange(null);
      onCityChange(null);
      return;
    }
    const pid = Number(val);
    const found = provinces.find((p) => p.id === pid) || null;
    onProvinceChange(found);
    onCityChange(null);
  };

  const handleCitySelect = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const val = e.target.value;
    if (!val) {
      onCityChange(null);
      return;
    }
    const cid = Number(val);
    const found = cities.find((c) => c.id === cid) || null;
    onCityChange(found);
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {/* Province Select */}
      <div className="space-y-1.5">
        <label htmlFor={provinceSelectId} className="text-xs font-bold text-foreground flex items-center justify-between">
          <span className="flex items-center gap-1.5">
            <Building className="w-3.5 h-3.5 text-muted-foreground" aria-hidden="true" />
            استان
          </span>
          {isLoadingProvinces && (
            <span className="text-[11px] text-muted-foreground flex items-center gap-1 font-normal">
              <Loader2 className="w-3 h-3 animate-spin text-primary" aria-hidden="true" />
              در حال دریافت...
            </span>
          )}
        </label>
        <div className="relative">
          <select
            id={provinceSelectId}
            value={provinceId ? String(provinceId) : ""}
            onChange={handleProvinceSelect}
            disabled={disabled || isLoadingProvinces}
            aria-invalid={provinceError ? true : undefined}
            aria-describedby={provinceError ? `${provinceSelectId}-error` : undefined}
            className={`w-full h-12 px-3 text-sm rounded-xl bg-card border text-foreground transition-colors duration-150 appearance-none cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60 ${
              provinceError ? "border-destructive" : "border-input"
            }`}
          >
            <option value="">انتخاب استان...</option>
            {provinces.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
        {provinceError && (
          <p id={`${provinceSelectId}-error`} className="text-destructive text-xs mt-1">{provinceError}</p>
        )}
      </div>

      {/* City Select */}
      <div className="space-y-1.5">
        <label htmlFor={citySelectId} className="text-xs font-bold text-foreground flex items-center justify-between">
          <span className="flex items-center gap-1.5">
            <Building className="w-3.5 h-3.5 text-muted-foreground" aria-hidden="true" />
            شهر
          </span>
          {isLoadingCities && (
            <span className="text-[11px] text-muted-foreground flex items-center gap-1 font-normal">
              <Loader2 className="w-3 h-3 animate-spin text-primary" aria-hidden="true" />
              در حال بارگذاری...
            </span>
          )}
        </label>
        <div className="relative">
          <select
            id={citySelectId}
            value={cityId ? String(cityId) : ""}
            onChange={handleCitySelect}
            disabled={disabled || !provinceId || isLoadingCities}
            aria-invalid={cityError ? true : undefined}
            aria-describedby={cityError ? `${citySelectId}-error` : undefined}
            className={`w-full h-12 px-3 text-sm rounded-xl bg-card border text-foreground transition-colors duration-150 appearance-none cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60 disabled:cursor-not-allowed ${
              cityError ? "border-destructive" : "border-input"
            }`}
          >
            <option value="">
              {!provinceId ? "ابتدا استان را انتخاب کنید" : "انتخاب شهر..."}
            </option>
            {cities.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        {cityError && <p id={`${citySelectId}-error`} className="text-destructive text-xs mt-1">{cityError}</p>}
      </div>
    </div>
  );
}
