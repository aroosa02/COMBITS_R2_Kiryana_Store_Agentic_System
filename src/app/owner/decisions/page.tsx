"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { useKiryana } from "@/lib/kiryana-i18n";
import { kiryanaApi, type DecisionOut, type ProductItem } from "@/lib/kiryana-api";
import { OwnerShell } from "@/components/kiryana/OwnerShell";
import { DecisionCard } from "@/components/kiryana/DecisionCard";
import { Card, ErrorBanner, Skeleton, Toast } from "@/components/kiryana/primitives";

export default function OwnerDecisionsPage() {
  const { t } = useKiryana();
  const [decisions, setDecisions] = useState<DecisionOut[]>([]);
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3200);
  };

  const loadDecisions = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [decRes, prodRes] = await Promise.all([
        kiryanaApi.getDecisions("pending"),
        kiryanaApi.getProducts(false),
      ]);
      setDecisions(decRes);
      setProducts(prodRes);
      setErrorMsg(null);
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const tId = setTimeout(() => {
      void loadDecisions(false);
    }, 0);
    const intervalId = setInterval(() => {
      void loadDecisions(true);
    }, 2500);
    return () => {
      clearTimeout(tId);
      clearInterval(intervalId);
    };
  }, [loadDecisions]);

  const handleResolve = async (
    id: number,
    payload: {
      action: "approve" | "reject" | "correct" | "reply";
      sku?: string;
      quantity?: number;
      learn_scope?: "customer" | "global";
      text?: string;
    }
  ) => {
    setBusyId(id);
    try {
      const res = await kiryanaApi.resolveDecision(id, payload);
      if (payload.action === "correct" || res.learned) {
        showToast(t("Saved, I will remember this", "محفوظ ہو گیا، اب مجھے یاد رہے گا"));
      } else if (payload.action === "approve") {
        showToast(t("Approved & updated!", "منظور ہو گیا!"));
      } else {
        showToast(t("Decision saved", "فیصلہ محفوظ ہو گیا"));
      }
      await loadDecisions(true);
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <OwnerShell
      title={t("Needs Your Decision", "آپ کی منظوری درکار ہے")}
      subtitle={t(
        "Approve high-value credit, packed order edits, or teach the bot from corrections.",
        "بڑا ادھار، پیک آرڈر میں تبدیلی منظور کریں یا بوٹ کو درستگی سکھائیں۔"
      )}
      pendingCount={decisions.length}
    >
      <ErrorBanner message={errorMsg} onRetry={() => loadDecisions(false)} />

      <div style={{ display: "grid", gap: 14, marginTop: 14 }}>
        {loading ? (
          <Skeleton height={160} />
        ) : decisions.length === 0 ? (
          <Card tone="sage" style={{ padding: 24, display: "flex", alignItems: "center", gap: 14 }}>
            <CheckCircle2 size={28} color="var(--k-sage-fg)" />
            <div>
              <strong style={{ fontSize: "1.1rem" }}>
                {t("Nothing needs you right now", "ابھی کوئی فیصلہ باقی نہیں")}
              </strong>
              <p style={{ margin: "4px 0 0", color: "var(--k-sage-fg)" }}>
                {t(
                  "New-number credit requests, packed order edits, and customer complaints appear here.",
                  "نئے نمبر کا ادھار، پیک آرڈر کی تبدیلی اور شکایات یہاں آئیں گی۔"
                )}
              </p>
            </div>
          </Card>
        ) : (
          decisions.map((d) => (
            <DecisionCard
              key={d.id}
              decision={d}
              products={products}
              busy={busyId === d.id}
              onResolve={handleResolve}
            />
          ))
        )}
      </div>

      <Toast message={toastMsg} onClose={() => setToastMsg(null)} />
    </OwnerShell>
  );
}

