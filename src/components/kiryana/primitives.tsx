"use client";

import React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Info,
  Languages,
  Package,
  RefreshCw,
  Truck,
  XCircle,
  ZoomIn,
} from "lucide-react";
import { useKiryana } from "@/lib/kiryana-i18n";
import type { OrderStatus } from "@/lib/kiryana-api";

export type ButtonVariant = "primary" | "secondary" | "sage" | "peach" | "danger" | "ghost";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: "md" | "lg";
  loading?: boolean;
  icon?: React.ReactNode;
  fullWidth?: boolean;
}

const VARIANT_STYLES: Record<ButtonVariant, React.CSSProperties> = {
  primary: {
    backgroundColor: "var(--k-primary)",
    color: "var(--k-primary-ink)",
    border: "2px solid var(--k-primary)",
  },
  secondary: {
    backgroundColor: "var(--k-surface)",
    color: "var(--k-ink)",
    border: "2px solid var(--k-border)",
  },
  sage: {
    backgroundColor: "var(--k-sage-bg)",
    color: "var(--k-sage-fg)",
    border: "2px solid #B7DEC2",
  },
  peach: {
    backgroundColor: "var(--k-peach-bg)",
    color: "var(--k-peach-fg)",
    border: "2px solid #F6C3AC",
  },
  danger: {
    backgroundColor: "var(--k-red-bg)",
    color: "var(--k-red-fg)",
    border: "2px solid #F3B8B2",
  },
  ghost: {
    backgroundColor: "transparent",
    color: "var(--k-ink)",
    border: "2px solid transparent",
  },
};

export function Button({
  variant = "primary",
  size = "md",
  loading = false,
  icon,
  fullWidth = false,
  children,
  disabled,
  style,
  ...rest
}: ButtonProps) {
  return (
    <button
      {...rest}
      disabled={disabled || loading}
      style={{
        ...VARIANT_STYLES[variant],
        minHeight: size === "lg" ? 54 : 48,
        minWidth: 48,
        padding: size === "lg" ? "12px 22px" : "10px 16px",
        borderRadius: "var(--k-radius-pill)",
        fontWeight: 700,
        fontSize: "0.97rem",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        cursor: disabled || loading ? "not-allowed" : "pointer",
        opacity: disabled || loading ? 0.65 : 1,
        width: fullWidth ? "100%" : undefined,
        transition: "transform 0.12s ease, opacity 0.15s ease",
        ...style,
      }}
    >
      {loading ? <RefreshCw size={18} className="animate-spin" aria-hidden="true" /> : icon}
      <span>{children}</span>
    </button>
  );
}

export type CardTone = "default" | "sage" | "peach" | "butter" | "blue" | "red";

const TONE_MAP: Record<CardTone, { bg: string; border: string }> = {
  default: { bg: "var(--k-surface)", border: "var(--k-border)" },
  sage: { bg: "var(--k-sage-bg)", border: "#C4E4CB" },
  peach: { bg: "var(--k-peach-bg)", border: "#F7CAB4" },
  butter: { bg: "var(--k-butter-bg)", border: "#F0D88A" },
  blue: { bg: "var(--k-blue-bg)", border: "#C2DDF8" },
  red: { bg: "var(--k-red-bg)", border: "#F4C2BC" },
};

export function Card({
  tone = "default",
  children,
  style,
  className = "",
}: {
  tone?: CardTone;
  children: React.ReactNode;
  style?: React.CSSProperties;
  className?: string;
}) {
  const palette = TONE_MAP[tone];
  return (
    <section
      className={`k-animate-enter ${className}`}
      style={{
        backgroundColor: palette.bg,
        border: `1.5px solid ${palette.border}`,
        borderRadius: "var(--k-radius-card)",
        boxShadow: "var(--k-shadow)",
        padding: 18,
        ...style,
      }}
    >
      {children}
    </section>
  );
}

