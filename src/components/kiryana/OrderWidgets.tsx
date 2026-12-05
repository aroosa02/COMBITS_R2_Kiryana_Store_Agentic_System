"use client";

import React from "react";
import { Check, Copy, ExternalLink, FileDown, Lock, PackageCheck, ShoppingBag, Truck } from "lucide-react";
import { formatRs, useKiryana } from "@/lib/kiryana-i18n";
import { whatsappLink } from "@/lib/phone";
import type { OrderLineOut, OrderOut } from "@/lib/kiryana-api";
import { kiryanaApi } from "@/lib/kiryana-api";
import { Button, Card, StatusBadge } from "./primitives";

export function ConfidencePill({ confidence }: { confidence?: number | null }) {
  const { t } = useKiryana();
  if (confidence === null || confidence === undefined) return null;
  const pct = Math.round(confidence * 100);
  const isHigh = confidence >= 0.85;
  const isMid = confidence >= 0.7 && confidence < 0.85;

  const bg = isHigh
    ? "var(--k-sage-bg)"
    : isMid
      ? "var(--k-butter-bg)"
      : "var(--k-red-bg)";
  const fg = isHigh
    ? "var(--k-sage-fg)"
    : isMid
      ? "var(--k-butter-fg)"
      : "var(--k-red-fg)";
  const label = isHigh
    ? t(`High (${pct}%)`, `یقینی (${pct}%)`)
    : t(`Check this (${pct}%)`, `چیک کریں (${pct}%)`);

  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        padding: "2px 10px",
        borderRadius: "var(--k-radius-pill)",
        backgroundColor: bg,
        color: fg,
        fontSize: "0.75rem",
        fontWeight: 700,
      }}
    >
      {label}
    </span>
  );
}

export function OrderLineItem({ line }: { line: OrderLineOut }) {
  const { lang, t } = useKiryana();
  const title = lang === "ur" && line.name_ur ? line.name_ur : line.name_en;

  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "flex-start",
        gap: 12,
        padding: "10px 0",
        borderBottom: "1px dashed var(--k-border)",
      }}
    >
      <div style={{ minWidth: 0 }}>
        <div style={{ fontWeight: 700, fontSize: "0.98rem" }}>
          {title}{" "}
          <span style={{ color: "var(--k-ink-muted)", fontWeight: 500, fontSize: "0.84rem" }}>
            ({line.sku})
          </span>
        </div>
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 8,
            marginTop: 4,
            fontSize: "0.86rem",
            color: "var(--k-ink-muted)",
          }}
        >
          <span>
            {line.quantity} {line.unit} × {formatRs(line.unit_price)}
          </span>
          {line.tier_note ? (
            <span
              style={{
                backgroundColor: "var(--k-sage-bg)",
                color: "var(--k-sage-fg)",
                padding: "1px 8px",
                borderRadius: 999,
                fontWeight: 700,
                fontSize: "0.75rem",
              }}
            >
              {line.tier_note}
            </span>
          ) : null}
          {line.substituted_from ? (
            <span
              style={{
                backgroundColor: "var(--k-blue-bg)",
                color: "var(--k-blue-fg)",
                padding: "1px 8px",
                borderRadius: 999,
                fontWeight: 700,
                fontSize: "0.75rem",
              }}
            >
              {t(`Sub for ${line.substituted_from}`, `${line.substituted_from} کا متبادل`)}
            </span>
          ) : null}
          <ConfidencePill confidence={line.confidence} />
        </div>
      </div>
      <div className="k-money" style={{ fontSize: "1.02rem", whiteSpace: "nowrap" }}>
        {formatRs(line.line_total)}
      </div>
    </div>
  );
}

