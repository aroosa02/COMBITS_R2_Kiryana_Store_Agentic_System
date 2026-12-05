"use client";

import React from "react";
import Link from "next/link";
import { ArrowRightLeft, FileImage, Mic, ShieldAlert } from "lucide-react";
import { formatRs, useKiryana } from "@/lib/kiryana-i18n";
import type { ChatMessageItem } from "@/lib/kiryana-api";
import { Button } from "./primitives";
import { ConfidencePill, OrderSummaryCard } from "./OrderWidgets";

export function ChatBubble({
  msg,
  onQuickReply,
  onCopyWhatsApp,
  busy,
}: {
  msg: ChatMessageItem;
  onQuickReply: (text: string) => void;
  onCopyWhatsApp: (text: string) => void;
  busy?: boolean;
}) {
  const { t } = useKiryana();
  const isInbound = msg.direction === "inbound";

  return (
    <article
      className="k-animate-enter"
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: isInbound ? "flex-end" : "flex-start",
        gap: 8,
        marginBottom: 14,
      }}
    >
      <div
        style={{
          maxWidth: "min(92%, 560px)",
          backgroundColor: isInbound ? "#FFECC8" : "var(--k-surface)",
          border: `1.5px solid ${isInbound ? "#F3C677" : "var(--k-border)"}`,
          borderRadius: isInbound ? "20px 20px 6px 20px" : "20px 20px 20px 6px",
          padding: "12px 16px",
          boxShadow: "var(--k-shadow)",
        }}
      >
        {/* Voice note bubble */}
        {msg.kind === "audio" ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <div
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: "50%",
                  backgroundColor: "var(--k-primary)",
                  color: "var(--k-primary-ink)",
                  display: "grid",
                  placeItems: "center",
                  flexShrink: 0,
                }}
                aria-hidden="true"
              >
                <Mic size={18} />
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 3, height: 26 }} aria-hidden="true">
                {[12, 22, 16, 26, 18, 24, 14, 20, 15].map((h, i) => (
                  <span
                    key={i}
                    style={{
                      width: 4,
                      height: h,
                      borderRadius: 4,
                      backgroundColor: "var(--k-ink)",
                      opacity: 0.72,
                    }}
                  />
                ))}
              </div>
              <span style={{ fontSize: "0.84rem", fontWeight: 700, color: "var(--k-ink-muted)" }}>
                {msg.audio_duration_sec ? `${Math.round(msg.audio_duration_sec)}s` : t("Voice note", "وائس نوٹ")}
              </span>
            </div>
            {msg.media_url ? (
              <audio controls src={msg.media_url} style={{ width: "100%", maxWidth: 300 }} />
            ) : null}
            {msg.transcript ? (
              <div
                style={{
                  backgroundColor: "rgba(255,255,255,0.75)",
                  borderRadius: 12,
                  padding: "8px 10px",
                  fontSize: "0.9rem",
                }}
              >
                <strong style={{ fontSize: "0.78rem", color: "var(--k-ink-muted)", display: "block" }}>
                  {t("I heard:", "سنا گیا متن:")}
                </strong>
                <span>{msg.transcript}</span>
              </div>
            ) : null}
          </div>
        ) : null}

        {/* Photo bubble with extracted list beside it */}
        {msg.kind === "image" ? (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: msg.extracted_items?.length ? "minmax(120px, 160px) 1fr" : "1fr",
              gap: 12,
              alignItems: "start",
            }}
          >
            <div>
              {msg.media_url ? (
                <img
                  src={msg.media_url}
                  alt={t("Handwritten shopping list photo", "ہاتھ سے لکھی فہرست کی تصویر")}
                  style={{
                    width: "100%",
                    maxHeight: 220,
                    objectFit: "cover",
                    borderRadius: 12,
                    border: "1px solid var(--k-border)",
                  }}
                />
              ) : (
                <div style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 700 }}>
                  <FileImage size={18} />
                  <span>{t("Handwritten list photo", "فہرست کی تصویر")}</span>
                </div>
              )}
            </div>
            {msg.extracted_items?.length ? (
              <div
                style={{
                  backgroundColor: "rgba(255,255,255,0.8)",
                  borderRadius: 12,
                  padding: 10,
                  fontSize: "0.86rem",
                }}
              >
                <strong style={{ display: "block", marginBottom: 6 }}>
                  {t("Extracted list:", "پڑھے گئے آئٹمز:")}
                </strong>
                <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 6 }}>
                  {msg.extracted_items.map((item, idx) => (
                    <li
                      key={idx}
                      style={{
                        display: "flex",
                        flexWrap: "wrap",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 6,
                      }}
                    >
                      <span>
                        {item.quantity ?? "?"} {item.unit ?? ""} {item.item}
                        {item.brand ? ` (${item.brand})` : ""}
                      </span>
                      <ConfidencePill confidence={item.confidence} />
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        ) : null}

        {/* Text body */}
        {msg.text ? (
          <p style={{ margin: 0, whiteSpace: "pre-wrap", fontSize: "1rem" }}>{msg.text}</p>
        ) : null}

        {/* Substitute offer card */}
        {msg.reply?.substitute ? (
          <div
            style={{
              marginTop: 10,
              backgroundColor: "var(--k-blue-bg)",
              color: "var(--k-blue-fg)",
              borderRadius: 14,
              padding: 12,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 700, marginBottom: 4 }}>
              <ArrowRightLeft size={16} aria-hidden="true" />
              <span>{t("Substitute Available", "متبادل دستیاب ہے")}</span>
            </div>
            <div style={{ fontSize: "0.9rem" }}>
              {msg.reply.substitute.original_name} {"->"} {msg.reply.substitute.substitute_name} (
              <strong>
                {msg.reply.substitute.price_diff_rs <= 0
                  ? `${formatRs(Math.abs(msg.reply.substitute.price_diff_rs))} ${t("cheaper", "سستا")}`
                  : `${formatRs(msg.reply.substitute.price_diff_rs)} ${t("more", "مہنگا")}`}
              </strong>
              )
            </div>
          </div>
        ) : null}

        {/* Risk flags */}
        {msg.flags?.length ? (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 8 }}>
            {msg.flags.map((f, i) => (
              <span
                key={i}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 4,
                  padding: "3px 10px",
                  borderRadius: 999,
                  backgroundColor: f.level === "hold" ? "var(--k-peach-bg)" : "var(--k-butter-bg)",
                  color: f.level === "hold" ? "var(--k-peach-fg)" : "var(--k-butter-fg)",
                  fontSize: "0.78rem",
                  fontWeight: 700,
                }}
              >
                <ShieldAlert size={13} aria-hidden="true" />
                <span>{f.reason || f.rule}</span>
              </span>
            ))}
          </div>
        ) : null}

        {/* Quick one-tap reply buttons (one question at a time) */}
        {!isInbound && msg.reply?.options?.length ? (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 12 }}>
            {msg.reply.options.map((opt) => (
              <Button
                key={opt}
                variant="primary"
                disabled={busy}
                onClick={() => onQuickReply(opt)}
              >
                {opt}
              </Button>
            ))}
          </div>
        ) : null}

        {/* Timestamp + Trace link */}
        <div
          style={{
            marginTop: 6,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 12,
            fontSize: "0.75rem",
            color: "var(--k-ink-muted)",
          }}
        >
          <span>{new Date(msg.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
          {msg.trace_id ? (
            <Link
              href={`/owner/trace?message_id=${msg.trace_id}`}
              style={{ textDecoration: "underline", fontWeight: 600 }}
            >
              {t("View trace", "ٹریس دیکھیں")}
            </Link>
          ) : null}
        </div>
      </div>

      {/* Embedded order summary / v2 diff card */}
      {msg.order ? (
        <div style={{ width: "min(96%, 560px)" }}>
          <OrderSummaryCard order={msg.order} onCopyWhatsApp={onCopyWhatsApp} />
        </div>
      ) : null}
    </article>
  );
}
