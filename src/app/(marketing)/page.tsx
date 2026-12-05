"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  Camera,
  CheckCircle2,
  LogIn,
  MessageCircle,
  Mic,
  Search,
  ShoppingCart,
  Sparkles,
} from "lucide-react";
import { formatRs, useKiryana } from "@/lib/kiryana-i18n";
import { kiryanaApi, type ProductItem } from "@/lib/kiryana-api";
import { Button, LanguageToggle, Skeleton } from "@/components/kiryana/primitives";
import { PageGlide, TapSpring } from "@/components/kiryana/MotionPrimitives";

function getProductVisual(p: ProductItem, idx: number) {
  const name = `${p.sku} ${p.name}`.toLowerCase();
  if (name.includes("rice") || name.includes("chawal")) return "/images/kiryana/rice-pack.svg";
  if (name.includes("milk") || name.includes("doodh") || name.includes("tarang"))
    return "/images/kiryana/milk-pack.svg";
  if (name.includes("egg") || name.includes("anday")) return "/images/kiryana/eggs-carton.svg";
  if (name.includes("sugar") || name.includes("cheeni")) return "/images/kiryana/sugar-jar.svg";
  const fallbacks = [
    "/images/kiryana/rice-pack.svg",
    "/images/kiryana/milk-pack.svg",
    "/images/kiryana/eggs-carton.svg",
    "/images/kiryana/sugar-jar.svg",
  ];
  return fallbacks[idx % fallbacks.length];
}