export function DiffLine({ line }: { line: OrderLineOut }) {
  const { lang, t } = useKiryana();
  const change = line.change || "none";
  const title = lang === "ur" && line.name_ur ? line.name_ur : line.name_en;

  const rowStyle: React.CSSProperties =
    change === "changed"
      ? { backgroundColor: "var(--k-butter-bg)", borderRadius: 12, padding: "10px 12px" }
      : change === "added"
        ? { backgroundColor: "var(--k-sage-bg)", borderRadius: 12, padding: "10px 12px" }
        : change === "removed"
          ? { backgroundColor: "var(--k-red-bg)", borderRadius: 12, padding: "10px 12px" }
          : { padding: "10px 4px", borderBottom: "1px dashed var(--k-border)" };

  const badgeText =
    change === "changed"
      ? t("Changed", "تبدیل")
      : change === "added"
        ? t("Added", "نیا شامل")
        : change === "removed"
          ? t("Removed", "ہٹایا گیا")
          : null;

  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        gap: 12,
        marginBottom: 6,
        ...rowStyle,
      }}
    >
      <div style={{ minWidth: 0 }}>
        <div
          style={{
            fontWeight: 700,
            textDecoration: change === "removed" ? "line-through" : "none",
          }}
        >
          {title}
        </div>
        <div style={{ fontSize: "0.86rem", color: "var(--k-ink-muted)", display: "flex", gap: 8, flexWrap: "wrap" }}>
          {change === "changed" && line.old_quantity ? (
            <span>
              {line.old_quantity} {"->"} {line.quantity} {line.unit}
            </span>
          ) : (
            <span>
              {line.quantity} {line.unit} × {formatRs(line.unit_price)}
            </span>
          )}
          {badgeText ? (
            <span
              style={{
                fontWeight: 800,
                fontSize: "0.75rem",
                padding: "1px 8px",
                borderRadius: 999,
                backgroundColor: "rgba(255,255,255,0.8)",
                color: "var(--k-ink)",
              }}
            >
              {badgeText}
            </span>
          ) : null}
        </div>
      </div>
      <div
        className="k-money"
        style={{
          whiteSpace: "nowrap",
          textDecoration: change === "removed" ? "line-through" : "none",
        }}
      >
        {change === "changed" && line.old_line_total !== undefined && line.old_line_total !== null
          ? `${formatRs(line.old_line_total)} -> ${formatRs(line.line_total)}`
          : formatRs(line.line_total)}
      </div>
    </div>
  );
}

export function OrderTimeline({ status }: { status: OrderOut["status"] }) {
  const { t } = useKiryana();
  const steps = [
    { key: "new", label: t("Confirmed", "تصدیق شدہ"), icon: <ShoppingBag size={16} /> },
    { key: "packed", label: t("Packed", "پیک ہو گیا"), icon: <PackageCheck size={16} /> },
    { key: "delivered", label: t("Delivered", "پہنچ گیا"), icon: <Truck size={16} /> },
  ];

  const rank =
    status === "delivered" ? 3 : status === "packed" ? 2 : status === "new" ? 1 : 0;

  return (
    <div
      aria-label={t("Order progress", "آرڈر کی صورتحال")}
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
        gap: 8,
        marginTop: 10,
      }}
    >
      {steps.map((step, idx) => {
        const done = rank >= idx + 1;
        return (
          <div
            key={step.key}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              padding: "8px 10px",
              borderRadius: 12,
              backgroundColor: done ? "var(--k-sage-bg)" : "var(--k-surface-muted)",
              color: done ? "var(--k-sage-fg)" : "var(--k-ink-muted)",
              fontWeight: done ? 700 : 500,
              fontSize: "0.82rem",
            }}
          >
            {done ? <Check size={15} aria-hidden="true" /> : step.icon}
            <span>{step.label}</span>
          </div>
        );
      })}
    </div>
  );
}

