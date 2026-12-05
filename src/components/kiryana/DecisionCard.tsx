"use client";

import React, { useState } from "react";
import { Check, Edit3, ShieldAlert, X } from "lucide-react";
import { useKiryana } from "@/lib/kiryana-i18n";
import type { DecisionOut, ProductItem } from "@/lib/kiryana-api";
import { Button, Card } from "./primitives";

export function DecisionCard({
  decision,
  products,
  onResolve,
  busy,
}: {
  decision: DecisionOut;
  products: ProductItem[];
  onResolve: (
    id: number,
    payload: {
      action: "approve" | "reject" | "correct" | "reply";
      sku?: string;
      quantity?: number;
      learn_scope?: "customer" | "global";
      text?: string;
    }
  ) => Promise<void>;
  busy?: boolean;
}) {
  const { t } = useKiryana();
  const [correctOpen, setCorrectOpen] = useState(false);
  const [selectedSku, setSelectedSku] = useState(
    decision.suggested_skus?.[0]?.sku || products[0]?.sku || ""
  );
  const [qtyText, setQtyText] = useState("");
  const [learnScope, setLearnScope] = useState<"customer" | "global">("customer");
  const [replyText, setReplyText] = useState("");

  const isComplaintOrQuestion =
    decision.type === "complaint" ||
    decision.type === "general_question" ||
    decision.type === "price_dispute" ||
    decision.type === "out_of_scope";

  return (
    <Card tone="peach" style={{ padding: 18 }}>
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 10 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <ShieldAlert size={20} color="var(--k-peach-fg)" aria-hidden="true" />
          <strong className="k-display" style={{ fontSize: "1.08rem", color: "var(--k-peach-fg)" }}>
            {decision.customer_name || t("New Number", "نیا نمبر")}{" "}
            {decision.customer_phone ? `(${decision.customer_phone})` : ""}
          </strong>
        </div>
        <span
          style={{
            backgroundColor: "rgba(255,255,255,0.75)",
            padding: "3px 10px",
            borderRadius: 999,
            fontSize: "0.78rem",
            fontWeight: 700,
          }}
        >
          {decision.type.replace(/_/g, " ")}
        </span>
      </div>

      <p style={{ margin: "8px 0 6px", fontWeight: 700, fontSize: "1rem" }}>{decision.reason}</p>

      {decision.message_text ? (
        <div
          style={{
            backgroundColor: "rgba(255,255,255,0.78)",
            borderRadius: 12,
            padding: "8px 12px",
            fontSize: "0.9rem",
            marginBottom: 8,
          }}
        >
          <span style={{ color: "var(--k-ink-muted)", fontWeight: 600 }}>
            {t("Customer wrote:", "گاہک کا پیغام:")}{" "}
          </span>
          “{decision.message_text}”
        </div>
      ) : null}

      {decision.values && Object.keys(decision.values).length > 0 ? (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 10 }}>
          {Object.entries(decision.values).map(([k, v]) => (
            <span
              key={k}
              style={{
                backgroundColor: "rgba(255,255,255,0.8)",
                padding: "4px 10px",
                borderRadius: 10,
                fontSize: "0.82rem",
                fontWeight: 700,
              }}
            >
              {k}: {String(v)}
            </span>
          ))}
        </div>
      ) : null}

      {decision.media_url ? (
        <div style={{ marginBottom: 10 }}>
          {decision.media_url.match(/\.(jpg|jpeg|png|webp)$/i) ? (
            <img
              src={decision.media_url}
              alt={t("Customer attachment", "گاہک کی تصویر")}
              style={{ maxWidth: 220, borderRadius: 12, border: "1px solid var(--k-border)" }}
            />
          ) : (
            <audio controls src={decision.media_url} />
          )}
        </div>
      ) : null}

      {isComplaintOrQuestion ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 8 }}>
          <label style={{ fontSize: "0.85rem", fontWeight: 700 }}>
            {t("Reply to customer (optional):", "گاہک کو جواب (اختیاری):")}
            <input
              type="text"
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              placeholder={t("e.g. Sorry! We will replace those eggs today.", "معذرت! آج ہم انڈے تبدیل کر دیں گے۔")}
              style={{
                width: "100%",
                minHeight: 48,
                marginTop: 4,
                padding: "10px 14px",
                borderRadius: 14,
                border: "1.5px solid var(--k-border)",
                backgroundColor: "var(--k-surface)",
                fontSize: "0.95rem",
              }}
            />
          </label>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            <Button
              variant="sage"
              disabled={busy}
              icon={<Check size={17} />}
              onClick={() => onResolve(decision.id, { action: "reply", text: replyText })}
            >
              {t("Send Reply & Mark Done", "جواب بھیجیں اور مکمل کریں")}
            </Button>
            <Button
              variant="secondary"
              disabled={busy}
              icon={<X size={17} />}
              onClick={() => onResolve(decision.id, { action: "reject" })}
            >
              {t("Dismiss", "ختم کریں")}
            </Button>
          </div>
        </div>
      ) : (
        <>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 10 }}>
            <Button
              variant="sage"
              disabled={busy}
              icon={<Check size={18} />}
              onClick={() => onResolve(decision.id, { action: "approve" })}
            >
              {t("Approve", "منظور کریں")}
            </Button>
            <Button
              variant="primary"
              disabled={busy}
              icon={<Edit3 size={18} />}
              onClick={() => setCorrectOpen((v) => !v)}
            >
              {t("Correct", "درست کریں")}
            </Button>
            <Button
              variant="danger"
              disabled={busy}
              icon={<X size={18} />}
              onClick={() => onResolve(decision.id, { action: "reject" })}
            >
              {t("Reject", "مسترد کریں")}
            </Button>
          </div>

          {correctOpen ? (
            <div
              style={{
                marginTop: 12,
                padding: 12,
                borderRadius: 14,
                backgroundColor: "var(--k-surface)",
                border: "1.5px solid var(--k-border)",
                display: "grid",
                gap: 10,
              }}
            >
              <label style={{ fontSize: "0.86rem", fontWeight: 700 }}>
                {t("Pick correct item (bot will learn this):", "درست آئٹم منتخب کریں (بوٹ یاد رکھے گا):")}
                <select
                  value={selectedSku}
                  onChange={(e) => setSelectedSku(e.target.value)}
                  style={{
                    width: "100%",
                    minHeight: 48,
                    marginTop: 4,
                    padding: "8px 12px",
                    borderRadius: 12,
                    border: "1.5px solid var(--k-border)",
                    backgroundColor: "var(--k-bg)",
                  }}
                >
                  {products.map((p) => (
                    <option key={p.sku} value={p.sku}>
                      {p.name} ({p.sku}) — Rs {p.price}/{p.unit}
                    </option>
                  ))}
                </select>
              </label>

              <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
                <label style={{ flex: "1 1 130px", fontSize: "0.86rem", fontWeight: 700 }}>
                  {t("Quantity (optional)", "مقدار (اختیاری)")}
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.25"
                    value={qtyText}
                    onChange={(e) => setQtyText(e.target.value)}
                    placeholder={t("Keep same", "پہلے جیسی")}
                    style={{
                      width: "100%",
                      minHeight: 48,
                      marginTop: 4,
                      padding: "8px 12px",
                      borderRadius: 12,
                      border: "1.5px solid var(--k-border)",
                    }}
                  />
                </label>

                <label style={{ flex: "1 1 150px", fontSize: "0.86rem", fontWeight: 700 }}>
                  {t("Remember for", "کس کے لیے یاد رکھیں")}
                  <select
                    value={learnScope}
                    onChange={(e) => setLearnScope(e.target.value as "customer" | "global")}
                    style={{
                      width: "100%",
                      minHeight: 48,
                      marginTop: 4,
                      padding: "8px 12px",
                      borderRadius: 12,
                      border: "1.5px solid var(--k-border)",
                    }}
                  >
                    <option value="customer">{t("This customer", "یہ گاہک")}</option>
                    <option value="global">{t("All customers", "تمام گاہک")}</option>
                  </select>
                </label>
              </div>

              <Button
                variant="sage"
                disabled={busy || !selectedSku}
                icon={<Check size={18} />}
                onClick={() =>
                  onResolve(decision.id, {
                    action: "correct",
                    sku: selectedSku,
                    quantity: qtyText ? Number(qtyText) : undefined,
                    learn_scope: learnScope,
                  })
                }
              >
                {t("Save Correction & Teach Bot", "درستگی محفوظ کریں")}
              </Button>
            </div>
          ) : null}
        </>
      )}
    </Card>
  );
}
