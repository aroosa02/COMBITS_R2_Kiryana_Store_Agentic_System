"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ExternalLink,
  MessageCircle,
  Minus,
  Phone,
  Plus,
  Send,
  ShoppingBag,
  Sparkles,
} from "lucide-react";
import { formatRs, useKiryana } from "@/lib/kiryana-i18n";
import { normalizePakistaniPhone, whatsappLink } from "@/lib/phone";
import { kiryanaApi, type ProductItem } from "@/lib/kiryana-api";
import {
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  LanguageToggle,
  Skeleton,
  StatusBadge,
  Toast,
} from "@/components/kiryana/primitives";
import { PageGlide, TapSpring } from "@/components/kiryana/MotionPrimitives";

function getVisual(p: ProductItem) {
  const n = `${p.sku} ${p.name}`.toLowerCase();
  if (n.includes("rice")) return { img: "/images/kiryana/rice-pack.svg", bg: "#FDE68A" };
  if (n.includes("milk") || n.includes("tarang")) return { img: "/images/kiryana/milk-pack.svg", bg: "#A7F3D0" };
  if (n.includes("egg")) return { img: "/images/kiryana/eggs-carton.svg", bg: "#FECACA" };
  return { img: "/images/kiryana/sugar-jar.svg", bg: "#BFDBFE" };
}

function CustomerOrderInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { t } = useKiryana();

  const [products, setProducts] = useState<ProductItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [category, setCategory] = useState("all");
  const [cart, setCart] = useState<Record<string, number>>({});

  const [phone, setPhone] = useState("");
  const [payment, setPayment] = useState<"cash" | "credit">("cash");
  const [submitting, setSubmitting] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    const qpPhone = searchParams.get("phone") || localStorage.getItem("kiryana_customer_phone") || "03005550192";
    const addSku = searchParams.get("add");
    const catParam = searchParams.get("cat");
    const qParam = searchParams.get("q");

    kiryanaApi
      .getProducts(false)
      .then((list) => {
        setPhone(qpPhone);
        if (catParam) setCategory(catParam);
        if (qParam) setSearchQuery(qParam);
        setProducts(list);
        if (addSku && list.some((p) => p.sku === addSku)) {
          setCart((prev) => ({ ...prev, [addSku]: (prev[addSku] || 0) + 1 }));
        }
      })
      .catch((err) => {
        setPhone(qpPhone);
        if (catParam) setCategory(catParam);
        if (qParam) setSearchQuery(qParam);
        setErrorMsg((err as Error).message);
      })
      .finally(() => setLoading(false));
  }, [searchParams]);

  const categories = useMemo(
    () => ["all", ...Array.from(new Set(products.map((p) => p.category || "general")))],
    [products]
  );

  const visibleProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      const catOk = category === "all" || (p.category || "general") === category;
      if (!catOk) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.name_ur || "").includes(q) ||
        (p.aliases || []).some((a) => a.toLowerCase().includes(q))
      );
    });
  }, [products, category, searchQuery]);

  const cartLines = useMemo(() => {
    return Object.entries(cart)
      .filter(([, qty]) => qty > 0)
      .map(([sku, qty]) => {
        const prod = products.find((p) => p.sku === sku);
        if (!prod) return null;
        const unitPrice =
          prod.bulk_min && prod.bulk_price && qty >= Number(prod.bulk_min)
            ? Number(prod.bulk_price)
            : Number(prod.price);
        return { prod, qty, unitPrice, lineTotal: unitPrice * qty };
      })
      .filter(Boolean) as Array<{ prod: ProductItem; qty: number; unitPrice: number; lineTotal: number }>;
  }, [cart, products]);

  const estimatedTotal = cartLines.reduce((acc, l) => acc + l.lineTotal, 0);

  const updateQty = (sku: string, delta: number) => {
    setCart((prev) => {
      const next = Math.max(0, (prev[sku] || 0) + delta);
      return { ...prev, [sku]: next };
    });
  };

  const submitStorefrontOrder = async (openRealWaAfter = false) => {
    const check = normalizePakistaniPhone(phone);
    if (!check.valid) {
      setErrorMsg(t(check.errorEn || "Invalid 11-digit number", check.errorUr || "غلط نمبر"));
      return;
    }
    if (cartLines.length === 0) {
      setErrorMsg(t("Add at least one item to your cart.", "کم از کم ایک آئٹم شامل کریں۔"));
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const waCheck = await kiryanaApi.validatePhone(check.normalized);
      if (!waCheck.valid_11_digit || !waCheck.has_whatsapp) {
        setErrorMsg(waCheck.message_en || "Invalid WhatsApp number.");
        return;
      }
      localStorage.setItem("kiryana_customer_phone", waCheck.normalized_phone);

      const orderSentence =
        cartLines.map((l) => `${l.qty} ${l.prod.unit} ${l.prod.name}`).join(", ") +
        (payment === "credit" ? " on credit" : " cash");

      const firstRes = await kiryanaApi.sendChatMessage({
        phone: waCheck.normalized_phone,
        text: orderSentence,
      });

      // Storefront user already visually reviewed prices & quantities in basket:
      // if bot asks final "Confirm order?" with no open risks/substitutes, auto-confirm so it lands on Owner Board immediately!
      if (firstRes.replies?.[0]?.kind === "summary") {
        await kiryanaApi.sendChatMessage({
          phone: waCheck.normalized_phone,
          text: "Yes, confirm",
        });
      }

      if (openRealWaAfter) {
        const listMsg = [
          "*My Kiryana Order*",
          ...cartLines.map(
            (l, i) => `${i + 1}. ${l.qty} ${l.prod.unit} ${l.prod.name} - ${formatRs(l.lineTotal)}`
          ),
          `*Total: ${formatRs(estimatedTotal)}* (${payment})`,
        ].join("\n");
        const link = whatsappLink(waCheck.normalized_phone, listMsg);
        if (link) {
          window.open(link, "_blank", "noopener");
        }
      }

      setToastMsg(t("Order placed & synced to Owner Dashboard!", "آرڈر محفوظ ہو گیا اور مالک بورڈ پر بھیج دیا گیا!"));
      router.push(`/chat?phone=${encodeURIComponent(waCheck.normalized_phone)}`);
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PageGlide>
      <div style={{ minHeight: "100vh", backgroundColor: "var(--k-bg)" }}>
        <header
          style={{
            backgroundColor: "var(--k-surface)",
            borderBottom: "1.5px solid var(--k-border)",
            padding: "12px 20px",
            position: "sticky",
            top: 0,
            zIndex: 35,
          }}
        >
          <div
            style={{
              maxWidth: 1220,
              margin: "0 auto",
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 10,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <Link href="/">
                <Button variant="secondary" icon={<ArrowLeft size={17} />}>
                  {t("Home", "ہوم")}
                </Button>
              </Link>
              <h1 className="k-display" style={{ margin: 0, fontSize: "1.25rem" }}>
                {t("Grocery Shop", "کریانہ دکان")}
              </h1>
            </div>

            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
              <LanguageToggle />
              <Link href={`/chat?phone=${encodeURIComponent(phone)}`}>
                <Button variant="sage" icon={<MessageCircle size={17} />}>
                  {t("Open WhatsApp Chat", "واٹس ایپ چیٹ")}
                </Button>
              </Link>
            </div>
          </div>
        </header>

        <main
          style={{
            maxWidth: 1220,
            margin: "0 auto",
            padding: "20px 18px 60px",
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(310px, 1fr))",
            gap: 20,
            alignItems: "start",
          }}
        >
          <div style={{ gridColumn: "span 1", display: "grid", gap: 16 }}>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {categories.map((c) => (
                <Button
                  key={c}
                  variant={category === c ? "primary" : "secondary"}
                  onClick={() => setCategory(c)}
                >
                  {c.toUpperCase()}
                </Button>
              ))}
            </div>

            <ErrorBanner message={errorMsg} />

            {loading ? (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 14 }}>
                <Skeleton height={220} />
                <Skeleton height={220} />
              </div>
            ) : visibleProducts.length === 0 ? (
              <EmptyState
                title={t("No items found", "کوئی آئٹم نہیں ملا")}
                hint={t("Check that the FastAPI backend is running on port 8000.", "یقینی بنائیں کہ بیک اینڈ چل رہا ہے۔")}
              />
            ) : (
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))",
                  gap: 14,
                }}
              >
                {visibleProducts.map((p) => {
                  const vis = getVisual(p);
                  const qty = cart[p.sku] || 0;
                  const out = Number(p.stock) <= 0;
                  return (
                    <TapSpring key={p.sku}>
                      <Card style={{ padding: 14, display: "grid", gap: 10 }}>
                        <div
                          style={{
                            backgroundColor: vis.bg,
                            borderRadius: 16,
                            padding: 12,
                            display: "grid",
                            placeItems: "center",
                            position: "relative",
                          }}
                        >
                          <div style={{ position: "absolute", top: 8, right: 8 }}>
                            <StatusBadge status={out ? "out_of_stock" : Number(p.stock) <= Number(p.reorder_level) ? "low_stock" : "new"} />
                          </div>
                          <img src={vis.img} alt={p.name} width={116} height={116} />
                        </div>

                        <div>
                          <div style={{ fontWeight: 800, fontSize: "1.02rem" }}>{p.name}</div>
                          {p.name_ur ? (
                            <div className="k-urdu" dir="rtl" lang="ur" style={{ fontSize: "0.95rem", color: "var(--k-ink-muted)" }}>
                              {p.name_ur}
                            </div>
                          ) : null}
                          <div style={{ fontSize: "0.82rem", color: "var(--k-ink-muted)" }}>
                            {p.bulk_rule_text || `${p.stock} ${p.unit} left`}
                          </div>
                        </div>

                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                          <strong className="k-display k-money" style={{ fontSize: "1.15rem" }}>
                            {formatRs(p.price)} / {p.unit}
                          </strong>
                          <div style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                            <Button
                              variant="secondary"
                              onClick={() => updateQty(p.sku, -1)}
                              disabled={qty === 0}
                              aria-label={`Remove one ${p.name}`}
                            >
                              <Minus size={16} />
                            </Button>
                            <strong className="k-money" style={{ minWidth: 26, textAlign: "center" }}>
                              {qty}
                            </strong>
                            <Button
                              variant="primary"
                              onClick={() => updateQty(p.sku, 1)}
                              aria-label={`Add one ${p.name}`}
                            >
                              <Plus size={16} />
                            </Button>
                          </div>
                        </div>
                      </Card>
                    </TapSpring>
                  );
                })}
              </div>
            )}
          </div>

          <Card tone="butter" style={{ padding: 20, position: "sticky", top: 88, display: "grid", gap: 14 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <ShoppingBag size={22} />
              <h2 className="k-display" style={{ margin: 0, fontSize: "1.35rem" }}>
                {t("Your Basket", "آپ کی ٹوکری")} ({cartLines.length})
              </h2>
            </div>

            <label style={{ fontSize: "0.86rem", fontWeight: 700 }}>
              {t("11-Digit WhatsApp Number", "11 ہندسوں کا واٹس ایپ نمبر")}
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 4 }}>
                <Phone size={18} />
                <input
                  type="tel"
                  inputMode="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="03005550192"
                  style={{
                    width: "100%",
                    minHeight: 48,
                    padding: "8px 12px",
                    borderRadius: 14,
                    border: "1.5px solid var(--k-border)",
                    backgroundColor: "var(--k-surface)",
                  }}
                />
              </div>
            </label>

            {cartLines.length === 0 ? (
              <div
                style={{
                  padding: 16,
                  borderRadius: 14,
                  backgroundColor: "rgba(255,255,255,0.7)",
                  textAlign: "center",
                  color: "var(--k-ink-muted)",
                }}
              >
                {t("Tap + on any grocery item to build your basket.", "شروع کرنے کے لیے کسی بھی آئٹم پر + دبائیں۔")}
              </div>
            ) : (
              <div style={{ display: "grid", gap: 8 }}>
                {cartLines.map((l) => (
                  <div
                    key={l.prod.sku}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      backgroundColor: "rgba(255,255,255,0.82)",
                      padding: "8px 12px",
                      borderRadius: 12,
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 700 }}>{l.prod.name}</div>
                      <div style={{ fontSize: "0.82rem", color: "var(--k-ink-muted)" }}>
                        {l.qty} {l.prod.unit} × {formatRs(l.unitPrice)}
                      </div>
                    </div>
                    <strong className="k-money">{formatRs(l.lineTotal)}</strong>
                  </div>
                ))}
              </div>
            )}

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              <Button
                variant={payment === "cash" ? "primary" : "secondary"}
                onClick={() => setPayment("cash")}
              >
                {t("Cash on Delivery", "نقد ادائیگی")}
              </Button>
              <Button
                variant={payment === "credit" ? "primary" : "secondary"}
                onClick={() => setPayment("credit")}
              >
                {t("Khata Credit", "کھاتہ ادھار")}
              </Button>
            </div>

            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                borderTop: "2px solid #F0D88A",
                paddingTop: 10,
              }}
            >
              <strong style={{ fontSize: "1.08rem" }}>{t("Estimated Total", "تخمینی کل")}</strong>
              <strong className="k-display k-money" style={{ fontSize: "1.35rem" }}>
                {formatRs(estimatedTotal)}
              </strong>
            </div>

            <div style={{ fontSize: "0.82rem", color: "var(--k-ink-muted)", display: "flex", alignItems: "center", gap: 6 }}>
              <Sparkles size={15} />
              <span>{t("Instant stock & bill check.", "فوری اسٹاک اور بل کی تصدیق۔")}</span>
            </div>

            <Button
              size="lg"
              fullWidth
              loading={submitting}
              disabled={cartLines.length === 0}
              icon={<Send size={18} />}
              style={{ backgroundColor: "#1B5E20", borderColor: "#1B5E20", color: "#FFFFFF" }}
              onClick={() => submitStorefrontOrder(false)}
            >
              {t("Place Order", "آرڈر بھیجیں")}
            </Button>

            <Button
              type="button"
              variant="sage"
              fullWidth
              loading={submitting}
              disabled={cartLines.length === 0}
              icon={<ExternalLink size={17} />}
              style={{ backgroundColor: "#25D366", borderColor: "#25D366", color: "#0B2E19" }}
              onClick={() => submitStorefrontOrder(true)}
            >
              {t("Send on WhatsApp", "واٹس ایپ پر بھیجیں")}
            </Button>
          </Card>
        </main>
      </div>
      <Toast message={toastMsg} onClose={() => setToastMsg(null)} />
    </PageGlide>
  );
}

export default function CustomerOrderPage() {
  return (
    <Suspense fallback={<div style={{ padding: 24 }}>Loading store...</div>}>
      <CustomerOrderInner />
    </Suspense>
  );
}

