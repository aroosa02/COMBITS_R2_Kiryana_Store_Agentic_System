"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  FileText,
  Languages,
  LogIn,
  MessageCircle,
  Mic,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Store,
} from "lucide-react";
import { formatRs, useKiryana } from "@/lib/kiryana-i18n";
import { kiryanaApi, type ProductItem } from "@/lib/kiryana-api";
import { Button, LanguageToggle, Skeleton } from "@/components/kiryana/primitives";
import { PageGlide, TapSpring } from "@/components/kiryana/MotionPrimitives";

function getProductVisual(p: ProductItem, idx: number) {
  const name = `${p.sku} ${p.name}`.toLowerCase();
  if (name.includes("rice") || name.includes("chawal")) {
    return { img: "/images/kiryana/rice-pack.svg", bg: "#FBBF24", tag: "Bestseller" };
  }
  if (name.includes("milk") || name.includes("doodh") || name.includes("tarang")) {
    return { img: "/images/kiryana/milk-pack.svg", bg: "#86EFAC", tag: "Fresh" };
  }
  if (name.includes("egg") || name.includes("anday")) {
    return { img: "/images/kiryana/eggs-carton.svg", bg: "#FCA5A5", tag: "Farm" };
  }
  if (name.includes("sugar") || name.includes("cheeni")) {
    return { img: "/images/kiryana/sugar-jar.svg", bg: "#93C5FD", tag: "Staple" };
  }
  const fallbacks = [
    { img: "/images/kiryana/rice-pack.svg", bg: "#FBBF24", tag: "Popular" },
    { img: "/images/kiryana/milk-pack.svg", bg: "#86EFAC", tag: "Fresh" },
    { img: "/images/kiryana/eggs-carton.svg", bg: "#FCA5A5", tag: "Daily" },
    { img: "/images/kiryana/sugar-jar.svg", bg: "#93C5FD", tag: "Bulk" },
  ];
  return fallbacks[idx % fallbacks.length];
}