export function OrderSummaryCard({
  order,
  onCopyWhatsApp,
}: {
  order: OrderOut;
  onCopyWhatsApp?: (text: string) => void;
}) {
  const { lang, t } = useKiryana();
  const hasDiff = order.version >= 2 || order.lines.some((l) => l.change && l.change !== "none");

  const fallbackConfirmText = [
    `*Kiryana Dost — Order #${order.id}* (v${order.version || 1})`,
    ...order.lines.map((l) =>
      l.change === "removed"
        ? `~${l.name_en}: ${l.quantity} ${l.unit}~ (Removed)`
        : `- ${l.name_en}: ${l.quantity} ${l.unit} = *${formatRs(l.line_total)}*`
    ),
    `*Total: ${formatRs(order.total)}*`,
    order.payment ? `Payment: ${order.payment}` : "",
    order.delivery_date ? `Delivery: ${order.delivery_date}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  const waTargetPhone = order.customer_phone || "";
  const realWaHref = waTargetPhone
    ? whatsappLink(waTargetPhone, order.whatsapp_confirmation || fallbackConfirmText)
    : null;

  return (
    <Card tone="default" style={{ padding: 16 }}>
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 8,
          marginBottom: 10,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <strong className="k-display" style={{ fontSize: "1.08rem" }}>
            {t(`Order #${order.id}`, `آرڈر #${order.id}`)}
          </strong>
          {order.version > 0 ? (
            <span
              style={{
                backgroundColor: hasDiff ? "var(--k-butter-bg)" : "var(--k-surface-muted)",
                color: hasDiff ? "var(--k-butter-fg)" : "var(--k-ink)",
                padding: "2px 10px",
                borderRadius: 999,
                fontWeight: 700,
                fontSize: "0.78rem",
              }}
            >
              v{order.version}
            </span>
          ) : null}
        </div>
        <StatusBadge status={order.status} />
      </div>

      {order.status === "packed" ? (
        <div
          style={{
            backgroundColor: "var(--k-blue-bg)",
            color: "var(--k-blue-fg)",
            padding: "8px 12px",
            borderRadius: 12,
            fontSize: "0.84rem",
            fontWeight: 600,
            display: "flex",
            alignItems: "center",
            gap: 6,
            marginBottom: 8,
          }}
        >
          <Lock size={15} aria-hidden="true" />
          <span>{t("Packed — further edits need owner OK", "پیک ہو چکا — تبدیلی کے لیے مالک کی اجازت درکار ہے")}</span>
        </div>
      ) : null}

      <div>
        {order.lines.map((line) =>
          hasDiff ? <DiffLine key={line.id} line={line} /> : <OrderLineItem key={line.id} line={line} />
        )}
      </div>

      <div
        style={{
          marginTop: 12,
          paddingTop: 10,
          borderTop: "1.5px solid var(--k-border)",
          display: "flex",
          flexDirection: "column",
          gap: 4,
        }}
      >
        {order.discount_total ? (
          <div style={{ display: "flex", justifyContent: "space-between", color: "var(--k-sage-fg)", fontSize: "0.9rem" }}>
            <span>{t("Bulk savings", "بڑی خریداری کی بچت")}</span>
            <span className="k-money">-{formatRs(order.discount_total)}</span>
          </div>
        ) : null}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "1.14rem" }}>
          <strong>{t("Total", "کل رقم")}</strong>
          <strong className="k-display k-money" style={{ fontSize: "1.25rem" }}>
            {formatRs(order.total)}
          </strong>
        </div>
        {order.diff?.total_delta ? (
          <div style={{ fontSize: "0.85rem", color: "var(--k-butter-fg)", fontWeight: 700 }}>
            {t("Change from previous version:", "پچھلے بل سے فرق:")}{" "}
            {Number(order.diff.total_delta) >= 0 ? "+" : ""}
            {formatRs(order.diff.total_delta)}
          </div>
        ) : null}
        <div style={{ fontSize: "0.85rem", color: "var(--k-ink-muted)", display: "flex", flexWrap: "wrap", gap: 12 }}>
          {order.payment ? (
            <span>
              {t("Payment:", "ادائیگی:")} <strong>{order.payment}</strong>
            </span>
          ) : null}
          {order.delivery_date ? (
            <span>
              {t("Delivery:", "ترسیل:")} <strong>{order.delivery_date}</strong>
            </span>
          ) : null}
          {order.credit_used ? (
            <span>
              {t("Credit used:", "کھاتہ:")} <strong className="k-money">{formatRs(order.credit_used)}</strong>
            </span>
          ) : null}
        </div>
      </div>

      <OrderTimeline status={order.status} />

      {order.status !== "needs_clarification" && order.id ? (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 12 }}>
          <a
            href={kiryanaApi.getOrderInvoiceUrl(order.id, order.version, lang)}
            target="_blank"
            rel="noopener noreferrer"
            style={{ textDecoration: "none", flex: "1 1 160px" }}
          >
            <Button variant="secondary" fullWidth icon={<FileDown size={17} />}>
              {t("Download PDF Bill", "پی ڈی ایف بل ڈاؤن لوڈ")}
            </Button>
          </a>
          {onCopyWhatsApp ? (
            <Button
              variant="sage"
              style={{ flex: "1 1 160px" }}
              icon={<Copy size={17} />}
              onClick={() => onCopyWhatsApp(order.whatsapp_confirmation || fallbackConfirmText)}
            >
              {t("Copy WhatsApp Slip", "واٹس ایپ رسید کاپی کریں")}
            </Button>
          ) : null}
          {realWaHref ? (
            <a
              href={realWaHref}
              target="_blank"
              rel="noopener noreferrer"
              style={{ textDecoration: "none", flex: "1 1 170px" }}
            >
              <Button
                variant="primary"
                fullWidth
                icon={<ExternalLink size={17} />}
                style={{ backgroundColor: "#25D366", borderColor: "#25D366", color: "#0B2E19" }}
              >
                {t("Send on Real WhatsApp", "اصلی واٹس ایپ پر بھیجیں")}
              </Button>
            </a>
          ) : null}
        </div>
      ) : null}
    </Card>
  );
}