export default function KiryanaLandingPage() {
  const router = useRouter();
  const { t } = useKiryana();
  const reduced = useReducedMotion();

  const [products, setProducts] = useState<ProductItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchText, setSearchText] = useState("");
  const [previewStep, setPreviewStep] = useState<0 | 1>(0);

  useEffect(() => {
    kiryanaApi
      .getProducts(false)
      .then((list) => setProducts(list.slice(0, 4)))
      .catch(() => setProducts([]))
      .finally(() => setLoading(false));

    const timer = setInterval(() => {
      setPreviewStep((s) => (s === 0 ? 1 : 0));
    }, 3600);
    return () => clearInterval(timer);
  }, []);

  const categories = [
    { key: "grains", img: "/images/kiryana/rice-pack.svg", en: "Rice & Grains", ur: "چاول اور اناج" },
    { key: "dairy", img: "/images/kiryana/milk-pack.svg", en: "Dairy & Milk", ur: "دودھ اور ڈیری" },
    { key: "eggs", img: "/images/kiryana/eggs-carton.svg", en: "Farm Eggs", ur: "تازہ انڈے" },
    { key: "staples", img: "/images/kiryana/sugar-jar.svg", en: "Sugar & Staples", ur: "چینی اور راشن" },
    { key: "all", img: "/images/kiryana/hero-banner.jpg", en: "All Groceries", ur: "تمام اشیاء" },
  ];

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    router.push(searchText.trim() ? `/order?q=${encodeURIComponent(searchText.trim())}` : "/order");
  };

  return (
    <PageGlide>
      <div style={{ minHeight: "100vh", backgroundColor: "#F8F7F2", color: "#1A241E" }}>
        {/* Clean Editorial Navbar (Matches vid 1 & vid 2) */}
        <header
          style={{
            position: "sticky",
            top: 0,
            zIndex: 40,
            backgroundColor: "#FFFFFF",
            borderBottom: "1px solid #E5E7E0",
          }}
        >
          <div
            style={{
              maxWidth: 1220,
              margin: "0 auto",
              padding: "10px 20px",
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 22, flexWrap: "wrap" }}>
              <Link
                href="/"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 4,
                  fontSize: "1.35rem",
                  fontWeight: 800,
                  color: "#1A241E",
                }}
              >
                <span className="k-display">Kiryana</span>
                <span
                  style={{
                    backgroundColor: "#1B5E20",
                    color: "#FFFFFF",
                    fontSize: "0.82rem",
                    padding: "2px 8px",
                    borderRadius: 999,
                    fontWeight: 800,
                  }}
                >
                  AI
                </span>
              </Link>

              <nav
                aria-label={t("Main navigation", "بنیادی نیویگیشن")}
                style={{ display: "flex", alignItems: "center", gap: 18, fontSize: "0.94rem", fontWeight: 600 }}
              >
                <Link href="/order">{t("Shop", "دکان")}</Link>
                <Link href="/chat">{t("AI Order Chat", "واٹس ایپ چیٹ")}</Link>
                <Link href="/owner">{t("Owner", "مالک")}</Link>
                <Link href="/help">{t("Help", "مدد")}</Link>
              </nav>
            </div>

            <form
              onSubmit={handleSearch}
              style={{
                flex: "1 1 220px",
                maxWidth: 320,
                display: "flex",
                alignItems: "center",
                gap: 8,
                backgroundColor: "#F3F4EF",
                border: "1px solid #E2E5DC",
                borderRadius: 999,
                padding: "6px 14px",
              }}
            >
              <Search size={17} color="#5C6960" />
              <input
                type="search"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder={t("Search groceries...", "راشن تلاش کریں...")}
                style={{
                  border: "none",
                  background: "transparent",
                  width: "100%",
                  outline: "none",
                  fontSize: "0.92rem",
                }}
              />
            </form>

            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <LanguageToggle />
              <Link href="/order">
                <Button
                  icon={<ShoppingCart size={17} />}
                  style={{ backgroundColor: "#1B5E20", borderColor: "#1B5E20", color: "#FFFFFF" }}
                >
                  {t("Cart", "ٹوکری")}
                </Button>
              </Link>
              <Link href="/login">
                <Button variant="secondary" icon={<LogIn size={17} />}>
                  {t("Sign In", "لاگ ان")}
                </Button>
              </Link>
            </div>
          </div>
        </header>

        <main style={{ maxWidth: 1220, margin: "0 auto", padding: "26px 20px 72px", display: "grid", gap: 36 }}>
          {/* 1. HERO SECTION (Exact vid 1 & vid 2 2-column layout + floating animated AI card) */}
          <section
            style={{
              backgroundColor: "#FAF6E8",
              border: "1px solid #EAE4D3",
              borderRadius: 24,
              padding: "clamp(22px, 4vw, 44px)",
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(290px, 1fr))",
              alignItems: "center",
              gap: 28,
            }}
          >
            <div style={{ display: "grid", gap: 16 }}>
              <h1
                style={{
                  fontFamily: "Georgia, 'Times New Roman', var(--k-font-display)",
                  fontSize: "clamp(2rem, 4.4vw, 3.35rem)",
                  lineHeight: 1.08,
                  margin: 0,
                  fontWeight: 700,
                  color: "#162119",
                }}
              >
                {t("Your Everyday Groceries,", "آپ کا روزمرہ کا راشن،")}
                <br />
                {t("Just a Message Away.", "بس ایک پیغام کی دوری پر۔")}
              </h1>

              <p style={{ fontSize: "1.02rem", color: "#4D5B51", maxWidth: 460, margin: 0 }}>
                {t(
                  "Type your list, send an Urdu voice note, or snap a photo. Real-time stock & honest prices.",
                  "فہرست لکھیں، اردو وائس نوٹ بھیجیں یا تصویر بنائیں۔ فوری اسٹاک اور درست قیمتیں۔"
                )}
              </p>

              <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 4 }}>
                <Link href="/order">
                  <Button
                    size="lg"
                    style={{ backgroundColor: "#1B5E20", borderColor: "#1B5E20", color: "#FFFFFF" }}
                  >
                    {t("Start Shopping", "خریداری شروع کریں")}
                  </Button>
                </Link>
                <Link href="/chat">
                  <Button
                    size="lg"
                    variant="secondary"
                    icon={<MessageCircle size={18} />}
                    style={{ backgroundColor: "#E5EBE2", borderColor: "#D6DFD2", color: "#1A241E" }}
                  >
                    {t("Open AI Chat", "واٹس ایپ چیٹ")}
                  </Button>
                </Link>
              </div>
            </div>

            {/* Right: Grocery Basket + Floating Animated AI Assistant Card */}
            <div style={{ position: "relative", display: "grid", placeItems: "center" }}>
              <img
                src="/images/kiryana/hero-banner.jpg"
                alt={t("Fresh grocery basket", "تازہ راشن کی ٹوکری")}
                style={{
                  width: "100%",
                  maxWidth: 520,
                  borderRadius: 22,
                  objectFit: "cover",
                  boxShadow: "0 18px 36px -14px rgba(22, 33, 25, 0.2)",
                }}
              />

              {/* Floating Animated AI Assistant Preview (matches vid 1 & vid 2) */}
              <Link
                href="/chat"
                style={{
                  position: "absolute",
                  bottom: 14,
                  left: 14,
                  right: "auto",
                  maxWidth: 310,
                  textDecoration: "none",
                }}
              >
                <motion.div
                  animate={reduced ? undefined : { y: [0, -5, 0] }}
                  transition={reduced ? undefined : { duration: 4, repeat: Infinity, ease: "easeInOut" }}
                  style={{
                    backgroundColor: "rgba(255, 255, 255, 0.96)",
                    backdropFilter: "blur(8px)",
                    borderRadius: 16,
                    border: "1.5px solid #D7E2D5",
                    padding: 12,
                    boxShadow: "0 12px 28px rgba(22, 33, 25, 0.16)",
                    color: "#1A241E",
                    display: "grid",
                    gap: 8,
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontWeight: 800, fontSize: "0.84rem", color: "#1B5E20" }}>
                      <Sparkles size={15} />
                      {t("KiryanaAI Assistant", "کریانہ اے آئی اسسٹنٹ")}
                    </span>
                    <span style={{ display: "inline-flex", gap: 6, color: "#55635A" }}>
                      <Mic size={14} />
                      <Camera size={14} />
                    </span>
                  </div>

                  <AnimatePresence mode="wait">
                    {previewStep === 0 ? (
                      <motion.div
                        key="step0"
                        initial={reduced ? false : { opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={reduced ? undefined : { opacity: 0, y: -6 }}
                        style={{ display: "grid", gap: 6, fontSize: "0.8rem" }}
                      >
                        <div style={{ backgroundColor: "#D9FDD3", padding: "6px 10px", borderRadius: 10, fontWeight: 600 }}>
                          “2 kg chawal, dedh dozen anday, wohi doodh”
                        </div>
                        <div style={{ display: "flex", alignItems: "center", gap: 6, color: "#1B5E20", fontWeight: 700 }}>
                          <CheckCircle2 size={14} />
                          <span>{t("Found Super Kernel Rice + Tarang (Rs 20 cheaper)", "چاول اور متبادل دودھ مل گیا")}</span>
                        </div>
                      </motion.div>
                    ) : (
                      <motion.div
                        key="step1"
                        initial={reduced ? false : { opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={reduced ? undefined : { opacity: 0, y: -6 }}
                        style={{ display: "grid", gap: 6, fontSize: "0.8rem" }}
                      >
                        <div style={{ backgroundColor: "#F3F4EF", padding: "6px 10px", borderRadius: 10, fontWeight: 600 }}>
                          📷 {t("Handwritten List Photo Uploaded", "لکھی فہرست کی تصویر")}
                        </div>
                        <div style={{ display: "flex", alignItems: "center", gap: 6, color: "#1B5E20", fontWeight: 700 }}>
                          <CheckCircle2 size={14} />
                          <span>{t("3 items matched • Ready in seconds", "3 اشیاء شناخت ہو گئیں")}</span>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              </Link>
            </div>
          </section>

          {/* 2. SHOP BY CATEGORY (Clean 5-Card Strip, matches vid 1 & vid 2) */}
          <section style={{ display: "grid", gap: 14 }}>
            <h2 className="k-display" style={{ margin: 0, fontSize: "1.45rem" }}>
              {t("Shop by Category", "قسم کے مطابق خریداری")}
            </h2>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 14 }}>
              {categories.map((cat) => (
                <TapSpring key={cat.key}>
                  <Link
                    href={cat.key === "all" ? "/order" : `/order?cat=${encodeURIComponent(cat.key)}`}
                    style={{
                      display: "grid",
                      justifyItems: "center",
                      gap: 10,
                      padding: 16,
                      backgroundColor: "#FFFFFF",
                      border: "1px solid #E5E7E0",
                      borderRadius: 18,
                      textAlign: "center",
                      color: "#1A241E",
                    }}
                  >
                    <img
                      src={cat.img}
                      alt={t(cat.en, cat.ur)}
                      width={86}
                      height={86}
                      style={{ borderRadius: 16, objectFit: "cover" }}
                    />
                    <strong style={{ fontSize: "0.95rem" }}>{t(cat.en, cat.ur)}</strong>
                  </Link>
                </TapSpring>
              ))}
            </div>
          </section>

          {/* 3. POPULAR IN YOUR AREA (Clean 4-Card Live Catalog Grid, matches vid 1 & vid 2) */}
          <section style={{ display: "grid", gap: 14 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
              <h2 className="k-display" style={{ margin: 0, fontSize: "1.45rem" }}>
                {t("Popular in Your Area", "آپ کے علاقے کی مشہور اشیاء")}
              </h2>
              <Link href="/order" style={{ fontWeight: 700, color: "#1B5E20" }}>
                {t("See all ->", "سب دیکھیں ->")}
              </Link>
            </div>

            {loading ? (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))", gap: 16 }}>
                <Skeleton height={260} />
                <Skeleton height={260} />
                <Skeleton height={260} />
                <Skeleton height={260} />
              </div>
            ) : products.length === 0 ? (
              <div
                style={{
                  backgroundColor: "#FFFFFF",
                  border: "1px solid #E5E7E0",
                  borderRadius: 18,
                  padding: 24,
                  textAlign: "center",
                }}
              >
                {t("Products load live from FastAPI (/api/products).", "اشیاء براہِ راست سرور سے آتی ہیں۔")}
              </div>
            ) : (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))", gap: 16 }}>
                {products.map((p, idx) => {
                  const out = Number(p.stock) <= 0;
                  return (
                    <TapSpring key={p.sku}>
                      <div
                        style={{
                          backgroundColor: "#FFFFFF",
                          border: "1px solid #E5E7E0",
                          borderRadius: 18,
                          padding: 14,
                          display: "grid",
                          gap: 10,
                        }}
                      >
                        <div
                          style={{
                            position: "relative",
                            backgroundColor: "#F8F7F2",
                            borderRadius: 14,
                            padding: 14,
                            display: "grid",
                            placeItems: "center",
                          }}
                        >
                          <span
                            style={{
                              position: "absolute",
                              top: 8,
                              right: 8,
                              backgroundColor: out ? "#FDE4E1" : "#E6F4EA",
                              color: out ? "#9A1F18" : "#1B5E20",
                              padding: "3px 10px",
                              borderRadius: 999,
                              fontSize: "0.74rem",
                              fontWeight: 800,
                            }}
                          >
                            {out ? t("Out of Stock", "ختم") : t("In Stock", "موجود ہے")}
                          </span>
                          <img
                            src={getProductVisual(p, idx)}
                            alt={p.name}
                            width={136}
                            height={136}
                            style={{ objectFit: "contain" }}
                          />
                        </div>

                        <div>
                          <div style={{ fontWeight: 700, fontSize: "1rem" }}>{p.name}</div>
                          <strong className="k-money" style={{ fontSize: "1.12rem", color: "#1B5E20" }}>
                            {formatRs(p.price)} / {p.unit}
                          </strong>
                        </div>

                        <Link href={`/order?add=${encodeURIComponent(p.sku)}`}>
                          <Button
                            fullWidth
                            style={{ backgroundColor: "#1B5E20", borderColor: "#1B5E20", color: "#FFFFFF" }}
                          >
                            {t("Add to Cart", "ٹوکری میں ڈالیں")}
                          </Button>
                        </Link>
                      </div>
                    </TapSpring>
                  );
                })}
              </div>
            )}
          </section>
        </main>
      </div>
    </PageGlide>
  );
}
