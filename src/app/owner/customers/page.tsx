"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { MessageCircle, User } from "lucide-react";
import { formatRs, useKiryana } from "@/lib/kiryana-i18n";
import { kiryanaApi, type CustomerDetail, type CustomerSummary } from "@/lib/kiryana-api";
import { OwnerShell } from "@/components/kiryana/OwnerShell";
import {
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Skeleton,
  StatusBadge,
} from "@/components/kiryana/primitives";

export default function OwnerCustomersPage() {
  const { t } = useKiryana();
  const [customers, setCustomers] = useState<CustomerSummary[]>([]);
  const [selected, setSelected] = useState<CustomerDetail | null>(null);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadDetail = useCallback(async (id: number) => {
    setDetailLoading(true);
    try {
      const d = await kiryanaApi.getCustomer(id);
      setSelected(d);
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setDetailLoading(false);
    }
  }, []);

  const loadList = useCallback(async (q = "") => {
    setLoading(true);
    try {
      const list = await kiryanaApi.getCustomers(q);
      setCustomers(list);
      setErrorMsg(null);
      if (list.length > 0 && !selected) {
        void loadDetail(list[0].id);
      }
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadDetail]);

  useEffect(() => {
    const id = setTimeout(() => {
      void loadList(search);
    }, 0);
    return () => clearTimeout(id);
  }, [loadList, search]);

  const ratioPct = selected
    ? Math.min(
        100,
        Math.round(
          (Number(selected.current_balance || 0) / Math.max(1, Number(selected.credit_limit || 1))) *
            100
        )
      )
    : 0;

  return (
    <OwnerShell
      title={t("Customer Memory & Khata", "گاہکوں کا ریکارڈ اور کھاتہ")}
      subtitle={t(
        "Credit limits, usual brands, and order history used to personalize replies.",
        "کریڈٹ حد، پسندیدہ برانڈز اور پچھلے آرڈرز۔"
      )}
      searchValue={search}
      onSearchChange={setSearch}
    >
      <ErrorBanner message={errorMsg} onRetry={() => loadList(search)} />

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(290px, 1fr))",
          gap: 16,
          marginTop: 14,
        }}
      >
        {/* Customer List */}
        <Card style={{ display: "grid", gap: 10, alignContent: "start" }}>
          <h2 className="k-display" style={{ margin: 0, fontSize: "1.18rem" }}>
            {t("Customers", "گاہک")} ({customers.length})
          </h2>

          {loading ? (
            <Skeleton height={160} />
          ) : customers.length === 0 ? (
            <EmptyState
              title={t("No customers yet", "ابھی کوئی گاہک نہیں")}
              hint={t("Import customers on Stock & Data or start a chat.", "اسٹاک/ڈیٹا صفحے سے گاہک امپورٹ کریں۔")}
            />
          ) : (
            customers.map((c) => {
              const active = selected?.id === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => loadDetail(c.id)}
                  className="k-touch"
                  style={{
                    textAlign: "start",
                    padding: 12,
                    borderRadius: 14,
                    border: active ? "2px solid var(--k-ink)" : "1.5px solid var(--k-border)",
                    backgroundColor: active ? "var(--k-butter-bg)" : "var(--k-bg)",
                    cursor: "pointer",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 10,
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 800 }}>{c.name}</div>
                    <div style={{ fontSize: "0.84rem", color: "var(--k-ink-muted)" }}>
                      {c.phone} • {c.type}
                    </div>
                  </div>
                  <div className="k-money" style={{ fontSize: "0.95rem" }}>
                    {formatRs(c.current_balance)}
                  </div>
                </button>
              );
            })
          )}
        </Card>

        {/* Customer Detail */}
        <div style={{ display: "grid", gap: 14, alignContent: "start" }}>
          {detailLoading ? (
            <Skeleton height={220} />
          ) : selected ? (
            <>
              <Card>
                <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 10 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <div
                      style={{
                        width: 46,
                        height: 46,
                        borderRadius: "50%",
                        backgroundColor: "var(--k-sage-bg)",
                        display: "grid",
                        placeItems: "center",
                      }}
                    >
                      <User size={22} color="var(--k-sage-fg)" />
                    </div>
                    <div>
                      <h2 className="k-display" style={{ margin: 0, fontSize: "1.25rem" }}>
                        {selected.name}
                      </h2>
                      <div style={{ color: "var(--k-ink-muted)", fontSize: "0.9rem" }}>
                        {selected.phone} • <strong>{selected.type}</strong>
                      </div>
                    </div>
                  </div>

                  <Link href={`/chat?phone=${encodeURIComponent(selected.phone)}`}>
                    <Button variant="primary" icon={<MessageCircle size={17} />}>
                      {t("Open in Chat", "چیٹ کھولیں")}
                    </Button>
                  </Link>
                </div>

                {/* Credit limit progress */}
                <div style={{ marginTop: 16 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700, fontSize: "0.92rem" }}>
                    <span>{t("Credit Balance / Limit", "موجودہ ادھار / حد")}</span>
                    <span className="k-money">
                      {formatRs(selected.current_balance)} / {formatRs(selected.credit_limit)} ({ratioPct}%)
                    </span>
                  </div>
                  <div
                    style={{
                      height: 12,
                      borderRadius: 999,
                      backgroundColor: "var(--k-surface-muted)",
                      marginTop: 6,
                      overflow: "hidden",
                    }}
                  >
                    <div
                      style={{
                        width: `${ratioPct}%`,
                        height: "100%",
                        backgroundColor: ratioPct >= 90 ? "var(--k-red-fg)" : "var(--k-primary)",
                      }}
                    />
                  </div>
                </div>

                {/* Usual items */}
                <div style={{ marginTop: 16 }}>
                  <strong style={{ fontSize: "0.92rem" }}>
                    {t("Usual Items & Brands (Memory)", "معمول کی اشیاء اور برانڈز")}
                  </strong>
                  {selected.usual_items?.length ? (
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
                      {selected.usual_items.map((u) => (
                        <span
                          key={u.sku}
                          style={{
                            padding: "6px 12px",
                            borderRadius: 999,
                            backgroundColor: "var(--k-sage-bg)",
                            color: "var(--k-sage-fg)",
                            fontWeight: 700,
                            fontSize: "0.85rem",
                          }}
                        >
                          {u.name_en} ({u.usual_qty || ""} {u.unit || ""})
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p style={{ margin: "6px 0 0", color: "var(--k-ink-muted)", fontSize: "0.88rem" }}>
                      {t("No usual items recorded yet.", "ابھی کوئی معمول کی اشیاء محفوظ نہیں۔")}
                    </p>
                  )}
                </div>
              </Card>

              <Card>
                <h3 className="k-display" style={{ margin: "0 0 10px" }}>
                  {t("Past Orders", "پچھلے آرڈرز")}
                </h3>
                {selected.past_orders?.length ? (
                  <div style={{ display: "grid", gap: 8 }}>
                    {selected.past_orders.map((ord) => (
                      <Link
                        key={ord.id}
                        href={`/owner/orders/${ord.id}`}
                        style={{
                          padding: 10,
                          borderRadius: 12,
                          backgroundColor: "var(--k-surface-muted)",
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          gap: 8,
                        }}
                      >
                        <div>
                          <strong>#{ord.id}</strong> • {ord.lines?.length || 0} {t("items", "اشیاء")}
                        </div>
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <StatusBadge status={ord.status} />
                          <strong className="k-money">{formatRs(ord.total)}</strong>
                        </div>
                      </Link>
                    ))}
                  </div>
                ) : (
                  <p style={{ margin: 0, color: "var(--k-ink-muted)" }}>
                    {t("No past orders yet.", "ابھی کوئی پچھلا آرڈر نہیں۔")}
                  </p>
                )}
              </Card>
            </>
          ) : (
            <EmptyState
              title={t("Select a customer", "گاہک منتخب کریں")}
              hint={t("Pick any customer on the left to see credit and usual items.", "تفصیل دیکھنے کے لیے گاہک پر کلک کریں۔")}
            />
          )}
        </div>
      </div>
    </OwnerShell>
  );
}
