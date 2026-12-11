"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { getStoredAuth, parseJwtPayload } from "@/lib/auth";

/**
 * Resolves whether the signed-in user is a superuser.
 * `null` while resolving, so callers can render nothing instead of flashing a wrong state.
 * Strictly `is_superuser`: staff-only accounts get `false`.
 */
export function useIsSuperuser(): boolean | null {
  const [isSuperuser, setIsSuperuser] = useState<boolean | null>(null);

  useEffect(() => {
    let cancelled = false;

    const resolve = async () => {
      const { accessToken, user } = getStoredAuth();
      if (!accessToken) {
        if (!cancelled) setIsSuperuser(false);
        return;
      }
      // 1. Stored user object
      if (typeof user?.is_superuser === "boolean") {
        if (!cancelled) setIsSuperuser(user.is_superuser);
        return;
      }
      // 2. JWT payload
      const payload = parseJwtPayload(accessToken);
      if (typeof payload?.is_superuser === "boolean") {
        if (!cancelled) setIsSuperuser(payload.is_superuser);
        return;
      }
      // 3. Authoritative profile
      try {
        const res = await api.get("/api/users/me/");
        if (!cancelled) setIsSuperuser(Boolean(res.data?.is_superuser));
      } catch {
        if (!cancelled) setIsSuperuser(false);
      }
    };

    resolve();
    const onChange = () => resolve();
    window.addEventListener("auth-change", onChange);
    window.addEventListener("storage", onChange);
    return () => {
      cancelled = true;
      window.removeEventListener("auth-change", onChange);
      window.removeEventListener("storage", onChange);
    };
  }, []);

  return isSuperuser;
}
