"use client";

import React, { useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { formatRs, useKiryana } from "@/lib/kiryana-i18n";
import type { DailySummary, OrderOut, ProductItem } from "@/lib/kiryana-api";
import { Card } from "./primitives";

const PIE_COLORS = ["#F4A21E", "#1D5B31", "#2563EB", "#E11D48", "#8B5CF6"];

export function OwnerCharts({
  summary,
  orders,
  products,
}: {
  summary: DailySummary | null;
  orders: OrderOut[];
  products: ProductItem[];
}) {
  const { t } = useKiryana();
  const [minOrderFilter, setMinOrderFilter] = useState(0);
  const [dailyGoal, setDailyGoal] = useState(10000);
  const [stockBuffer, setStockBuffer] = useState(0);
  const [hoveredSlice, setHoveredSlice] = useState<number | null>(null);

  const validOrders = orders.filter((o) => o.status !== "cancelled" && Number(o.total || 0) >= minOrderFilter);
  const barSeries =
    validOrders.length > 0
      ? validOrders.slice(0, 8).map((o) => ({
          label: `#${o.id}`,
          amount: Number(o.total || 0),
        }))
      : summary?.hourly_sales || [];

  const maxBar = Math.max(1, ...barSeries.map((b) => b.amount));

  const rawTop = summary?.top_items || [];
  const pieData =
    rawTop.length > 0
      ? rawTop.map((it, idx) => ({
          name: it.name,
          value: it.amount,
          pct: it.share_pct,
          color: PIE_COLORS[idx % PIE_COLORS.length],
        }))
      : [
          {
            name: t("New", "نیا"),
            value: orders.filter((o) => o.status === "new").length,
            pct: 0,
            color: "#1D5B31",
          },
          {
            name: t("Clarification", "وضاحت"),
            value: orders.filter((o) => o.status === "needs_clarification").length,
            pct: 0,
            color: "#F4A21E",
          },
          {
            name: t("Packed", "پیک"),
            value: orders.filter((o) => o.status === "packed").length,
            pct: 0,
            color: "#2563EB",
          },
          {
            name: t("Delivered", "پہنچ گیا"),
            value: orders.filter((o) => o.status === "delivered").length,
            pct: 0,
            color: "#16A34A",
          },
        ].filter((d) => d.value > 0);

  const pieTotal = pieData.reduce((acc, s) => acc + s.value, 0);
  const radius = 56;
  const circumference = 2 * Math.PI * radius;

  const salesToday = Number(summary?.sales_today || 0);
  const goalPct = Math.min(100, Math.round((salesToday / Math.max(1, dailyGoal)) * 100));
  const simulatedLowStock = products.filter(
    (p) => Number(p.stock) <= Number(p.reorder_level) + stockBuffer
  );

  return (
    <div style={{ display: "grid", gap: 18 }}>
      <Card tone="butter" style={{ display: "grid", gap: 14 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <SlidersHorizontal size={20} />
          <h2 className="k-display" style={{ margin: 0, fontSize: "1.2rem" }}>
            {t("Interactive Analytics Controls & Forecasts", "انٹرایکٹو چارٹ کنٹرولز")}
          </h2>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 16 }}>
          <label style={{ display: "grid", gap: 6, fontWeight: 700, fontSize: "0.88rem" }}>
            <span>
              {t("Min Order Filter:", "کم از کم آرڈر فلٹر:")} <strong className="k-money">{formatRs(minOrderFilter)}</strong>
            </span>
            <input
              type="range"
              min={0}
              max={5000}
              step={250}
              value={minOrderFilter}
              onChange={(e) => setMinOrderFilter(Number(e.target.value))}
              style={{ accentColor: "#3B2A1A", cursor: "pointer" }}
            />
          </label>

          <label style={{ display: "grid", gap: 6, fontWeight: 700, fontSize: "0.88rem" }}>
            <span>
              {t("Daily Sales Goal:", "آج کی فروخت کا ہدف:")} <strong className="k-money">{formatRs(dailyGoal)}</strong> ({goalPct}%)
            </span>
            <input
              type="range"
              min={1000}
              max={50000}
              step={1000}
              value={dailyGoal}
              onChange={(e) => setDailyGoal(Number(e.target.value))}
              style={{ accentColor: "#1D5B31", cursor: "pointer" }}
            />
          </label>

          <label style={{ display: "grid", gap: 6, fontWeight: 700, fontSize: "0.88rem" }}>
            <span>
              {t("Low-Stock Safety Buffer:", "اسٹاک حفاظتی مارجن:")} <strong>+{stockBuffer}</strong> ({simulatedLowStock.length}{" "}
              {t("alerts", "تنبیہات")})
            </span>
            <input
              type="range"
              min={0}
              max={40}
              step={2}
              value={stockBuffer}
              onChange={(e) => setStockBuffer(Number(e.target.value))}
              style={{ accentColor: "#8F3214", cursor: "pointer" }}
            />
          </label>
        </div>

        <div>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.84rem", fontWeight: 700 }}>
            <span>{t("Progress toward daily goal", "روزانہ ہدف کی پیش رفت")}</span>
            <span className="k-money">
              {formatRs(salesToday)} / {formatRs(dailyGoal)}
            </span>
          </div>
          <div style={{ height: 12, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.75)", marginTop: 4, overflow: "hidden" }}>
            <div
              style={{
                width: `${goalPct}%`,
                height: "100%",
                backgroundColor: "#1D5B31",
                transition: "width 0.25s ease",
              }}
            />
          </div>
        </div>
      </Card>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 16 }}>
        <Card>
          <h3 className="k-display" style={{ margin: "0 0 12px", fontSize: "1.18rem" }}>
            {t("Orders Value Bar Chart", "آرڈرز کی رقم کا بار چارٹ")}
          </h3>
          {barSeries.length === 0 ? (
            <p style={{ color: "var(--k-ink-muted)" }}>
              {t("No matching orders above filter.", "فلٹر کے مطابق کوئی آرڈر نہیں ملا۔")}
            </p>
          ) : (
            <>
              <div
                style={{
                  display: "flex",
                  alignItems: "flex-end",
                  gap: 10,
                  height: 170,
                  padding: "16px 8px 6px",
                  backgroundColor: "var(--k-surface-muted)",
                  borderRadius: 16,
                }}
                aria-hidden="true"
              >
                {barSeries.map((b, i) => (
                  <div key={b.label + i} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
                    <span style={{ fontSize: "0.72rem", fontWeight: 700 }}>{formatRs(b.amount)}</span>
                    <div
                      style={{
                        width: "100%",
                        maxWidth: 38,
                        height: `${Math.max(12, (b.amount / maxBar) * 105)}px`,
                        borderRadius: "10px 10px 4px 4px",
                        backgroundColor: PIE_COLORS[i % PIE_COLORS.length],
                        transition: "height 0.3s ease",
                      }}
                    />
                    <span style={{ fontSize: "0.75rem", fontWeight: 700 }}>{b.label}</span>
                  </div>
                ))}
              </div>
              <div style={{ fontSize: "0.82rem", color: "var(--k-ink-muted)", marginTop: 8 }}>
                {barSeries.map((b) => `${b.label}: ${formatRs(b.amount)}`).join(" • ")}
              </div>
            </>
          )}
        </Card>

        <Card>
          <h3 className="k-display" style={{ margin: "0 0 12px", fontSize: "1.18rem" }}>
            {rawTop.length > 0
              ? t("Top Items Revenue Pie", "مقبول اشیاء کا پائی چارٹ")
              : t("Orders Status Breakdown Pie", "آرڈرز کی صورتحال کا پائی چارٹ")}
          </h3>
          {pieTotal === 0 ? (
            <p style={{ color: "var(--k-ink-muted)" }}>
              {t("No order data yet for pie chart.", "پائی چارٹ کے لیے ابھی ڈیٹا موجود نہیں۔")}
            </p>
          ) : (
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 18 }}>
              <svg width={150} height={150} viewBox="0 0 150 150" role="img" aria-label="Revenue breakdown pie chart">
                <g transform="rotate(-90 75 75)">
                  {pieData.reduce<{ offset: number; nodes: React.ReactNode[] }>(
                    (acc, slice, idx) => {
                      const frac = slice.value / pieTotal;
                      const dash = frac * circumference;
                      const node = (
                        <circle
                          key={slice.name}
                          cx={75}
                          cy={75}
                          r={radius}
                          fill="transparent"
                          stroke={slice.color}
                          strokeWidth={hoveredSlice === idx ? 26 : 22}
                          strokeDasharray={`${dash} ${circumference - dash}`}
                          strokeDashoffset={-acc.offset}
                          onMouseEnter={() => setHoveredSlice(idx)}
                          onMouseLeave={() => setHoveredSlice(null)}
                          style={{ cursor: "pointer", transition: "stroke-width 0.15s ease" }}
                        />
                      );
                      acc.nodes.push(node);
                      acc.offset += dash;
                      return acc;
                    },
                    { offset: 0, nodes: [] }
                  ).nodes}
                </g>
                <text x="75" y="72" textAnchor="middle" fontSize="13" fontWeight="700" fill="#3B2A1A">
                  {hoveredSlice !== null && pieData[hoveredSlice]
                    ? `${Math.round((pieData[hoveredSlice].value / pieTotal) * 100)}%`
                    : `${pieData.length}`}
                </text>
                <text x="75" y="90" textAnchor="middle" fontSize="11" fill="#6E5A47">
                  {hoveredSlice !== null && pieData[hoveredSlice]
                    ? pieData[hoveredSlice].name.slice(0, 11)
                    : rawTop.length > 0
                      ? t("Items", "اشیاء")
                      : t("Statuses", "حالتیں")}
                </text>
              </svg>

              <ul style={{ listStyle: "none", padding: 0, margin: 0, flex: "1 1 160px", display: "grid", gap: 6 }}>
                {pieData.map((s, idx) => (
                  <li
                    key={s.name}
                    onMouseEnter={() => setHoveredSlice(idx)}
                    onMouseLeave={() => setHoveredSlice(null)}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 8,
                      padding: "4px 8px",
                      borderRadius: 8,
                      backgroundColor: hoveredSlice === idx ? "var(--k-surface-muted)" : "transparent",
                      fontSize: "0.86rem",
                    }}
                  >
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontWeight: 700 }}>
                      <span style={{ width: 10, height: 10, borderRadius: "50%", backgroundColor: s.color }} />
                      {s.name}
                    </span>
                    <span className="k-money">
                      {rawTop.length > 0 ? formatRs(s.value) : `${s.value} (${Math.round((s.value / pieTotal) * 100)}%)`}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

