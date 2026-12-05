"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  FileDown,
  MessageCircle,
  Mic,
  Send,
  ShieldCheck,
  ShoppingBag,
  Store,
} from "lucide-react";
import { useKiryana } from "@/lib/kiryana-i18n";
import { Button, Card, LanguageToggle } from "@/components/kiryana/primitives";
import { PageGlide, TapSpring } from "@/components/kiryana/MotionPrimitives";

interface HelpTopic {
  id: string;
  icon: React.ReactNode;
  titleEn: string;
  titleUr: string;
  stepsEn: string[];
  stepsUr: string[];
  ctaHref: string;
  ctaEn: string;
  ctaUr: string;
}

const HELP_TOPICS: HelpTopic[] = [
  {
    id: "voice",
    icon: <Mic size={26} color="#1B5E20" />,
    titleEn: "Order by Voice",
    titleUr: "آواز سے آرڈر کریں",
    stepsEn: [
      "1. Open Chat and type your 11-digit number.",
      "2. Tap Mic and speak in Urdu or English.",
      "3. Tap Yes to confirm your bill.",
    ],
    stepsUr: [
      "1۔ چیٹ کھولیں اور 11 ہندسوں کا نمبر لکھیں۔",
      "2۔ مائیک دبائیں اور اردو یا انگریزی میں بولیں۔",
      "3۔ بل پکا کرنے کے لیے ہاں دبائیں۔",
    ],
    ctaHref: "/chat",
    ctaEn: "Open Chat",
    ctaUr: "چیٹ کھولیں",
  },
  {
    id: "photo",
    icon: <Camera size={26} color="#1B5E20" />,
    titleEn: "Send List Photo",
    titleUr: "فہرست کی تصویر بھیجیں",
    stepsEn: [
      "1. Take a photo of your written grocery list.",
      "2. Tap Photo button inside Chat.",
      "3. Check items and tap Yes.",
    ],
    stepsUr: [
      "1۔ لکھی ہوئی فہرست کی تصویر بنائیں۔",
      "2۔ چیٹ میں تصویر والا بٹن دبائیں۔",
      "3۔ اشیاء چیک کریں اور ہاں دبائیں۔",
    ],
    ctaHref: "/chat",
    ctaEn: "Upload Photo",
    ctaUr: "تصویر بھیجیں",
  },
  {
    id: "store",
    icon: <ShoppingBag size={26} color="#1B5E20" />,
    titleEn: "Tap & Buy Store",
    titleUr: "دکان سے براہِ راست خریداری",
    stepsEn: [
      "1. Tap + on Rice, Milk, Eggs, or Sugar.",
      "2. Enter your 11-digit phone number.",
      "3. Tap Place Order.",
    ],
    stepsUr: [
      "1۔ چاول، دودھ، انڈے یا چینی پر + دبائیں۔",
      "2۔ اپنا 11 ہندسوں کا نمبر لکھیں۔",
      "3۔ آرڈر مکمل کریں بٹن دبائیں۔",
    ],
    ctaHref: "/order",
    ctaEn: "Open Store",
    ctaUr: "اسٹور کھولیں",
  },
  {
    id: "owner",
    icon: <ShieldCheck size={26} color="#1B5E20" />,
    titleEn: "For Shop Owner",
    titleUr: "دکان مالک کے لیے",
    stepsEn: [
      "1. Green Approve = Accept order.",
      "2. Orange Fix = Change wrong item.",
      "3. Tap Pack when bag is ready.",
    ],
    stepsUr: [
      "1۔ سبز منظور = آرڈر پکا کریں۔",
      "2۔ پیلا درست = غلط آئٹم بدلیں۔",
      "3۔ تھیلا تیار ہو تو پیک دبائیں۔",
    ],
    ctaHref: "/owner",
    ctaEn: "Owner Home",
    ctaUr: "مالک ڈیش بورڈ",
  },
];

