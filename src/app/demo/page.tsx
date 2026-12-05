"use client";

import React from "react";
import Link from "next/link";
import { LayoutDashboard, MessageCircle } from "lucide-react";
import { useKiryana } from "@/lib/kiryana-i18n";
import { Button, LanguageToggle } from "@/components/kiryana/primitives";

export default function LiveDemoSplitPage() {
  const { t } = useKiryana();

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <header
        style={{
          backgroundColor: "var(--k-surface)",
          borderBottom: "1.5px solid var(--k-border)",
          padding: "10px 16px",
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <img
            src="/images/kiryana/hero-banner.jpg"
            alt=""
            width={68}
            height={38}
            style={{ borderRadius: 10, objectFit: "cover" }}
          />
          <div>
            <h1 className="k-display" style={{ fontSize: "1.2rem", margin: 0 }}>
              {t("Kiryana Dost — Live Side-by-Side Demo", "کریانہ دوست — لائیو ڈیمو")}
            </h1>
            <div style={{ fontSize: "0.8rem", color: "var(--k-ink-muted)" }}>
              {t(
                "Left: Customer WhatsApp Simulator • Right: Owner Live Control Board",
                "بائیں: گاہک واٹس ایپ • دائیں: مالک کا لائیو بورڈ"
              )}
            </div>
          </div>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
          <LanguageToggle />
          <Link href="/chat">
            <Button variant="secondary" icon={<MessageCircle size={16} />}>
              {t("Full Chat", "مکمل چیٹ")}
            </Button>
          </Link>
          <Link href="/owner">
            <Button variant="primary" icon={<LayoutDashboard size={16} />}>
              {t("Full Owner", "مکمل ڈیش بورڈ")}
            </Button>
          </Link>
        </div>
      </header>

      <div
        style={{
          flex: 1,
          display: "grid",
          gridTemplateColumns: "minmax(340px, 430px) 1fr",
          gap: 12,
          padding: 12,
          minHeight: "calc(100vh - 70px)",
        }}
      >
        <iframe
          src="/chat"
          title={t("Customer WhatsApp Chat Simulator", "کسٹمر واٹس ایپ چیٹ")}
          style={{
            width: "100%",
            height: "100%",
            minHeight: 680,
            border: "2px solid var(--k-border)",
            borderRadius: 20,
            backgroundColor: "var(--k-bg)",
          }}
        />
        <iframe
          src="/owner"
          title={t("Owner Control Dashboard", "مالک کا کنٹرول ڈیش بورڈ")}
          style={{
            width: "100%",
            height: "100%",
            minHeight: 680,
            border: "2px solid var(--k-border)",
            borderRadius: 20,
            backgroundColor: "var(--k-bg)",
          }}
        />
      </div>
    </div>
  );
}
