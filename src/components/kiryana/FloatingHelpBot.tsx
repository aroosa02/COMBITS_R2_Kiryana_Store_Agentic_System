"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion, useReducedMotion } from "motion/react";
import { HelpCircle } from "lucide-react";
import { useKiryana } from "@/lib/kiryana-i18n";

export function FloatingHelpBot() {
  const pathname = usePathname();
  const { t } = useKiryana();
  const reduced = useReducedMotion();

  if (pathname === "/help") return null;

  return (
    <Link
      href="/help"
      aria-label={t("Need help? Open Help Bot", "مدد چاہیے؟ ہیلپ بوٹ کھولیں")}
      style={{
        position: "fixed",
        bottom: 84,
        right: 18,
        zIndex: 55,
        textDecoration: "none",
      }}
    >
      <motion.div
        animate={reduced ? undefined : { y: [0, -6, 0] }}
        transition={reduced ? undefined : { duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
        whileHover={reduced ? undefined : { scale: 1.07 }}
        whileTap={reduced ? undefined : { scale: 0.94 }}
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          backgroundColor: "#FFFFFF",
          border: "2.5px solid #1B5E20",
          borderRadius: 999,
          padding: "6px 14px 6px 6px",
          boxShadow: "0 10px 26px rgba(27, 94, 32, 0.24)",
          color: "#1A241E",
        }}
      >
        <img
          src="/images/kiryana/hero-banner.jpg"
          alt=""
          width={44}
          height={44}
          style={{
            borderRadius: "50%",
            objectFit: "cover",
            border: "2px solid #E8EDE4",
          }}
        />
        <div style={{ display: "grid", lineHeight: 1.15 }}>
          <span style={{ fontWeight: 800, fontSize: "0.88rem", color: "#1B5E20", display: "inline-flex", alignItems: "center", gap: 4 }}>
            <HelpCircle size={15} />
            {t("Help Bot", "مدد بوٹ")}
          </span>
          <span style={{ fontSize: "0.72rem", color: "#55635A", fontWeight: 600 }}>
            {t("Tap for help", "مدد کے لیے دبائیں")}
          </span>
        </div>
      </motion.div>
    </Link>
  );
}