export default function HelpBotPage() {
  const { t } = useKiryana();
  const [selectedId, setSelectedId] = useState("voice");
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<string | null>(null);

  const activeTopic = HELP_TOPICS.find((h) => h.id === selectedId) || HELP_TOPICS[0];

  const handleAsk = (e: React.FormEvent) => {
    e.preventDefault();
    const q = question.toLowerCase().trim();
    if (!q) return;
    if (q.includes("bill") || q.includes("pdf") || q.includes("بل")) {
      setAnswer(
        t(
          "Your PDF bill is right inside your Chat order card or under Owner -> Exports.",
          "آپ کا پی ڈی ایف بل چیٹ میں آرڈر کارڈ پر یا مالک -> ایکسپورٹس میں موجود ہے۔"
        )
      );
    } else if (q.includes("pack") || q.includes("edit") || q.includes("change") || q.includes("تبدیل")) {
      setAnswer(
        t(
          "Before packing, just send 'Remove eggs' or 'Make rice 5 kg' in Chat. After packing, the owner approves edits.",
          "پیک ہونے سے پہلے چیٹ میں تبدیلی لکھیں۔ پیک ہونے کے بعد مالک منظوری دے گا۔"
        )
      );
    } else if (q.includes("number") || q.includes("whatsapp") || q.includes("نمبر")) {
      setAnswer(
        t(
          "Enter a valid 11-digit Pakistani mobile number like 03005550192.",
          "11 ہندسوں کا پاکستانی موبائل نمبر درج کریں جیسے 03005550192۔"
        )
      );
    } else {
      setAnswer(
        t(
          "Tap Open Chat to order by Urdu voice, photo, or text — or tap Open Store to pick items with + buttons.",
          "آواز، تصویر یا لکھ کر آرڈر کرنے کے لیے چیٹ کھولیں، یا + بٹن سے خریداری کے لیے اسٹور کھولیں۔"
        )
      );
    }
  };

  return (
    <PageGlide>
      <div style={{ minHeight: "100vh", backgroundColor: "#F8F7F2", color: "#1A241E" }}>
        <header
          style={{
            backgroundColor: "#FFFFFF",
            borderBottom: "1px solid #E5E7E0",
            padding: "12px 20px",
          }}
        >
          <div
            style={{
              maxWidth: 960,
              margin: "0 auto",
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 10,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <Link href="/">
                <Button variant="secondary" icon={<ArrowLeft size={17} />}>
                  {t("Home", "ہوم")}
                </Button>
              </Link>
              <h1 className="k-display" style={{ margin: 0, fontSize: "1.35rem" }}>
                {t("Easy Help Guide", "آسان مدد گائیڈ")}
              </h1>
            </div>
            <LanguageToggle />
          </div>
        </header>

        <main style={{ maxWidth: 960, margin: "0 auto", padding: "24px 18px 60px", display: "grid", gap: 20 }}>
          {/* Visual 4-Card Picker */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12 }}>
            {HELP_TOPICS.map((topic) => {
              const active = topic.id === selectedId;
              return (
                <TapSpring key={topic.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(topic.id)}
                    className="k-touch"
                    style={{
                      width: "100%",
                      textAlign: "start",
                      padding: 16,
                      borderRadius: 18,
                      border: active ? "2.5px solid #1B5E20" : "1.5px solid #E5E7E0",
                      backgroundColor: active ? "#E8F2E8" : "#FFFFFF",
                      cursor: "pointer",
                      display: "grid",
                      gap: 8,
                    }}
                  >
                    {topic.icon}
                    <strong style={{ fontSize: "1.02rem" }}>{t(topic.titleEn, topic.titleUr)}</strong>
                  </button>
                </TapSpring>
              );
            })}
          </div>

          {/* Selected Simple 3-Step Card */}
          <Card style={{ padding: 22, backgroundColor: "#FFFFFF", borderColor: "#E5E7E0" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
              {activeTopic.icon}
              <h2 className="k-display" style={{ margin: 0, fontSize: "1.3rem" }}>
                {t(activeTopic.titleEn, activeTopic.titleUr)}
              </h2>
            </div>
            <div style={{ display: "grid", gap: 10, marginBottom: 16 }}>
              {(t("en", "ur") === "ur" ? activeTopic.stepsUr : activeTopic.stepsEn).map((st, idx) => (
                <div
                  key={idx}
                  style={{
                    padding: "12px 14px",
                    borderRadius: 14,
                    backgroundColor: "#F8F7F2",
                    fontWeight: 700,
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                  }}
                >
                  <CheckCircle2 size={18} color="#1B5E20" />
                  <span>{st}</span>
                </div>
              ))}
            </div>
            <Link href={activeTopic.ctaHref}>
              <Button
                size="lg"
                style={{ backgroundColor: "#1B5E20", borderColor: "#1B5E20", color: "#FFFFFF" }}
              >
                {t(activeTopic.ctaEn, activeTopic.ctaUr)}
              </Button>
            </Link>
          </Card>

          {/* Simple Quick Question Help Bot */}
          <Card style={{ padding: 20, backgroundColor: "#FFFFFF", borderColor: "#E5E7E0", display: "grid", gap: 12 }}>
            <h2 className="k-display" style={{ margin: 0, fontSize: "1.2rem" }}>
              {t("Ask Help Bot", "مدد بوٹ سے پوچھیں")}
            </h2>
            <form onSubmit={handleAsk} style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder={t("Type e.g. Where is my bill?", "لکھیں مثلاً میرا بل کہاں ہے؟")}
                style={{
                  flex: "1 1 220px",
                  minHeight: 48,
                  padding: "10px 14px",
                  borderRadius: 999,
                  border: "1.5px solid #D5DDD6",
                  backgroundColor: "#F8F7F2",
                }}
              />
              <Button
                type="submit"
                icon={<Send size={17} />}
                style={{ backgroundColor: "#1B5E20", borderColor: "#1B5E20", color: "#FFFFFF" }}
              >
                {t("Ask", "پوچھیں")}
              </Button>
            </form>
            {answer ? (
              <div
                style={{
                  padding: 14,
                  borderRadius: 14,
                  backgroundColor: "#E8F2E8",
                  color: "#1B5E20",
                  fontWeight: 700,
                }}
              >
                {answer}
              </div>
            ) : null}

            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              <Link href="/order">
                <Button variant="secondary" icon={<ShoppingBag size={16} />}>
                  {t("Store", "اسٹور")}
                </Button>
              </Link>
              <Link href="/chat">
                <Button variant="secondary" icon={<MessageCircle size={16} />}>
                  {t("Chat", "چیٹ")}
                </Button>
              </Link>
              <Link href="/owner">
                <Button variant="secondary" icon={<Store size={16} />}>
                  {t("Owner", "مالک")}
                </Button>
              </Link>
              <Link href="/owner/exports">
                <Button variant="secondary" icon={<FileDown size={16} />}>
                  {t("Bills", "بل")}
                </Button>
              </Link>
            </div>
          </Card>
        </main>
      </div>
    </PageGlide>
  );
}