export default function KiryanaLandingPage() {
  const { t } = useKiryana();
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    kiryanaApi
      .getProducts(false)
      .then((list) => setProducts(list.slice(0, 4)))
      .catch(() => setProducts([]))
      .finally(() => setLoading(false));
  }, []);

  const trustBadges = [
    { icon: <Languages size={24} />, en: "Urdu & Roman Urdu", ur: "اردو اور رومن اردو" },
    { icon: <Mic size={24} />, en: "Voice Note AI", ur: "وائس نوٹ آرڈر" },
    { icon: <Camera size={24} />, en: "Handwritten Lists", ur: "لکھی فہرست OCR" },
    { icon: <CheckCircle2 size={24} />, en: "Live Stock Check", ur: "لائیو اسٹاک چیک" },
    { icon: <ShieldCheck size={24} />, en: "Khata & Guardrails", ur: "کھاتہ اور حفاظت" },
    { icon: <FileText size={24} />, en: "English/Urdu PDF", ur: "دو لسانی بل" },
  ];

  return (
    <PageGlide>
      <div style={{ minHeight: "100vh", backgroundColor: "#FFF8EC", color: "#3B2A1A" }}>
        <header
          style={{
            position: "sticky",
            top: 0,
            zIndex: 40,
            backgroundColor: "rgba(255, 253, 248, 0.92)",
            backdropFilter: "blur(8px)",
            borderBottom: "1.5px solid #EADBC8",
          }}
        >
          <div
            style={{
              maxWidth: 1180,
              margin: "0 auto",
              padding: "12px 20px",
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
            }}
          >
            <Link
              href="/"
              className="k-display"
              style={{ fontSize: "1.5rem", fontWeight: 800, letterSpacing: "-0.02em", color: "#3B2A1A" }}
            >
              KIRYANA<span style={{ color: "#E08E0B" }}>DOST</span>
            </Link>

            <nav
              aria-label={t("Primary navigation", "بنیادی نیویگیشن")}
              style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 18, fontWeight: 700 }}
            >
              <Link href="/order">{t("Grocery Store", "دکان")}</Link>
              <Link href="/chat">{t("WhatsApp Bot", "واٹس ایپ بوٹ")}</Link>
              <Link href="/owner">{t("Owner Dashboard", "مالک ڈیش بورڈ")}</Link>
              <Link href="/demo">{t("Live Demo", "لائیو ڈیمو")}</Link>
            </nav>

            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
              <LanguageToggle />
              <Link href="/login">
                <Button variant="secondary" icon={<LogIn size={17} />}>
                  {t("Sign In", "لاگ ان")}
                </Button>
              </Link>
              <Link href="/order">
                <Button variant="primary" icon={<ShoppingBag size={17} />}>
                  {t("Order Now", "آرڈر کریں")}
                </Button>
              </Link>
            </div>
          </div>
        </header>

        <main style={{ maxWidth: 1180, margin: "0 auto", padding: "24px 20px 64px", display: "grid", gap: 38 }}>
          <section
            style={{
              background: "linear-gradient(135deg, #FDE047 0%, #F4B942 100%)",
              borderRadius: 28,
              padding: "clamp(24px, 4vw, 48px)",
              boxShadow: "0 16px 40px -12px rgba(59, 42, 26, 0.16)",
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(290px, 1fr))",
              alignItems: "center",
              gap: 28,
            }}
          >
            <div style={{ display: "grid", gap: 14 }}>
              <div style={{ fontSize: "0.86rem", fontWeight: 800, letterSpacing: "0.06em" }}>
                {t("REAL STAPLES. SMART WHATSAPP SHOPPING.", "اصلی راشن۔ اسمارٹ واٹس ایپ آرڈر۔")}
              </div>
              <h1
                className="k-display"
                style={{
                  fontSize: "clamp(2.1rem, 5vw, 3.6rem)",
                  lineHeight: 1.02,
                  margin: 0,
                  transform: "rotate(-1.5deg)",
                }}
              >
                {t("SHOP SMARTER.", "آسان خریداری۔")}
                <br />
                {t("LIVE FRESHER.", "تازہ راشن۔")}
              </h1>
              <p style={{ fontSize: "1.06rem", maxWidth: 480, margin: 0, color: "#3B2A1A", fontWeight: 500 }}>
                {t(
                  "Order household & wholesale kiryana staples by text, Urdu/Roman Urdu voice note, or handwritten list photo—with live stock, bulk savings, and owner-verified khata.",
                  "گھر یا ہول سیل راشن ٹیکسٹ، وائس نوٹ یا لکھی ہوئی فہرست کی تصویر سے منگوائیں — لائیو اسٹاک، بلک بچت اور محفوظ کھاتہ کے ساتھ۔"
                )}
              </p>

              <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginTop: 6 }}>
                <Link href="/order">
                  <button
                    type="button"
                    className="k-touch"
                    style={{
                      backgroundColor: "#3B2A1A",
                      color: "#FFFDF8",
                      border: "none",
                      borderRadius: 999,
                      padding: "14px 26px",
                      fontWeight: 800,
                      fontSize: "1rem",
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 8,
                      cursor: "pointer",
                    }}
                  >
                    <span>{t("Shop Groceries", "راشن آرڈر کریں")}</span>
                    <ArrowRight size={18} />
                  </button>
                </Link>
                <Link href="/chat">
                  <Button variant="secondary" size="lg" icon={<MessageCircle size={18} />}>
                    {t("Order on WhatsApp Bot", "واٹس ایپ بوٹ سے آرڈر")}
                  </Button>
                </Link>
              </div>
            </div>

            <div style={{ position: "relative", display: "grid", placeItems: "center" }}>
              <img
                src="/images/kiryana/hero-banner.jpg"
                alt={t("Fresh Pakistani kiryana grocery basket", "تازہ کریانہ راشن کی ٹوکری")}
                className="k-animate-float"
                style={{
                  width: "100%",
                  maxWidth: 480,
                  borderRadius: 24,
                  border: "4px solid #FFFDF8",
                  boxShadow: "0 20px 38px -12px rgba(59, 42, 26, 0.25)",
                  objectFit: "cover",
                }}
              />
            </div>
          </section>

          <section
            aria-label={t("System capabilities", "سسٹم کی خوبیاں")}
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))",
              gap: 16,
              textAlign: "center",
            }}
          >
            {trustBadges.map((b, idx) => (
              <TapSpring key={idx}>
                <div style={{ display: "grid", justifyItems: "center", gap: 8, padding: 8 }}>
                  <div
                    style={{
                      width: 60,
                      height: 60,
                      borderRadius: "50%",
                      backgroundColor: "#3B2A1A",
                      color: "#FFF8EC",
                      display: "grid",
                      placeItems: "center",
                    }}
                  >
                    {b.icon}
                  </div>
                  <div style={{ fontWeight: 700, fontSize: "0.9rem" }}>{t(b.en, b.ur)}</div>
                </div>
              </TapSpring>
            ))}
          </section>

          <section
            style={{
              backgroundColor: "#FDE68A",
              borderRadius: 28,
              padding: "clamp(20px, 3vw, 32px)",
              border: "2px solid #F3D16B",
            }}
          >
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                justifyContent: "space-between",
                alignItems: "flex-end",
                gap: 12,
                marginBottom: 20,
              }}
            >
              <div>
                <div style={{ fontSize: "0.8rem", fontWeight: 800, letterSpacing: "0.05em" }}>
                  {t("LIVE SHOP CATALOG", "لائیو دکان کی فہرست")}
                </div>
                <h2
                  className="k-display"
                  style={{ fontSize: "clamp(1.7rem, 3.5vw, 2.35rem)", margin: 0, transform: "rotate(-1deg)" }}
                >
                  {t("STAPLES YOU'LL LOVE", "روزمرہ کی بہترین اشیاء")}
                </h2>
              </div>
              <Link href="/order" style={{ fontWeight: 800, display: "inline-flex", alignItems: "center", gap: 6 }}>
                <span>{t("View all items", "تمام اشیاء دیکھیں")}</span>
                <ArrowRight size={17} />
              </Link>
            </div>

            {loading ? (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 16 }}>
                <Skeleton height={260} />
                <Skeleton height={260} />
                <Skeleton height={260} />
                <Skeleton height={260} />
              </div>
            ) : products.length === 0 ? (
              <div
                style={{
                  backgroundColor: "#FFFDF8",
                  borderRadius: 20,
                  padding: 24,
                  textAlign: "center",
                  fontWeight: 700,
                }}
              >
                {t(
                  "Catalog items load directly from FastAPI (/api/products). Open Store to view live items.",
                  "اشیاء کی فہرست براہِ راست FastAPI سے آتی ہے۔"
                )}
              </div>
            ) : (
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                  gap: 16,
                }}
              >
                {products.map((p, idx) => {
                  const vis = getProductVisual(p, idx);
                  const out = Number(p.stock) <= 0;
                  return (
                    <TapSpring key={p.sku}>
                      <div
                        style={{
                          backgroundColor: "#FFFDF8",
                          borderRadius: 22,
                          padding: 12,
                          border: "1.5px solid #EADBC8",
                          boxShadow: "var(--k-shadow)",
                          display: "grid",
                          gap: 10,
                        }}
                      >
                        <div
                          style={{
                            position: "relative",
                            backgroundColor: vis.bg,
                            borderRadius: 16,
                            padding: 12,
                            display: "grid",
                            placeItems: "center",
                          }}
                        >
                          <span
                            style={{
                              position: "absolute",
                              top: 10,
                              left: 10,
                              backgroundColor: "#FFFDF8",
                              padding: "3px 10px",
                              borderRadius: 999,
                              fontSize: "0.75rem",
                              fontWeight: 800,
                            }}
                          >
                            {out ? t("Out of stock", "ختم") : vis.tag}
                          </span>
                          <img src={vis.img} alt={p.name} width={150} height={150} style={{ objectFit: "contain" }} />
                        </div>

                        <div>
                          <div style={{ fontWeight: 800, fontSize: "1.02rem" }}>{p.name}</div>
                          <div style={{ fontSize: "0.82rem", color: "#6E5A47" }}>
                            {p.bulk_rule_text || `${p.stock} ${p.unit} in stock`}
                          </div>
                        </div>

                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                          <strong className="k-display k-money" style={{ fontSize: "1.15rem" }}>
                            {formatRs(p.price)} / {p.unit}
                          </strong>
                          <Link href={`/order?add=${encodeURIComponent(p.sku)}`}>
                            <button
                              type="button"
                              className="k-touch"
                              style={{
                                backgroundColor: "#3B2A1A",
                                color: "#FFFDF8",
                                border: "none",
                                borderRadius: 999,
                                padding: "8px 16px",
                                fontWeight: 800,
                                cursor: "pointer",
                              }}
                            >
                              {t("Add +", "شامل +")}
                            </button>
                          </Link>
                        </div>
                      </div>
                    </TapSpring>
                  );
                })}
              </div>
            )}
          </section>

          <section
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
              gap: 20,
              alignItems: "center",
              padding: "8px 6px",
            }}
          >
            <div>
              <h2 className="k-display" style={{ fontSize: "clamp(1.8rem, 3.5vw, 2.5rem)", margin: 0, lineHeight: 1.05 }}>
                {t("GOOD STAPLES. HONEST PRICES.", "معیاری راشن۔ شفاف قیمتیں۔")}
              </h2>
            </div>

            <div style={{ backgroundColor: "#FFFDF8", borderRadius: 20, padding: 18, border: "1.5px solid #EADBC8" }}>
              <img src="/images/kiryana/rice-pack.svg" alt="" width={64} height={64} style={{ borderRadius: 14 }} />
              <h3 style={{ margin: "10px 0 4px", fontSize: "1rem" }}>{t("SMART SUBSTITUTES", "سمارٹ متبادل")}</h3>
              <p style={{ margin: 0, fontSize: "0.88rem", color: "#6E5A47" }}>
                {t("Out-of-stock items suggest exact Rs cheaper/more alternatives.", "اسٹاک نہ ہونے پر درست قیمت کے فرق کے ساتھ متبادل۔")}
              </p>
            </div>

            <div style={{ backgroundColor: "#FFFDF8", borderRadius: 20, padding: 18, border: "1.5px solid #EADBC8" }}>
              <img src="/images/kiryana/milk-pack.svg" alt="" width={64} height={64} style={{ borderRadius: 14 }} />
              <h3 style={{ margin: "10px 0 4px", fontSize: "1rem" }}>{t("ONE-TAP OWNER GUARD", "مالک کا محفوظ کنٹرول")}</h3>
              <p style={{ margin: 0, fontSize: "0.88rem", color: "#6E5A47" }}>
                {t("500 kg typos, duplicates, and new-number credit are held safely.", "غلط مقدار، ڈپلیکیٹ اور ادھار کی جانچ خودکار ہوتی ہے۔")}
              </p>
            </div>
          </section>

          <section
            style={{
              backgroundColor: "#E4F2E7",
              borderRadius: 26,
              padding: "clamp(20px, 3vw, 32px)",
              border: "2px solid #C4E4CB",
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
              alignItems: "center",
              gap: 20,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
              <img
                src="/images/kiryana/owner-avatar.jpg"
                alt={t("Kiryana shop owner", "دکان مالک")}
                width={96}
                height={96}
                style={{ borderRadius: "50%", objectFit: "cover", border: "3px solid #FFFDF8" }}
              />
              <div>
                <div style={{ fontWeight: 800, fontSize: "0.82rem", color: "#1D5B31" }}>
                  <Sparkles size={14} style={{ display: "inline", marginRight: 4 }} />
                  {t("BUILT FOR SHOPKEEPERS & FAMILIES", "دکانداروں اور گھریلو صارفین کے لیے")}
                </div>
                <h2 className="k-display" style={{ margin: "4px 0", fontSize: "1.6rem" }}>
                  {t("VOICE, PHOTO, OR STOREFRONT — ALL SYNCED.", "وائس، تصویر یا اسٹور — سب ایک ساتھ۔")}
                </h2>
              </div>
            </div>

            <div style={{ display: "flex", flexWrap: "wrap", gap: 10, justifyContent: "flex-end" }}>
              <Link href="/demo">
                <Button variant="primary" size="lg" icon={<Store size={18} />}>
                  {t("Open Live Split Demo", "لائیو ڈیمو کھولیں")}
                </Button>
              </Link>
              <Link href="/owner">
                <Button variant="secondary" size="lg">
                  {t("Owner Analytics", "مالک ڈیش بورڈ")}
                </Button>
              </Link>
            </div>
          </section>
        </main>
      </div>
    </PageGlide>
  );
}
