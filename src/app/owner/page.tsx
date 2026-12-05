"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  ClipboardList,
  CreditCard,
  ShieldAlert,
  ShoppingBag,
  TrendingUp,
} from "lucide-react";
import { formatRs, useKiryana } from "@/lib/kiryana-i18n";
import {
  kiryanaApi,
  type DailySummary,
  type DecisionOut,
  type OrderOut,
  type ProductItem,
} from "@/lib/kiryana-api";
import { OwnerShell } from "@/components/kiryana/OwnerShell";
import { OwnerCharts } from "@/components/kiryana/OwnerCharts";
import { Button, Card, ErrorBanner, Skeleton, StatTile } from "@/components/kiryana/primitives";
import { TapSpring } from "@/components/kiryana/MotionPrimitives";

export default function OwnerOverviewPage() {
  const { t } = useKiryana();
  const [decisions, setDecisions] = useState<DecisionOut[]>([]);
  const [orders, setOrders] = useState<OrderOut[]>([]);
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [summary, setSummary] = useState<DailySummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadOverview = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [decRes, ordRes, prodRes, sumRes] = await Promise.all([
        kiryanaApi.getDecisions("pending"),
        kiryanaApi.getOrders(),
        kiryanaApi.getProducts(false),
        kiryanaApi.getDailySummary(),
      ]);
      setDecisions(decRes);
      setOrders(ordRes);
      setProducts(prodRes);
      setSummary(sumRes);
      setErrorMsg(null);
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const tId = setTimeout(() => {
      void loadOverview(false);
    }, 0);
    const intervalId = setInterval(() => {
      void loadOverview(true);
    }, 3000);
    return () => {
      clearTimeout(tId);
      clearInterval(intervalId);
    };
  }, [loadOverview]);

  const lowStockCount = products.filter((p) => Number(p.stock) <= Number(p.reorder_level)).length;

  return (
    <OwnerShell
      title={t("Shop Overview & Analytics", "دکان کا جائزہ اور تجزیات")}
      subtitle={t(
        "Interactive charts, sliders, and quick access to decisions and live orders.",
        "انٹرایکٹو چارٹس، سلائیڈرز اور آرڈرز تک فوری رسائی۔"
      )}
      pendingCount={decisions.length}
    >
      <ErrorBanner message={errorMsg} onRetry={() => loadOverview(false)} />

      <div style={{ display: "grid", gap: 20, marginTop: 14 }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 14 }}>
          <TapSpring>
            <Card tone={decisions.length > 0 ? "peach" : "sage"} style={{ display: "grid", gap: 10 }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 8, fontWeight: 800 }}>
                  <ShieldAlert size={22} />
                  {t("Needs Your Decision", "آپ کی منظوری درکار")}
                </span>
                <strong className="k-display" style={{ fontSize: "1.5rem" }}>
                  {decisions.length}
                </strong>
              </div>
              <p style={{ margin: 0, fontSize: "0.9rem" }}>
                {decisions.length > 0
                  ? t(
                      "Pending approvals for risky credit, packed edits, or complaints.",
                      "خطرناک ادھار، پیک آرڈر میں تبدیلی یا شکایات کی منظوری دیں۔"
                    )
                  : t("All clear! Nothing pending right now.", "سب ٹھیک ہے! ابھی کوئی فیصلہ باقی نہیں۔")}
              </p>
              <Link href="/owner/decisions">
                <Button variant="primary" fullWidth icon={<ArrowRight size={17} />}>
                  {t("Open Decision Queue", "فیصلے دیکھیں")}
                </Button>
              </Link>
            </Card>
          </TapSpring>

          <TapSpring>
            <Card tone="blue" style={{ display: "grid", gap: 10 }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 8, fontWeight: 800 }}>
                  <ClipboardList size={22} />
                  {t("Live Orders & Edit", "لائیو آرڈرز اور ترمیم")}
                </span>
                <strong className="k-display" style={{ fontSize: "1.5rem" }}>
                  {orders.length}
                </strong>
              </div>
              <p style={{ margin: 0, fontSize: "0.9rem" }}>
                {t(
                  "Manage New, Clarification, Packed, and Delivered orders or edit items.",
                  "نئے، پیک اور مکمل آرڈرز دیکھیں یا ان میں تبدیلی کریں۔"
                )}
              </p>
              <Link href="/owner/orders">
                <Button variant="secondary" fullWidth icon={<ArrowRight size={17} />}>
                  {t("Open Orders Board", "آرڈرز بورڈ کھولیں")}
                </Button>
              </Link>
            </Card>
          </TapSpring>
        </div>

        <section
          aria-label={t("Key metrics", "اہم اعداد و شمار")}
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
            gap: 12,
          }}
        >
          <StatTile
            tone="sage"
            icon={<ShoppingBag size={22} color="var(--k-sage-fg)" />}
            label={t("Orders today", "آج کے آرڈرز")}
            value={summary ? summary.orders_today : 0}
          />
          <StatTile
            tone="butter"
            icon={<TrendingUp size={22} color="var(--k-butter-fg)" />}
            label={t("Sales today", "آج کی فروخت")}
            value={formatRs(summary?.sales_today ?? 0)}
            subtext={
              summary?.cash_total !== undefined
                ? `${t("Cash", "نقد")}: ${formatRs(summary.cash_total)} | ${t("Khata", "ادھار")}: ${formatRs(summary.credit_total)}`
                : undefined
            }
          />
          <StatTile
            tone="peach"
            icon={<AlertTriangle size={22} color="var(--k-peach-fg)" />}
            label={t("Low-stock items", "کم اسٹاک")}
            value={summary ? summary.low_stock_count : lowStockCount}
          />
          <StatTile
            tone="blue"
            icon={<CreditCard size={22} color="var(--k-blue-fg)" />}
            label={t("Credit outstanding", "واجب الادا کھاتہ")}
            value={formatRs(summary?.credit_outstanding ?? 0)}
          />
        </section>

        {loading ? <Skeleton height={300} /> : <OwnerCharts summary={summary} orders={orders} products={products} />}
      </div>
    </OwnerShell>
  );
}
