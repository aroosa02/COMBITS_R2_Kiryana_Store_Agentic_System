"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, KeyRound, MessageCircle, Phone, ShoppingBag, Store } from "lucide-react";
import { motion } from "motion/react";
import { useKiryana } from "@/lib/kiryana-i18n";
import { normalizePakistaniPhone } from "@/lib/phone";
import { kiryanaApi, setOwnerToken } from "@/lib/kiryana-api";
import { Button, Card, ErrorBanner, LanguageToggle } from "@/components/kiryana/primitives";
import { PageGlide } from "@/components/kiryana/MotionPrimitives";

export default function UnifiedLoginPage() {
  const router = useRouter();
  const { t } = useKiryana();
  const [role, setRole] = useState<"customer" | "owner">("customer");

  const [phone, setPhone] = useState("");
  const [dest, setDest] = useState<"/order" | "/chat">("/order");
  const [custLoading, setCustLoading] = useState(false);

  const [pin, setPin] = useState("");
  const [ownerLoading, setOwnerLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleCustomerLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const check = normalizePakistaniPhone(phone);
    if (!check.valid) {
      setErrorMsg(t(check.errorEn || "Invalid 11-digit number", check.errorUr || "غلط نمبر"));
      return;
    }

    setCustLoading(true);
    setErrorMsg(null);
    try {
      const res = await kiryanaApi.validatePhone(check.normalized);
      if (!res.valid_11_digit || !res.has_whatsapp) {
        setErrorMsg(
          t(
            res.message_en || "This number cannot receive WhatsApp orders.",
            res.message_ur || "اس نمبر پر واٹس ایپ موجود نہیں۔"
          )
        );
        return;
      }
      localStorage.setItem("kiryana_customer_phone", res.normalized_phone || check.normalized);
      router.push(`${dest}?phone=${encodeURIComponent(res.normalized_phone || check.normalized)}`);
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setCustLoading(false);
    }
  };

  const handleOwnerLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setOwnerLoading(true);
    setErrorMsg(null);
    try {
      const res = await kiryanaApi.loginOwner(pin);
      setOwnerToken(res.token);
      router.push("/owner");
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setOwnerLoading(false);
    }
  };

  return (
    <PageGlide>
      <main
        style={{
          minHeight: "100vh",
          display: "grid",
          placeItems: "center",
          padding: 20,
          background: "linear-gradient(160deg, #FFF8EC 0%, #FFECC8 100%)",
        }}
      >
        <div style={{ width: "100%", maxWidth: 480, display: "grid", gap: 14 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <Link href="/">
              <Button variant="secondary" icon={<ArrowLeft size={17} />}>
                {t("Home", "ہوم")}
              </Button>
            </Link>
            <LanguageToggle />
          </div>

          <Card style={{ padding: 26 }}>
            <div style={{ textAlign: "center", marginBottom: 18 }}>
              <img
                src="/images/kiryana/owner-avatar.jpg"
                alt=""
                width={68}
                height={68}
                style={{ borderRadius: "50%", objectFit: "cover", border: "3px solid var(--k-primary)" }}
              />
              <h1 className="k-display" style={{ fontSize: "1.65rem", margin: "10px 0 4px" }}>
                {t("Sign In to Kiryana Dost", "کریانہ دوست میں لاگ ان کریں")}
              </h1>
              <p style={{ margin: 0, color: "var(--k-ink-muted)", fontSize: "0.94rem" }}>
                {t(
                  "Choose Customer (WhatsApp) or Shop Owner portal",
                  "گاہک (واٹس ایپ) یا دکان مالک کا پورٹل منتخب کریں"
                )}
              </p>
            </div>

            <div
              role="tablist"
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: 6,
                padding: 6,
                borderRadius: "var(--k-radius-pill)",
                backgroundColor: "var(--k-surface-muted)",
                marginBottom: 18,
              }}
            >
              <button
                type="button"
                role="tab"
                aria-selected={role === "customer"}
                onClick={() => {
                  setRole("customer");
                  setErrorMsg(null);
                }}
                className="k-touch"
                style={{
                  border: "none",
                  borderRadius: "var(--k-radius-pill)",
                  fontWeight: 800,
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 8,
                  backgroundColor: role === "customer" ? "var(--k-primary)" : "transparent",
                  color: "var(--k-ink)",
                  transition: "background-color 0.2s ease",
                }}
              >
                <ShoppingBag size={18} />
                <span>{t("Customer", "گاہک")}</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={role === "owner"}
                onClick={() => {
                  setRole("owner");
                  setErrorMsg(null);
                }}
                className="k-touch"
                style={{
                  border: "none",
                  borderRadius: "var(--k-radius-pill)",
                  fontWeight: 800,
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 8,
                  backgroundColor: role === "owner" ? "var(--k-primary)" : "transparent",
                  color: "var(--k-ink)",
                  transition: "background-color 0.2s ease",
                }}
              >
                <Store size={18} />
                <span>{t("Shop Owner", "دکان مالک")}</span>
              </button>
            </div>

            <ErrorBanner message={errorMsg} />

            {role === "customer" ? (
              <motion.form
                key="cust-form"
                initial={{ opacity: 0, x: -12 }}
                animate={{ opacity: 1, x: 0 }}
                onSubmit={handleCustomerLogin}
                style={{ display: "grid", gap: 14, marginTop: 12 }}
              >
                <label style={{ fontWeight: 700, fontSize: "0.92rem" }}>
                  {t("11-Digit WhatsApp Mobile Number", "11 ہندسوں کا واٹس ایپ موبائل نمبر")}
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 6 }}>
                    <Phone size={18} aria-hidden="true" />
                    <input
                      type="tel"
                      inputMode="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      required
                      placeholder="03005550192"
                      style={{
                        width: "100%",
                        minHeight: 48,
                        padding: "10px 14px",
                        borderRadius: 14,
                        border: "1.5px solid var(--k-border)",
                        backgroundColor: "var(--k-bg)",
                        fontSize: "1.05rem",
                      }}
                    />
                  </div>
                </label>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                  <Button
                    type="button"
                    variant={dest === "/order" ? "sage" : "secondary"}
                    icon={<ShoppingBag size={17} />}
                    onClick={() => setDest("/order")}
                  >
                    {t("Grocery Store", "دکان سے آرڈر")}
                  </Button>
                  <Button
                    type="button"
                    variant={dest === "/chat" ? "sage" : "secondary"}
                    icon={<MessageCircle size={17} />}
                    onClick={() => setDest("/chat")}
                  >
                    {t("WhatsApp Chat", "واٹس ایپ چیٹ")}
                  </Button>
                </div>

                <Button type="submit" size="lg" loading={custLoading} fullWidth>
                  {t("Continue as Customer ->", "گاہک کے طور پر آگے بڑھیں ->")}
                </Button>
              </motion.form>
            ) : (
              <motion.form
                key="owner-form"
                initial={{ opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                onSubmit={handleOwnerLogin}
                style={{ display: "grid", gap: 14, marginTop: 12 }}
              >
                <label style={{ fontWeight: 700, fontSize: "0.92rem" }}>
                  {t("Owner Security PIN", "مالک کا خفیہ پن")}
                  <input
                    type="password"
                    inputMode="numeric"
                    value={pin}
                    onChange={(e) => setPin(e.target.value)}
                    required
                    placeholder="••••"
                    style={{
                      width: "100%",
                      minHeight: 48,
                      marginTop: 6,
                      padding: "10px 14px",
                      borderRadius: 14,
                      border: "1.5px solid var(--k-border)",
                      backgroundColor: "var(--k-bg)",
                      fontSize: "1.15rem",
                    }}
                  />
                </label>
                <div style={{ fontSize: "0.84rem", color: "var(--k-ink-muted)" }}>
                  {t("Default local PIN: 1234", "مقامی پن: 1234")}
                </div>
                <Button type="submit" size="lg" loading={ownerLoading} fullWidth icon={<KeyRound size={18} />}>
                  {t("Open Owner Dashboard ->", "مالک ڈیش بورڈ کھولیں ->")}
                </Button>
              </motion.form>
            )}
          </Card>
        </div>
      </main>
    </PageGlide>
  );
}

