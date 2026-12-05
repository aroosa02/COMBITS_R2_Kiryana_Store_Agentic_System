"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Copy, ExternalLink, FileDown, Lock, Package } from "lucide-react";
import { formatRs, useKiryana } from "@/lib/kiryana-i18n";
import { whatsappLink } from "@/lib/phone";
import { kiryanaApi, type OrderOut } from "@/lib/kiryana-api";
import { OwnerShell } from "@/components/kiryana/OwnerShell";
import {
  Button,
  Card,
  ErrorBanner,
  Skeleton,
  StatusBadge,
  Toast,
} from "@/components/kiryana/primitives";
import { DiffLine, OrderTimeline } from "@/components/kiryana/OrderWidgets";

interface OrderDetailWithVersions extends OrderOut {
  versions?: Array<{
    version: number;
    total: number | string;
    lines: OrderOut["lines"];
    created_at?: string;
    diff?: OrderOut["diff"];
  }>;
}

export default function OwnerOrderDetailPage() {
  const params = useParams<{ id: string }>();
  const orderId = params?.id;
  const { t } = useKiryana();

  const [order, setOrder] = useState<OrderDetailWithVersions | null>(null);
  const [selectedVersion, setSelectedVersion] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const loadOrder = useCallback(async () => {
    if (!orderId) return;
    setLoading(true);
    try {
      const data = (await kiryanaApi.getOrder(orderId)) as OrderDetailWithVersions;
      setOrder(data);
      setSelectedVersion(data.version || 1);
      setErrorMsg(null);
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    const id = setTimeout(() => {
      void loadOrder();
    }, 0);
    return () => clearTimeout(id);
  }, [loadOrder]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3200);
  };

  const handleStatus = async (status: "packed" | "delivered") => {
    if (!order) return;
    setBusy(true);
    try {
      const updated = await kiryanaApi.updateOrderStatus(order.id, status);
      setOrder((prev) => ({ ...(prev || {}), ...updated }));
      showToast(
        status === "packed"
          ? t("Marked as Packed (customer edits now alert owner)", "پیک ہو گیا")
          : t("Marked as Delivered", "پہنچ گیا")
      );
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const activeVersionObj = order?.versions?.find((v) => v.version === selectedVersion);
  const displayLines = activeVersionObj?.lines || order?.lines || [];
  const displayTotal = activeVersionObj?.total ?? order?.total;

  const waSlip = order
    ? order.whatsapp_confirmation ||
      [
        `Order #${order.id} (v${selectedVersion || order.version || 1})`,
        ...displayLines
          .filter((l) => l.change !== "removed")
          .map((l) => `- ${l.name_en}: ${l.quantity} ${l.unit} = ${formatRs(l.line_total)}`),
        `Total: ${formatRs(displayTotal)}`,
        order.payment ? `Payment: ${order.payment}` : "",
        order.delivery_date ? `Delivery: ${order.delivery_date}` : "",
      ]
        .filter(Boolean)
        .join("\n")
    : "";

  return (
    <OwnerShell
      title={t(`Order #${orderId}`, `آرڈر #${orderId}`)}
      subtitle={
        order?.customer_name
          ? `${order.customer_name} (${order.customer_phone || ""})`
          : t("Order details, invoice versions, and highlighted changes", "آرڈر کی تفصیل اور تبدیلیاں")
      }
    >
      <div style={{ marginBottom: 14 }}>
        <Link href="/owner">
          <Button variant="secondary" icon={<ArrowLeft size={17} />}>
            {t("Back to Dashboard", "ڈیش بورڈ پر واپس جائیں")}
          </Button>
        </Link>
      </div>

      <ErrorBanner message={errorMsg} onRetry={loadOrder} />

      {loading ? (
        <Skeleton height={240} />
      ) : order ? (
        <div style={{ display: "grid", gap: 16 }}>
          {order.status === "packed" ? (
            <Card tone="peach" style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <Lock size={22} color="var(--k-peach-fg)" aria-hidden="true" />
              <div>
                <strong>{t("Packed. Changes need your OK.", "پیک ہو چکا ہے۔ تبدیلی کے لیے آپ کی منظوری ضروری ہے۔")}</strong>
                <div style={{ fontSize: "0.9rem" }}>
                  {t(
                    "Customer edit messages will not change this bill silently; they go to Needs Your Decision.",
                    "گاہک کی تبدیلی کی درخواست براہِ راست آپ کی منظوری کی قطار میں جائے گی۔"
                  )}
                </div>
              </div>
            </Card>
          ) : null}

          <Card>
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 12,
                marginBottom: 12,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <StatusBadge status={order.status} />
                {order.versions && order.versions.length > 0 ? (
                  <div style={{ display: "inline-flex", gap: 6 }}>
                    {order.versions.map((v) => (
                      <Button
                        key={v.version}
                        variant={selectedVersion === v.version ? "primary" : "secondary"}
                        onClick={() => setSelectedVersion(v.version)}
                      >
                        v{v.version}
                      </Button>
                    ))}
                  </div>
                ) : (
                  <span style={{ fontWeight: 700 }}>v{order.version || 1}</span>
                )}
              </div>

              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {order.status === "new" ? (
                  <Button
                    variant="primary"
                    disabled={busy}
                    icon={<Package size={17} />}
                    onClick={() => handleStatus("packed")}
                  >
                    {t("Mark Packed", "پیک کریں")}
                  </Button>
                ) : null}
                {order.status === "packed" ? (
                  <Button
                    variant="sage"
                    disabled={busy}
                    icon={<CheckCircle2 size={17} />}
                    onClick={() => handleStatus("delivered")}
                  >
                    {t("Mark Delivered", "پہنچ گیا")}
                  </Button>
                ) : null}
              </div>
            </div>

            <OrderTimeline status={order.status} />

            <div style={{ marginTop: 18 }}>
              <h2 className="k-display" style={{ fontSize: "1.15rem", margin: "0 0 10px" }}>
                {t("Invoice Lines & Diff", "بل کی اشیاء اور فرق")}
              </h2>
              {displayLines.map((line) => (
                <DiffLine key={line.id} line={line} />
              ))}
            </div>

            <div
              style={{
                marginTop: 14,
                paddingTop: 12,
                borderTop: "2px solid var(--k-border)",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <strong style={{ fontSize: "1.1rem" }}>{t("Invoice Total", "کل بل")}</strong>
              <strong className="k-display k-money" style={{ fontSize: "1.4rem" }}>
                {formatRs(displayTotal)}
              </strong>
            </div>
          </Card>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
              gap: 16,
            }}
          >
            <Card>
              <h3 className="k-display" style={{ margin: "0 0 10px" }}>
                {t("Download PDF Invoice", "پی ڈی ایف بل ڈاؤن لوڈ")}
              </h3>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                <a
                  href={kiryanaApi.getOrderInvoiceUrl(order.id, selectedVersion || order.version, "en")}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Button variant="primary" icon={<FileDown size={17} />}>
                    {t("English / Bilingual PDF", "انگریزی / دو لسانی پی ڈی ایف")}
                  </Button>
                </a>
                <a
                  href={kiryanaApi.getOrderInvoiceUrl(order.id, selectedVersion || order.version, "ur")}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Button variant="secondary" icon={<FileDown size={17} />}>
                    {t("Urdu PDF", "اردو پی ڈی ایف")}
                  </Button>
                </a>
              </div>
            </Card>

            <Card>
              <h3 className="k-display" style={{ margin: "0 0 10px" }}>
                {t("WhatsApp Confirmation Preview", "واٹس ایپ تصدیقی پیغام")}
              </h3>
              <pre
                style={{
                  backgroundColor: "var(--k-surface-muted)",
                  padding: 12,
                  borderRadius: 12,
                  whiteSpace: "pre-wrap",
                  fontSize: "0.88rem",
                  margin: "0 0 10px",
                }}
              >
                {waSlip}
              </pre>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                <Button
                  variant="sage"
                  icon={<Copy size={17} />}
                  onClick={() => {
                    navigator.clipboard?.writeText(waSlip);
                    showToast(t("WhatsApp slip copied!", "واٹس ایپ پیغام کاپی ہو گیا!"));
                  }}
                >
                  {t("Copy Confirmation", "پیغام کاپی کریں")}
                </Button>
                {order.customer_phone && whatsappLink(order.customer_phone, waSlip) ? (
                  <a
                    href={whatsappLink(order.customer_phone, waSlip) || "#"}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <Button
                      variant="primary"
                      icon={<ExternalLink size={17} />}
                      style={{ backgroundColor: "#25D366", borderColor: "#25D366", color: "#0B2E19" }}
                    >
                      {t("Send on Real WhatsApp", "اصلی واٹس ایپ پر بھیجیں")}
                    </Button>
                  </a>
                ) : null}
              </div>
            </Card>
          </div>
        </div>
      ) : null}

      <Toast message={toastMsg} onClose={() => setToastMsg(null)} />
    </OwnerShell>
  );
}
