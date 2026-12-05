"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound } from "lucide-react";
import { useKiryana } from "@/lib/kiryana-i18n";
import { kiryanaApi, setOwnerToken } from "@/lib/kiryana-api";
import { Button, Card, ErrorBanner, LanguageToggle } from "@/components/kiryana/primitives";

export default function OwnerLoginPage() {
  const router = useRouter();
  const { t } = useKiryana();
  const [pin, setPin] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await kiryanaApi.loginOwner(pin);
      setOwnerToken(res.token);
      router.push("/owner");
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <main
      style={{
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        padding: 20,
      }}
    >
      <div style={{ width: "100%", maxWidth: 420 }}>
        <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 12 }}>
          <LanguageToggle />
        </div>
        <Card style={{ padding: 24 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 14 }}>
            <img
              src="/images/kiryana/owner-avatar.jpg"
              alt=""
              width={54}
              height={54}
              style={{ borderRadius: "50%", objectFit: "cover" }}
            />
            <div>
              <h1 className="k-display" style={{ fontSize: "1.4rem", margin: 0 }}>
                {t("Owner Login", "مالک لاگ ان")}
              </h1>
              <p style={{ margin: 0, color: "var(--k-ink-muted)", fontSize: "0.9rem" }}>
                {t("Enter shop PIN to access owner dashboard", "ڈیش بورڈ کے لیے دکان پن درج کریں")}
              </p>
            </div>
          </div>

          <ErrorBanner message={errorMsg} />

          <form onSubmit={handleSubmit} style={{ display: "grid", gap: 14, marginTop: 12 }}>
            <label style={{ fontWeight: 700, fontSize: "0.92rem" }}>
              {t("Shop PIN", "دکان پن")}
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

            <Button type="submit" size="lg" loading={loading} fullWidth icon={<KeyRound size={18} />}>
              {t("Unlock Owner Dashboard", "ڈیش بورڈ کھولیں")}
            </Button>
          </form>
        </Card>
      </div>
    </main>
  );
}
