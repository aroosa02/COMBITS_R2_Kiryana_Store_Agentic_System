"use client";

import React, { useEffect, useState } from "react";
import { Boxes, Copy, ExternalLink, FileDown, FileSpreadsheet, MessageSquareText } from "lucide-react";
import { formatRs, useKiryana } from "@/lib/kiryana-i18n";
import { whatsappLink } from "@/lib/phone";
import { kiryanaApi, type OrderOut } from "@/lib/kiryana-api";
import { OwnerShell } from "@/components/kiryana/OwnerShell";
import { Button, Card, ErrorBanner, Toast } from "@/components/kiryana/primitives";

export default function OwnerExportsPage() {
  const { t } = useKiryana();
  const [orders, setOrders] = useState<OrderOut[]>([]);
  const [selectedOrderId, setSelectedOrderId] = useState<string>("");
  const [date, setDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [lastExport, setLastExport] = useState<Record<string, string>>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  useEffect(() => {
    kiryanaApi
      .getOrders()
      .then((list) => {
        setOrders(list);
        if (list.length > 0) setSelectedOrderId(String(list[0].id));
      })
      .catch((err) => setErrorMsg((err as Error).message));
  }, []);

  const markTime = (key: string) => {
    setLastExport((prev) => ({
      ...prev,
      [key]: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
    }));
  };

  const selectedOrder = orders.find((o) => String(o.id) === selectedOrderId);
  const waText = selectedOrder
    ? selectedOrder.whatsapp_confirmation ||
      [
        `Order #${selectedOrder.id} (v${selectedOrder.version || 1})`,
        ...selectedOrder.lines.map(
          (l) => `- ${l.name_en}: ${l.quantity} ${l.unit} = ${formatRs(l.line_total)}`
        ),
        `Total: ${formatRs(selectedOrder.total)}`,
      ].join("\n")
    : t("Select an order above to preview WhatsApp confirmation.", "پیغام دیکھنے کے لیے آرڈر منتخب کریں۔");

  return (
    <OwnerShell
      title={t("Exports & Official Outputs", "ایکسپورٹس اور بل")}
      subtitle={t(
        "Download bilingual English/Urdu PDF invoices, WhatsApp slips, stock sheet, and daily sales/credit ledger.",
        "انگریزی/اردو پی ڈی ایف بل، واٹس ایپ رسید، اسٹاک شیٹ اور روزانہ کھاتہ ڈاؤن لوڈ کریں۔"
      )}
    >
      <ErrorBanner message={errorMsg} />

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
          gap: 16,
          marginTop: 14,
        }}
      >
        {/* 1. PDF Invoice */}
        <Card tone="butter" style={{ display: "grid", gap: 12, alignContent: "start" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <FileDown size={24} color="var(--k-butter-fg)" />
            <h2 className="k-display" style={{ margin: 0, fontSize: "1.2rem" }}>
              {t("1. PDF Invoice (English / Urdu)", "1۔ پی ڈی ایف بل (انگریزی / اردو)")}
            </h2>
          </div>

          <label style={{ fontSize: "0.86rem", fontWeight: 700 }}>
            {t("Select Order", "آرڈر منتخب کریں")}
            <select
              value={selectedOrderId}
              onChange={(e) => setSelectedOrderId(e.target.value)}
              style={{
                width: "100%",
                minHeight: 48,
                marginTop: 4,
                padding: "8px 12px",
                borderRadius: 12,
                border: "1.5px solid var(--k-border)",
                backgroundColor: "var(--k-surface)",
              }}
            >
              {orders.length === 0 ? (
                <option value="">{t("No orders available", "کوئی آرڈر موجود نہیں")}</option>
              ) : (
                orders.map((o) => (
                  <option key={o.id} value={String(o.id)}>
                    #{o.id} — {o.customer_name || o.customer_phone} ({formatRs(o.total)})
                  </option>
                ))
              )}
            </select>
          </label>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            <a
              href={selectedOrderId ? kiryanaApi.getOrderInvoiceUrl(Number(selectedOrderId), undefined, "bilingual") : "#"}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => markTime("pdf")}
            >
              <Button variant="primary" disabled={!selectedOrderId} icon={<FileDown size={17} />}>
                {t("Download Bilingual PDF", "دو لسانی پی ڈی ایف")}
              </Button>
            </a>
          </div>
          {lastExport.pdf ? (
            <div style={{ fontSize: "0.8rem" }}>
              {t("Last generated:", "آخری وقت:")} {lastExport.pdf}
            </div>
          ) : null}
        </Card>

        {/* 2. WhatsApp Confirmation */}
        <Card tone="sage" style={{ display: "grid", gap: 12, alignContent: "start" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <MessageSquareText size={24} color="var(--k-sage-fg)" />
            <h2 className="k-display" style={{ margin: 0, fontSize: "1.2rem" }}>
              {t("2. WhatsApp Confirmation", "2۔ واٹس ایپ تصدیق")}
            </h2>
          </div>

          <pre
            style={{
              backgroundColor: "rgba(255,255,255,0.8)",
              padding: 10,
              borderRadius: 12,
              whiteSpace: "pre-wrap",
              fontSize: "0.84rem",
              margin: 0,
            }}
          >
            {waText}
          </pre>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            <Button
              variant="primary"
              disabled={!selectedOrder}
              icon={<Copy size={17} />}
              onClick={() => {
                navigator.clipboard?.writeText(waText);
                markTime("wa");
                setToastMsg(t("WhatsApp confirmation copied!", "واٹس ایپ پیغام کاپی ہو گیا!"));
                setTimeout(() => setToastMsg(null), 3000);
              }}
            >
              {t("Copy Confirmation Text", "پیغام کاپی کریں")}
            </Button>
            {selectedOrder?.customer_phone && whatsappLink(selectedOrder.customer_phone, waText) ? (
              <a
                href={whatsappLink(selectedOrder.customer_phone, waText) || "#"}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => markTime("wa")}
              >
                <Button
                  variant="sage"
                  icon={<ExternalLink size={17} />}
                  style={{ backgroundColor: "#25D366", borderColor: "#25D366", color: "#0B2E19" }}
                >
                  {t("Open in Real WhatsApp", "اصلی واٹس ایپ کھولیں")}
                </Button>
              </a>
            ) : null}
          </div>
          {lastExport.wa ? (
            <div style={{ fontSize: "0.8rem" }}>
              {t("Last copied:", "آخری کاپی:")} {lastExport.wa}
            </div>
          ) : null}
        </Card>

        {/* 3. Live Stock Sheet CSV */}
        <Card tone="blue" style={{ display: "grid", gap: 12, alignContent: "start" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <Boxes size={24} color="var(--k-blue-fg)" />
            <h2 className="k-display" style={{ margin: 0, fontSize: "1.2rem" }}>
              {t("3. Updated Stock Sheet", "3۔ تازہ اسٹاک شیٹ")}
            </h2>
          </div>
          <p style={{ margin: 0, fontSize: "0.9rem" }}>
            {t(
              "Exports live SKU stock levels, daily prices, and bulk rules as Excel-ready CSV.",
              "اسٹاک، قیمتیں اور بلک ریٹ Excel CSV میں ڈاؤن لوڈ کریں۔"
            )}
          </p>
          <a
            href={kiryanaApi.exportDownloadUrl("stock")}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => markTime("stock")}
          >
            <Button variant="primary" icon={<FileDown size={17} />}>
              {t("Download stock.csv", "اسٹاک CSV ڈاؤن لوڈ")}
            </Button>
          </a>
          {lastExport.stock ? (
            <div style={{ fontSize: "0.8rem" }}>
              {t("Last downloaded:", "آخری وقت:")} {lastExport.stock}
            </div>
          ) : null}
        </Card>

        {/* 4. Daily Sales & Credit Ledger CSV */}
        <Card tone="peach" style={{ display: "grid", gap: 12, alignContent: "start" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <FileSpreadsheet size={24} color="var(--k-peach-fg)" />
            <h2 className="k-display" style={{ margin: 0, fontSize: "1.2rem" }}>
              {t("4. Daily Sales & Credit Ledger", "4۔ روزانہ فروخت اور ادھار کھاتہ")}
            </h2>
          </div>

          <label style={{ fontSize: "0.86rem", fontWeight: 700 }}>
            {t("Date", "تاریخ")}
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              style={{
                width: "100%",
                minHeight: 48,
                marginTop: 4,
                padding: "8px 12px",
                borderRadius: 12,
                border: "1.5px solid var(--k-border)",
                backgroundColor: "var(--k-surface)",
              }}
            />
          </label>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            <a
              href={kiryanaApi.exportDownloadUrl("sales", date)}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => markTime("ledger")}
            >
              <Button variant="primary" icon={<FileDown size={17} />}>
                {t("Daily Sales CSV", "فروخت CSV")}
              </Button>
            </a>
            <a
              href={kiryanaApi.exportDownloadUrl("ledger", date)}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => markTime("ledger")}
            >
              <Button variant="secondary" icon={<FileDown size={17} />}>
                {t("Credit Ledger CSV", "کھاتہ CSV")}
              </Button>
            </a>
          </div>
          {lastExport.ledger ? (
            <div style={{ fontSize: "0.8rem" }}>
              {t("Last downloaded:", "آخری وقت:")} {lastExport.ledger}
            </div>
          ) : null}
        </Card>
      </div>

      <Toast message={toastMsg} onClose={() => setToastMsg(null)} />
    </OwnerShell>
  );
}
