"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  Bell,
  Boxes,
  FileDown,
  LayoutDashboard,
  MessageCircle,
  SplitSquareHorizontal,
  Users,
} from "lucide-react";
import { useKiryana } from "@/lib/kiryana-i18n";
import { LanguageToggle } from "./primitives";

interface NavItem {
  href: string;
  labelEn: string;
  labelUr: string;
  icon: React.ReactNode;
}

const OWNER_NAV: NavItem[] = [
  { href: "/owner", labelEn: "Dashboard", labelUr: "ڈیش بورڈ", icon: <LayoutDashboard size={20} /> },
  { href: "/owner/customers", labelEn: "Customers", labelUr: "گاہک", icon: <Users size={20} /> },
  { href: "/owner/stock", labelEn: "Stock & Data", labelUr: "اسٹاک", icon: <Boxes size={20} /> },
  { href: "/owner/exports", labelEn: "Exports", labelUr: "ایکسپورٹس", icon: <FileDown size={20} /> },
  { href: "/owner/trace", labelEn: "AI Trace", labelUr: "ٹریس", icon: <Activity size={20} /> },
];

export function OwnerShell({
  title,
  subtitle,
  pendingCount = 0,
  searchValue,
  onSearchChange,
  children,
}: {
  title: string;
  subtitle?: string;
  pendingCount?: number;
  searchValue?: string;
  onSearchChange?: (val: string) => void;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const { t } = useKiryana();

  return (
    <div className="owner-layout">
      <style>{`
        .owner-layout {
          display: flex;
          min-height: 100vh;
          background: var(--k-bg);
        }
        .owner-sidebar {
          width: 248px;
          flex-shrink: 0;
          background: #E7EFE6;
          border-inline-end: 1.5px solid #D3E1D1;
          padding: 20px 14px;
          display: flex;
          flex-direction: column;
          gap: 18px;
          position: sticky;
          top: 0;
          height: 100vh;
        }
        .owner-main {
          flex: 1;
          min-width: 0;
          padding: 20px 24px 96px;
          max-width: 1360px;
          margin: 0 auto;
        }
        .owner-bottom-bar {
          display: none;
        }
        @media (max-width: 900px) {
          .owner-sidebar { display: none; }
          .owner-main { padding: 14px 14px 96px; }
          .owner-bottom-bar {
            display: grid;
            grid-template-columns: repeat(5, minmax(0, 1fr));
            gap: 4px;
            position: fixed;
            bottom: 0;
            left: 0;
            right: 0;
            z-index: 50;
            background: var(--k-surface);
            border-top: 1.5px solid var(--k-border);
            padding: 6px 8px;
            box-shadow: 0 -6px 20px rgba(59, 42, 26, 0.08);
          }
        }
      `}</style>

      {/* Desktop Sidebar */}
      <aside className="owner-sidebar" aria-label={t("Owner navigation", "مالک نیویگیشن")}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
            padding: "8px 10px",
            backgroundColor: "var(--k-surface)",
            borderRadius: 18,
            border: "1.5px solid var(--k-border)",
          }}
        >
          <img
            src="/images/kiryana/owner-avatar.jpg"
            alt={t("Shop owner avatar", "دکاندار")}
            width={46}
            height={46}
            style={{ borderRadius: "50%", objectFit: "cover", flexShrink: 0 }}
          />
          <div style={{ minWidth: 0 }}>
            <div className="k-display" style={{ fontWeight: 700, fontSize: "1.02rem" }}>
              {t("Kiryana Dost", "کریانہ دوست")}
            </div>
            <div style={{ fontSize: "0.78rem", color: "var(--k-ink-muted)" }}>
              {t("Owner Control", "دکان کا کنٹرول")}
            </div>
          </div>
        </div>

        <nav style={{ display: "grid", gap: 6 }}>
          {OWNER_NAV.map((item) => {
            const active =
              item.href === "/owner" ? pathname === "/owner" : pathname?.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className="k-touch"
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  padding: "10px 14px",
                  borderRadius: 14,
                  fontWeight: active ? 700 : 600,
                  backgroundColor: active ? "var(--k-surface)" : "transparent",
                  color: "var(--k-ink)",
                  boxShadow: active ? "var(--k-shadow)" : "none",
                }}
              >
                {item.icon}
                <span>{t(item.labelEn, item.labelUr)}</span>
              </Link>
            );
          })}
        </nav>

        <div style={{ marginTop: "auto", display: "grid", gap: 8 }}>
          <Link
            href="/chat"
            className="k-touch"
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              padding: "10px 14px",
              borderRadius: 14,
              backgroundColor: "var(--k-primary)",
              color: "var(--k-primary-ink)",
              fontWeight: 700,
            }}
          >
            <MessageCircle size={18} />
            <span>{t("Customer Chat", "کسٹمر چیٹ")}</span>
          </Link>
          <Link
            href="/demo"
            className="k-touch"
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              padding: "10px 14px",
              borderRadius: 14,
              backgroundColor: "var(--k-surface)",
              border: "1.5px solid var(--k-border)",
              color: "var(--k-ink)",
              fontWeight: 700,
            }}
          >
            <SplitSquareHorizontal size={18} />
            <span>{t("Live Split Demo", "لائیو ڈیمو")}</span>
          </Link>
        </div>
      </aside>

      {/* Main Content */}
      <main className="owner-main">
        <header
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            marginBottom: 20,
          }}
        >
          <div>
            <h1 className="k-display" style={{ fontSize: "clamp(1.4rem, 3vw, 1.95rem)", margin: 0 }}>
              {title}
            </h1>
            {subtitle ? (
              <p style={{ margin: "2px 0 0", color: "var(--k-ink-muted)", fontSize: "0.94rem" }}>
                {subtitle}
              </p>
            ) : null}
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
            {onSearchChange ? (
              <label style={{ position: "relative" }}>
                <span className="sr-only">{t("Search orders or customers", "تلاش کریں")}</span>
                <input
                  type="search"
                  value={searchValue || ""}
                  onChange={(e) => onSearchChange(e.target.value)}
                  placeholder={t("Search phone, order #...", "تلاش کریں...")}
                  style={{
                    minHeight: 48,
                    padding: "8px 14px",
                    borderRadius: "var(--k-radius-pill)",
                    border: "1.5px solid var(--k-border)",
                    backgroundColor: "var(--k-surface)",
                    minWidth: 190,
                  }}
                />
              </label>
            ) : null}

            <Link
              href="/owner#decisions"
              className="k-touch"
              aria-label={t(`${pendingCount} items need your OK`, `${pendingCount} فیصلے باقی ہیں`)}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                padding: "8px 14px",
                borderRadius: "var(--k-radius-pill)",
                backgroundColor: pendingCount > 0 ? "var(--k-peach-bg)" : "var(--k-surface)",
                color: pendingCount > 0 ? "var(--k-peach-fg)" : "var(--k-ink)",
                border: "1.5px solid var(--k-border)",
                fontWeight: 700,
              }}
            >
              <Bell size={18} aria-hidden="true" />
              <span>{pendingCount}</span>
            </Link>

            <LanguageToggle />
          </div>
        </header>

        {children}
      </main>

      {/* Mobile Bottom Tab Bar (5 max items, icon + text) */}
      <nav className="owner-bottom-bar" aria-label={t("Mobile navigation", "موبائل نیویگیشن")}>
        {OWNER_NAV.map((item) => {
          const active =
            item.href === "/owner" ? pathname === "/owner" : pathname?.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              style={{
                minHeight: 48,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                gap: 2,
                borderRadius: 12,
                backgroundColor: active ? "var(--k-butter-bg)" : "transparent",
                color: "var(--k-ink)",
                fontSize: "0.72rem",
                fontWeight: active ? 700 : 600,
                textAlign: "center",
              }}
            >
              {item.icon}
              <span>{t(item.labelEn, item.labelUr)}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
