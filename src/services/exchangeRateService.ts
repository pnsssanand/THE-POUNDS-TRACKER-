import { useState, useEffect } from "react";
import { getStoredGbpRate, setStoredGbpRate } from "../lib/format";
import { updateSettings } from "./userService";

const LAST_FETCH_KEY = "pt_gbp_rate_last_fetched_at";

/**
 * Fetch live GBP -> INR exchange rate from free public APIs with fallbacks.
 * Prioritizes Frankfurter (ECB daily/live reference) and currency-api, then open.er-api.
 * Returns the rate rounded to 2 decimal places, or null if all providers fail.
 */
export async function fetchLiveGbpToInrRate(): Promise<number | null> {
  const providers: Array<() => Promise<number | null>> = [
    async () => {
      const res = await fetch(
        "https://api.frankfurter.app/latest?from=GBP&to=INR",
        { cache: "no-store" },
      );
      if (!res.ok) return null;
      const data = await res.json();
      const rate = Number(data?.rates?.INR);
      return Number.isFinite(rate) && rate > 0 ? rate : null;
    },
    async () => {
      const res = await fetch(
        "https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/gbp.json",
        { cache: "no-store" },
      );
      if (!res.ok) return null;
      const data = await res.json();
      const rate = Number(data?.gbp?.inr);
      return Number.isFinite(rate) && rate > 0 ? rate : null;
    },
    async () => {
      const res = await fetch("https://open.er-api.com/v6/latest/GBP", {
        cache: "no-store",
      });
      if (!res.ok) return null;
      const data = await res.json();
      const rate = Number(data?.rates?.INR);
      return Number.isFinite(rate) && rate > 0 ? rate : null;
    },
  ];

  for (const fetchProvider of providers) {
    try {
      const rate = await fetchProvider();
      if (rate !== null) {
        return Math.round(rate * 100) / 100;
      }
    } catch {
      // Try next fallback provider
    }
  }

  return null;
}

/**
 * Automatically fetches the live GBP -> INR rate, saves it to localStorage
 * (notifying all pages), and persists it to the user's Firestore settings.
 */
export async function syncLiveGbpToInrRate(uid?: string): Promise<number | null> {
  const rate = await fetchLiveGbpToInrRate();
  if (rate === null) return null;

  if (typeof window !== "undefined") {
    localStorage.setItem(LAST_FETCH_KEY, Date.now().toString());
  }
  setStoredGbpRate(rate);

  if (uid) {
    try {
      await updateSettings(uid, { gbpToInrRate: rate });
    } catch (err) {
      console.error("Failed to persist live GBP rate to settings:", err);
    }
  }

  return rate;
}

export function getLastGbpRateFetchTime(): number | null {
  if (typeof window === "undefined") return null;
  const raw = localStorage.getItem(LAST_FETCH_KEY);
  if (!raw) return null;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * React hook that returns the active GBP -> INR rate and automatically
 * updates whenever a new live rate is synced across the app.
 */
export function useLiveGbpRate(preferredRate?: number): number {
  const [rate, setRate] = useState<number>(() => {
    if (getLastGbpRateFetchTime()) {
      return getStoredGbpRate();
    }
    return preferredRate && preferredRate > 0 ? preferredRate : getStoredGbpRate();
  });

  useEffect(() => {
    if (getLastGbpRateFetchTime()) {
      setRate(getStoredGbpRate());
    } else if (preferredRate && preferredRate > 0) {
      setRate(preferredRate);
    }
  }, [preferredRate]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const handleRateChange = (e: Event) => {
      const custom = e as CustomEvent<number>;
      if (typeof custom.detail === "number" && custom.detail > 0) {
        setRate(custom.detail);
      } else {
        setRate(getStoredGbpRate());
      }
    };
    window.addEventListener("gbp-rate-changed", handleRateChange);
    return () => window.removeEventListener("gbp-rate-changed", handleRateChange);
  }, []);

  return rate;
}