export function StatTile({
  label,
  value,
  subtext,
  tone = "sage",
  icon,
}: {
  label: string;
  value: string | number;
  subtext?: string;
  tone?: CardTone;
  icon: React.ReactNode;
}) {
  return (
    <Card tone={tone} style={{ padding: 16 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
        <div
          style={{
            width: 44,
            height: 44,
            borderRadius: 14,
            backgroundColor: "rgba(255,255,255,0.72)",
            display: "grid",
            placeItems: "center",
            flexShrink: 0,
          }}
          aria-hidden="true"
        >
          {icon}
        </div>
        <div style={{ textAlign: "end", minWidth: 0 }}>
          <div style={{ fontSize: "0.85rem", fontWeight: 600, color: "var(--k-ink-muted)" }}>
            {label}
          </div>
          <div className="k-display k-money" style={{ fontSize: "1.45rem", color: "var(--k-ink)" }}>
            {value}
          </div>
          {subtext ? (
            <div style={{ fontSize: "0.78rem", color: "var(--k-ink-muted)" }}>{subtext}</div>
          ) : null}
        </div>
      </div>
    </Card>
  );
}

export function StatusBadge({ status }: { status: OrderStatus | string }) {
  const { t } = useKiryana();
  const normalized = status.toLowerCase();

  let bg = "var(--k-butter-bg)";
  let fg = "var(--k-butter-fg)";
  let icon: React.ReactNode = <Clock size={14} aria-hidden="true" />;
  let label = status;

  if (normalized === "new") {
    bg = "var(--k-sage-bg)";
    fg = "var(--k-sage-fg)";
    icon = <CheckCircle2 size={14} aria-hidden="true" />;
    label = t("New", "نیا");
  } else if (normalized === "needs_clarification") {
    bg = "var(--k-butter-bg)";
    fg = "var(--k-butter-fg)";
    icon = <AlertTriangle size={14} aria-hidden="true" />;
    label = t("Needs clarification", "وضاحت درکار");
  } else if (normalized === "packed") {
    bg = "var(--k-blue-bg)";
    fg = "var(--k-blue-fg)";
    icon = <Package size={14} aria-hidden="true" />;
    label = t("Packed", "پیک ہو گیا");
  } else if (normalized === "delivered") {
    bg = "var(--k-sage-bg)";
    fg = "var(--k-sage-fg)";
    icon = <Truck size={14} aria-hidden="true" />;
    label = t("Delivered", "پہنچ گیا");
  } else if (normalized === "cancelled" || normalized === "out_of_stock") {
    bg = "var(--k-red-bg)";
    fg = "var(--k-red-fg)";
    icon = <XCircle size={14} aria-hidden="true" />;
    label = normalized === "cancelled" ? t("Cancelled", "منسوخ") : t("Out of stock", "اسٹاک ختم");
  } else if (normalized === "low_stock") {
    bg = "var(--k-peach-bg)";
    fg = "var(--k-peach-fg)";
    icon = <AlertTriangle size={14} aria-hidden="true" />;
    label = t("Low stock", "کم اسٹاک");
  }

  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        padding: "5px 12px",
        borderRadius: "var(--k-radius-pill)",
        backgroundColor: bg,
        color: fg,
        fontWeight: 700,
        fontSize: "0.82rem",
        whiteSpace: "nowrap",
      }}
    >
      {icon}
      <span>{label}</span>
    </span>
  );
}

export function Toast({
  message,
  tone = "sage",
  onClose,
}: {
  message: string | null;
  tone?: "sage" | "peach" | "red";
  onClose?: () => void;
}) {
  if (!message) return null;
  const bg =
    tone === "red" ? "var(--k-red-bg)" : tone === "peach" ? "var(--k-peach-bg)" : "var(--k-sage-bg)";
  const fg =
    tone === "red" ? "var(--k-red-fg)" : tone === "peach" ? "var(--k-peach-fg)" : "var(--k-sage-fg)";

  return (
    <div
      role="status"
      aria-live="polite"
      className="k-animate-enter"
      style={{
        position: "fixed",
        bottom: 84,
        left: "50%",
        transform: "translateX(-50%)",
        zIndex: 60,
        backgroundColor: bg,
        color: fg,
        border: "2px solid currentColor",
        borderRadius: "var(--k-radius-pill)",
        padding: "10px 18px",
        display: "flex",
        alignItems: "center",
        gap: 10,
        boxShadow: "var(--k-shadow-hover)",
        maxWidth: "92vw",
        fontWeight: 700,
      }}
    >
      <CheckCircle2 size={18} aria-hidden="true" />
      <span>{message}</span>
      {onClose ? (
        <button
          type="button"
          onClick={onClose}
          style={{
            background: "transparent",
            border: "none",
            color: "inherit",
            fontWeight: 800,
            cursor: "pointer",
            minWidth: 32,
            minHeight: 32,
          }}
          aria-label="Close notification"
        >
          ✕
        </button>
      ) : null}
    </div>
  );
}

