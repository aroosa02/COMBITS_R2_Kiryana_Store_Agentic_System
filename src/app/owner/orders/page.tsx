"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Edit3, Package, Save, Trash2, X } from "lucide-react";
import { formatRs, useKiryana } from "@/lib/kiryana-i18n";
import { kiryanaApi, type OrderOut, type OrderStatus } from "@/lib/kiryana-api";
import { OwnerShell } from "@/components/kiryana/OwnerShell";
import {
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Skeleton,
  StatusBadge,
  Toast,
} from "@/components/kiryana/primitives";

const STATUS_TABS: Array<{ key: OrderStatus; en: string; ur: string }> = [
  { key: "new", en: "New", ur: "نیا" },
  { key: "needs_clarification", en: "Needs clarification", ur: "وضاحت درکار" },
  { key: "packed", en: "Packed", ur: "پیک ہو گیا" },
  { key: "delivered", en: "Delivered", ur: "پہنچ گیا" },
];

export default function OwnerOrdersBoardPage() {
  const { t } = useKiryana();
  const [orders, setOrders] = useState<OrderOut[]>([]);
  const [activeTab, setActiveTab] = useState<OrderStatus>("new");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [editingOrder, setEditingOrder] = useState<OrderOut | null>(null);
  const [editQuantities, setEditQuantities] = useState<Record<string, string>>({});
  const [editDelivery, setEditDelivery] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3200);
  };

  const loadOrders = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const list = await kiryanaApi.getOrders();
      setOrders(list);
      setErrorMsg(null);
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const tId = setTimeout(() => {
      void loadOrders(false);
    }, 0);
    const intervalId = setInterval(() => {
      void loadOrders(true);
    }, 2500);
    return () => {
      clearTimeout(tId);
      clearInterval(intervalId);
    };
  }, [loadOrders]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (o.status !== activeTab) return false;
      if (!q) return true;
      return (
        String(o.id).includes(q) ||
        (o.customer_name || "").toLowerCase().includes(q) ||
        (o.customer_phone || "").toLowerCase().includes(q)
      );
    });
  }, [orders, activeTab, search]);

  const openEditor = (ord: OrderOut) => {
    setEditingOrder(ord);
    const qtyMap: Record<string, string> = {};
    ord.lines.forEach((ln) => {
      if (ln.change !== "removed") {
        qtyMap[ln.sku] = String(ln.quantity);
      }
    });
    setEditQuantities(qtyMap);
    setEditDelivery(ord.delivery_date || "today");
  };

  const saveOwnerEdits = async () => {
    if (!editingOrder) return;
    setBusyId(editingOrder.id);
    try {
      const ops: Array<{
        op: "set_qty" | "remove" | "set_delivery";
        sku?: string;
        qty_milli?: number;
        delivery_phrase?: string;
      }> = [];

      editingOrder.lines.forEach((ln) => {
        if (ln.change === "removed") return;
        const newQ = editQuantities[ln.sku];
        if (newQ === undefined || Number(newQ) <= 0) {
          ops.push({ op: "remove", sku: ln.sku });
        } else if (Number(newQ) !== Number(ln.quantity)) {
          ops.push({ op: "set_qty", sku: ln.sku, qty_milli: Math.round(Number(newQ) * 1000) });
        }
      });

      if (editDelivery && editDelivery !== editingOrder.delivery_date) {
        ops.push({ op: "set_delivery", delivery_phrase: editDelivery });
      }

      if (ops.length === 0) {
        setEditingOrder(null);
        return;
      }

      await kiryanaApi.editOrder(editingOrder.id, ops);
      showToast(t(`Order #${editingOrder.id} updated cleanly!`, `آرڈر #${editingOrder.id} اپ ڈیٹ ہو گیا!`));
      setEditingOrder(null);
      await loadOrders(true);
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  const handleAdvanceStatus = async (id: number, status: OrderStatus) => {
    setBusyId(id);
    try {
      await kiryanaApi.updateOrderStatus(id, status);
      showToast(
        status === "packed"
          ? t(`Order #${id} marked Packed`, `آرڈر #${id} پیک ہو گیا`)
          : t(`Order #${id} marked Delivered`, `آرڈر #${id} پہنچ گیا`)
      );
      await loadOrders(true);
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <OwnerShell
      title={t("Live Orders Board & Editor", "لائیو آرڈرز بورڈ اور ترمیم")}
      subtitle={t(
        "Uncongested status tabs with direct admin order editing and 1-tap packing.",
        "آرڈرز کی حالت بدلیں یا براہِ راست مقدار اور تاریخ میں ترمیم کریں۔"
      )}
      searchValue={search}
      onSearchChange={setSearch}
    >
      <ErrorBanner message={errorMsg} onRetry={() => loadOrders(false)} />

      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 14, marginBottom: 18 }} role="tablist">
        {STATUS_TABS.map((tab) => {
          const count = orders.filter((o) => o.status === tab.key).length;
          const active = activeTab === tab.key;
          return (
            <Button
              key={tab.key}
              role="tab"
              aria-selected={active}
              variant={active ? "primary" : "secondary"}
              onClick={() => setActiveTab(tab.key)}
            >
              {t(tab.en, tab.ur)} ({count})
            </Button>
          );
        })}
      </div>

      {editingOrder ? (
        <Card tone="butter" style={{ marginBottom: 18, display: "grid", gap: 12 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h2 className="k-display" style={{ margin: 0, fontSize: "1.2rem" }}>
              {t(`Edit Order #${editingOrder.id}`, `آرڈر #${editingOrder.id} میں ترمیم`)}
            </h2>
            <Button variant="secondary" icon={<X size={16} />} onClick={() => setEditingOrder(null)}>
              {t("Close", "بند کریں")}
            </Button>
          </div>

          <div style={{ display: "grid", gap: 10 }}>
            {editingOrder.lines
              .filter((ln) => ln.change !== "removed")
              .map((ln) => (
                <div
                  key={ln.id}
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 10,
                    padding: 10,
                    borderRadius: 12,
                    backgroundColor: "rgba(255,255,255,0.8)",
                  }}
                >
                  <div>
                    <strong>{ln.name_en}</strong> ({ln.unit})
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <input
                      type="number"
                      inputMode="decimal"
                      step="0.25"
                      min="0"
                      value={editQuantities[ln.sku] ?? String(ln.quantity)}
                      onChange={(e) =>
                        setEditQuantities((prev) => ({ ...prev, [ln.sku]: e.target.value }))
                      }
                      style={{
                        width: 100,
                        minHeight: 44,
                        padding: "6px 10px",
                        borderRadius: 10,
                        border: "1.5px solid var(--k-border)",
                      }}
                    />
                    <Button
                      variant="danger"
                      icon={<Trash2 size={16} />}
                      onClick={() =>
                        setEditQuantities((prev) => ({ ...prev, [ln.sku]: "0" }))
                      }
                    >
                      {t("Remove", "ہٹائیں")}
                    </Button>
                  </div>
                </div>
              ))}
          </div>

          <label style={{ fontWeight: 700, fontSize: "0.9rem" }}>
            {t("Delivery Date", "ترسیل کی تاریخ")}
            <input
              type="text"
              value={editDelivery}
              onChange={(e) => setEditDelivery(e.target.value)}
              style={{
                width: "100%",
                maxWidth: 280,
                minHeight: 46,
                marginTop: 4,
                display: "block",
                padding: "8px 12px",
                borderRadius: 12,
                border: "1.5px solid var(--k-border)",
                backgroundColor: "var(--k-surface)",
              }}
            />
          </label>

          <Button
            variant="sage"
            loading={busyId === editingOrder.id}
            icon={<Save size={17} />}
            onClick={saveOwnerEdits}
          >
            {t("Save Order Changes (Creates vNext)", "تبدیلیاں محفوظ کریں")}
          </Button>
        </Card>
      ) : null}

      {loading ? (
        <Skeleton height={180} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title={t("No orders in this status", "اس حصے میں کوئی آرڈر نہیں")}
          hint={t("Switch tabs above or wait for new WhatsApp orders.", "اوپر دوسرا ٹیب چیک کریں۔")}
        />
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 14 }}>
          {filtered.map((order) => (
            <Card key={order.id} style={{ display: "grid", gap: 10 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                <div>
                  <strong className="k-display" style={{ fontSize: "1.15rem" }}>
                    #{order.id} • {order.customer_name || order.customer_phone}
                  </strong>
                  <div style={{ fontSize: "0.84rem", color: "var(--k-ink-muted)" }}>
                    {order.customer_phone} • v{order.version} • {order.payment} • {order.delivery_date}
                  </div>
                </div>
                <StatusBadge status={order.status} />
              </div>

              <div style={{ fontSize: "0.9rem", color: "var(--k-ink-muted)" }}>
                {order.lines
                  .filter((l) => l.change !== "removed")
                  .map((l) => `${l.quantity} ${l.unit} ${l.name_en}`)
                  .join(" • ")}
              </div>

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <strong>{t("Total", "کل رقم")}</strong>
                <strong className="k-display k-money" style={{ fontSize: "1.25rem" }}>
                  {formatRs(order.total)}
                </strong>
              </div>

              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {order.status === "new" ? (
                  <Button
                    variant="primary"
                    disabled={busyId === order.id}
                    icon={<Package size={16} />}
                    onClick={() => handleAdvanceStatus(order.id, "packed")}
                  >
                    {t("Mark Packed", "پیک کریں")}
                  </Button>
                ) : null}
                {order.status === "packed" ? (
                  <Button
                    variant="sage"
                    disabled={busyId === order.id}
                    icon={<CheckCircle2 size={16} />}
                    onClick={() => handleAdvanceStatus(order.id, "delivered")}
                  >
                    {t("Mark Delivered", "پہنچ گیا")}
                  </Button>
                ) : null}
                <Button variant="peach" icon={<Edit3 size={16} />} onClick={() => openEditor(order)}>
                  {t("Edit Order", "ترمیم")}
                </Button>
                <Link href={`/owner/orders/${order.id}`}>
                  <Button variant="secondary" icon={<ArrowRight size={16} />}>
                    {t("Invoice & Diff", "بل اور فرق")}
                  </Button>
                </Link>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Toast message={toastMsg} onClose={() => setToastMsg(null)} />
    </OwnerShell>
  );
}

