"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { FloatingHelpBot } from "@/components/kiryana/FloatingHelpBot";

export type Lang = "en" | "ur";

interface KiryanaContextValue {
  lang: Lang;
  setLang: (lang: Lang) => void;
  toggleLang: () => void;
  largeText: boolean;
  setLargeText: (v: boolean) => void;
  toggleLargeText: () => void;
  t: (en: string, ur: string) => string;
}

const KiryanaContext = createContext<KiryanaContextValue | null>(null);

export function KiryanaProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>("en");
  const [largeText, setLargeTextState] = useState(false);

  useEffect(() => {
    const tId = setTimeout(() => {
      const savedLang = localStorage.getItem("kiryana_lang");
      if (savedLang === "en" || savedLang === "ur") {
        setLangState(savedLang);
      }
      const savedLarge = localStorage.getItem("kiryana_large_text");
      if (savedLarge === "true") {
        setLargeTextState(true);
      }
    }, 0);

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }
    return () => clearTimeout(tId);
  }, []);

  const setLang = (next: Lang) => {
    setLangState(next);
    if (typeof window !== "undefined") {
      localStorage.setItem("kiryana_lang", next);
    }
  };

  const setLargeText = (v: boolean) => {
    setLargeTextState(v);
    if (typeof window !== "undefined") {
      localStorage.setItem("kiryana_large_text", String(v));
    }
  };

  const value: KiryanaContextValue = {
    lang,
    setLang,
    toggleLang: () => setLang(lang === "en" ? "ur" : "en"),
    largeText,
    setLargeText,
    toggleLargeText: () => setLargeText(!largeText),
    t: (en, ur) => (lang === "ur" ? ur : en),
  };

  return (
    <KiryanaContext.Provider value={value}>
      <div
        className="k-app"
        lang={lang}
        dir={lang === "ur" ? "rtl" : "ltr"}
        data-large-text={largeText ? "true" : "false"}
      >
        {children}
        <FloatingHelpBot />
      </div>
    </KiryanaContext.Provider>
  );
}

export function useKiryana() {
  const ctx = useContext(KiryanaContext);
  if (!ctx) {
    throw new Error("useKiryana must be used inside KiryanaProvider");
  }
  return ctx;
}

export function formatRs(amount: number | string | null | undefined): string {
  if (amount === null || amount === undefined || amount === "") return "Rs 0";
  const num = typeof amount === "string" ? Number(amount) : amount;
  if (Number.isNaN(num)) return `Rs ${amount}`;
  const formatted = new Intl.NumberFormat("en-PK", {
    maximumFractionDigits: 2,
  }).format(num);
  return `Rs ${formatted}`;
}