export function EmptyState({
  title,
  hint,
  imageSrc,
  action,
}: {
  title: string;
  hint: string;
  imageSrc?: string;
  action?: React.ReactNode;
}) {
  return (
    <Card
      style={{
        textAlign: "center",
        padding: "28px 20px",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 12,
      }}
    >
      {imageSrc ? (
        <img
          src={imageSrc}
          alt=""
          width={140}
          height={140}
          style={{ borderRadius: 20, objectFit: "cover" }}
        />
      ) : (
        <div
          style={{
            width: 56,
            height: 56,
            borderRadius: 18,
            backgroundColor: "var(--k-surface-muted)",
            display: "grid",
            placeItems: "center",
          }}
          aria-hidden="true"
        >
          <Info size={26} />
        </div>
      )}
      <h3 className="k-display" style={{ fontSize: "1.2rem", margin: 0 }}>
        {title}
      </h3>
      <p style={{ color: "var(--k-ink-muted)", maxWidth: 400, margin: 0 }}>{hint}</p>
      {action}
    </Card>
  );
}

export function Skeleton({ height = 72 }: { height?: number }) {
  return <div className="k-skeleton" style={{ width: "100%", height }} aria-hidden="true" />;
}

export function ErrorBanner({
  message,
  onRetry,
}: {
  message: string | null;
  onRetry?: () => void;
}) {
  const { t } = useKiryana();
  if (!message) return null;
  return (
    <div
      role="alert"
      style={{
        backgroundColor: "var(--k-red-bg)",
        color: "var(--k-red-fg)",
        border: "1.5px solid #F0B6B0",
        borderRadius: 16,
        padding: "12px 16px",
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <AlertTriangle size={20} aria-hidden="true" />
        <span style={{ fontWeight: 600 }}>{message}</span>
      </div>
      {onRetry ? (
        <Button variant="secondary" onClick={onRetry} icon={<RefreshCw size={16} />}>
          {t("Retry", "دوبارہ کوشش کریں")}
        </Button>
      ) : null}
    </div>
  );
}

export function LanguageToggle() {
  const { lang, toggleLang, largeText, toggleLargeText } = useKiryana();
  return (
    <div style={{ display: "inline-flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
      <button
        type="button"
        onClick={toggleLang}
        className="k-touch"
        style={{
          padding: "8px 14px",
          borderRadius: "var(--k-radius-pill)",
          border: "2px solid var(--k-border)",
          backgroundColor: "var(--k-surface)",
          color: "var(--k-ink)",
          fontWeight: 700,
          display: "inline-flex",
          alignItems: "center",
          gap: 6,
          cursor: "pointer",
        }}
        aria-label={lang === "en" ? "Switch to Urdu" : "Switch to English"}
      >
        <Languages size={18} aria-hidden="true" />
        <span>{lang === "en" ? "EN / اردو" : "اردو / EN"}</span>
      </button>
      <button
        type="button"
        onClick={toggleLargeText}
        className="k-touch"
        aria-pressed={largeText}
        style={{
          padding: "8px 12px",
          borderRadius: "var(--k-radius-pill)",
          border: largeText ? "2px solid var(--k-ink)" : "2px solid var(--k-border)",
          backgroundColor: largeText ? "var(--k-butter-bg)" : "var(--k-surface)",
          color: "var(--k-ink)",
          fontWeight: 700,
          display: "inline-flex",
          alignItems: "center",
          gap: 4,
          cursor: "pointer",
        }}
      >
        <ZoomIn size={17} aria-hidden="true" />
        <span>{largeText ? "A+ On" : "A+"}</span>
      </button>
    </div>
  );
}
