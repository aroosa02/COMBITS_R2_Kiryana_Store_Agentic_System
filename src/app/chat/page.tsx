"use client";

import React, { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Camera,
  CheckCircle2,
  ExternalLink,
  Home,
  LayoutDashboard,
  Mic,
  Paperclip,
  Phone,
  Send,
  ShoppingBag,
  Square,
  X,
} from "lucide-react";
import { useKiryana, formatRs } from "@/lib/kiryana-i18n";
import { normalizePakistaniPhone, whatsappLink } from "@/lib/phone";
import {
  ApiRequestError,
  kiryanaApi,
  type ChatMessageItem,
  type CustomerSummary,
  type OrderOut,
} from "@/lib/kiryana-api";
import {
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  LanguageToggle,
  Skeleton,
  Toast,
} from "@/components/kiryana/primitives";
import { ChatBubble } from "@/components/kiryana/ChatBubble";

function CustomerChatInner() {
  const searchParams = useSearchParams();
  const { t } = useKiryana();

  const [customers, setCustomers] = useState<CustomerSummary[]>([]);
  const [phoneInput, setPhoneInput] = useState("");
  const [activePhone, setActivePhone] = useState<string | null>(null);
  const [activeCustomer, setActiveCustomer] = useState<CustomerSummary | null>(null);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [validatingPhone, setValidatingPhone] = useState(false);

  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [activeOrder, setActiveOrder] = useState<OrderOut | null>(null);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [sendingState, setSendingState] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const [textInput, setTextInput] = useState("");
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const cancelRecordingRef = useRef(false);

  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const audioFileInputRef = useRef<HTMLInputElement | null>(null);
  const endOfChatRef = useRef<HTMLDivElement | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3200);
  };

  // Load known customers for quick switcher (from backend only)
  useEffect(() => {
    kiryanaApi
      .getCustomers()
      .then((list) => {
        setCustomers(list);
        const qp = searchParams.get("phone");
        if (qp) {
          setPhoneInput(qp);
        } else if (list.length > 0 && !phoneInput) {
          setPhoneInput(list[0].phone);
        }
      })
      .catch(() => {
        const qp = searchParams.get("phone");
        if (qp) setPhoneInput(qp);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadHistory = useCallback(async (phone: string) => {
    setLoadingHistory(true);
    setErrorMsg(null);
    try {
      const data = await kiryanaApi.getChatHistory(phone);
      setMessages(data.messages || []);
      if (data.customer) setActiveCustomer(data.customer);
      setActiveOrder(data.active_order || null);
    } catch (err) {
      if (err instanceof ApiRequestError && err.status === 404) {
        setMessages([]);
        setActiveOrder(null);
      } else {
        setErrorMsg((err as Error).message);
      }
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  const handleSelectOrValidatePhone = async (rawPhone: string) => {
    const check = normalizePakistaniPhone(rawPhone);
    if (!check.valid) {
      setPhoneError(t(check.errorEn || "Invalid 11-digit number", check.errorUr || "غلط نمبر"));
      setActivePhone(null);
      setActiveCustomer(null);
      setMessages([]);
      return;
    }

    setValidatingPhone(true);
    setPhoneError(null);
    setErrorMsg(null);

    try {
      const res = await kiryanaApi.validatePhone(check.normalized);
      if (!res.valid_11_digit) {
        setPhoneError(
          t(
            res.message_en || "Number must be exactly 11 digits (e.g. 03005550192).",
            res.message_ur || "نمبر پورے 11 ہندسوں کا ہونا ضروری ہے۔"
          )
        );
        setActivePhone(null);
        return;
      }
      if (!res.has_whatsapp) {
        setPhoneError(
          t(
            res.message_en ||
            `No WhatsApp account is registered on ${check.display}. Cannot send WhatsApp messages to this number.`,
            res.message_ur ||
            `نمبر ${check.display} پر واٹس ایپ اکاؤنٹ موجود نہیں ہے۔ اس نمبر پر پیغام نہیں بھیجا جا سکتا۔`
          )
        );
        setActivePhone(null);
        return;
      }
      setActivePhone(res.normalized_phone || check.normalized);
      setActiveCustomer(res.customer || null);
      await loadHistory(res.normalized_phone || check.normalized);
    } catch (err) {
      if (err instanceof ApiRequestError && err.status === 404) {
        // Backend may handle validation inside /chat/messages; client already verified 11 digits
        setActivePhone(check.normalized);
        const match = customers.find(
          (c) => normalizePakistaniPhone(c.phone).normalized === check.normalized
        );
        setActiveCustomer(match || null);
        await loadHistory(check.normalized);
      } else if (err instanceof ApiRequestError) {
        setPhoneError(err.message);
        setActivePhone(null);
      } else {
        setErrorMsg((err as Error).message);
      }
    } finally {
      setValidatingPhone(false);
    }
  };

  useEffect(() => {
    endOfChatRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, sendingState]);

  const sendPayload = async (opts: {
    text?: string;
    audio?: File | Blob;
    audioFilename?: string;
    image?: File;
    loadingLabel: string;
    previewKind: ChatMessageItem["kind"];
    previewUrl?: string;
  }) => {
    if (!activePhone) {
      setPhoneError(
        t(
          "Please verify a valid 11-digit WhatsApp number first.",
          "پہلے درست 11 ہندسوں والا واٹس ایپ نمبر تصدیق کریں۔"
        )
      );
      return;
    }

    const clientId =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random()}`;

    const optimisticInbound: ChatMessageItem = {
      id: Date.now(),
      direction: "inbound",
      kind: opts.previewKind,
      text: opts.text || null,
      media_url: opts.previewUrl || null,
      created_at: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, optimisticInbound]);
    setSendingState(opts.loadingLabel);
    setErrorMsg(null);

    try {
      const result = await kiryanaApi.sendChatMessage({
        phone: activePhone,
        text: opts.text,
        audio: opts.audio,
        audioFilename: opts.audioFilename,
        image: opts.image,
        clientId,
      });

      const outboundItems: ChatMessageItem[] = (result.replies || []).map((reply, idx) => ({
        id: Date.now() + idx + 1,
        direction: "outbound",
        kind: "text",
        text: reply.text,
        reply,
        order: idx === (result.replies?.length || 1) - 1 ? result.order || null : null,
        flags: idx === 0 ? result.flags : undefined,
        trace_id: result.trace_id,
        created_at: new Date().toISOString(),
      }));

      setMessages((prev) =>
        prev
          .map((m) =>
            m.id === optimisticInbound.id
              ? {
                ...m,
                id: result.message_id || m.id,
                transcript: result.transcript || m.transcript,
                extracted_items: result.extracted_items || m.extracted_items,
                trace_id: result.trace_id || m.trace_id,
              }
              : m
          )
          .concat(outboundItems)
      );

      if (result.order) {
        setActiveOrder(result.order);
      }
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== optimisticInbound.id));
      if (err instanceof ApiRequestError) {
        if (err.code === "INVALID_PHONE" || err.code === "NO_WHATSAPP") {
          setPhoneError(err.message);
        } else {
          setErrorMsg(err.message);
        }
      } else {
        setErrorMsg((err as Error).message);
      }
    } finally {
      setSendingState(null);
    }
  };

  const handleSendText = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = textInput.trim();
    if (!trimmed) return;
    setTextInput("");
    await sendPayload({
      text: trimmed,
      loadingLabel: t("Understanding your message...", "آپ کا پیغام سمجھا جا رہا ہے..."),
      previewKind: "text",
    });
  };

  const handleQuickReply = async (replyText: string) => {
    await sendPayload({
      text: replyText,
      loadingLabel: t("Updating your order...", "آپ کا آرڈر اپ ڈیٹ ہو رہا ہے..."),
      previewKind: "text",
    });
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const previewUrl = URL.createObjectURL(file);
    await sendPayload({
      image: file,
      loadingLabel: t("Reading your handwritten list...", "آپ کی لکھی فہرست پڑھی جا رہی ہے..."),
      previewKind: "image",
      previewUrl,
    });
  };

  const handleAudioFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const previewUrl = URL.createObjectURL(file);
    await sendPayload({
      audio: file,
      audioFilename: file.name,
      loadingLabel: t("Listening to your voice note...", "آپ کا وائس نوٹ سنا جا رہا ہے..."),
      previewKind: "audio",
      previewUrl,
    });
  };

  const startRecording = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setErrorMsg(
        t(
          "Live microphone not available in this browser. Please upload a voice note file or type your order.",
          "مائیکروفون دستیاب نہیں۔ براہِ کرم آڈیو فائل اپ لوڈ کریں یا ٹائپ کریں۔"
        )
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];
      cancelRecordingRef.current = false;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((tr) => tr.stop());
        if (recordTimerRef.current) clearInterval(recordTimerRef.current);
        setRecording(false);
        setRecordSeconds(0);
        if (cancelRecordingRef.current) return;

        const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || "audio/webm" });
        const previewUrl = URL.createObjectURL(blob);
        await sendPayload({
          audio: blob,
          audioFilename: "voice-note.webm",
          loadingLabel: t("Understanding your voice note...", "آپ کا وائس نوٹ سمجھا جا رہا ہے..."),
          previewKind: "audio",
          previewUrl,
        });
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
      setRecordSeconds(0);
      recordTimerRef.current = setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch {
      setErrorMsg(
        t(
          "Microphone permission denied. You can upload an audio file or type instead.",
          "مائیکروفون کی اجازت نہیں ملی۔ آپ آڈیو فائل اپ لوڈ یا ٹائپ کر سکتے ہیں۔"
        )
      );
    }
  };

  const stopRecording = (cancel = false) => {
    cancelRecordingRef.current = cancel;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
  };

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
        backgroundColor: "#EFEAE2",
        backgroundImage:
          "radial-gradient(rgba(59, 42, 26, 0.05) 1.2px, transparent 1.2px), radial-gradient(rgba(7, 94, 84, 0.04) 1.2px, #EFEAE2 1.2px)",
        backgroundSize: "26px 26px",
        backgroundPosition: "0 0, 13px 13px",
      }}
    >
      <header
        style={{
          backgroundColor: "#075E54",
          color: "#FFFFFF",
          padding: "10px 16px",
          position: "sticky",
          top: 0,
          zIndex: 30,
          boxShadow: "0 2px 8px rgba(0,0,0,0.18)",
        }}
      >
        <div
          style={{
            maxWidth: 960,
            margin: "0 auto",
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 10,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <Link href="/" aria-label={t("Back to home", "ہوم")}>
              <Button variant="secondary" icon={<Home size={17} />}>
                {t("Home", "ہوم")}
              </Button>
            </Link>
            <img
              src="/images/kiryana/owner-avatar.jpg"
              alt={t("Kiryana Dost shop", "کریانہ دوست")}
              width={44}
              height={44}
              style={{ borderRadius: "50%", objectFit: "cover", border: "2px solid #25D366" }}
            />
            <div>
              <h1 className="k-display" style={{ fontSize: "1.16rem", margin: 0, color: "#FFFFFF" }}>
                {t("Kiryana Dost • WhatsApp", "کریانہ دوست • واٹس ایپ")}
              </h1>
              <div style={{ fontSize: "0.78rem", color: "#D9FDD3", display: "flex", alignItems: "center", gap: 6 }}>
                <span style={{ width: 8, height: 8, borderRadius: "50%", backgroundColor: "#25D366" }} />
                {sendingState
                  ? t("typing / processing...", "ٹائپ ہو رہا ہے...")
                  : t("online • replies in seconds", "آن لائن • فوری جواب")}
              </div>
            </div>
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
            <LanguageToggle />
            <Button
              type="button"
              variant="sage"
              icon={<ExternalLink size={16} />}
              style={{ backgroundColor: "#25D366", borderColor: "#25D366", color: "#0B2E19" }}
              onClick={() => {
                const msg =
                  textInput.trim() ||
                  (activeOrder?.whatsapp_confirmation) ||
                  "*My Kiryana List*\n1. 2 kg Sugar\n2. 1.5 dozen Eggs";
                const link = whatsappLink(phoneInput, msg);
                if (!link) {
                  setPhoneError(
                    t("Enter a valid 11-digit mobile number (e.g. 03005550192) to open wa.me.", "درست 11 ہندسوں کا موبائل نمبر درج کریں۔")
                  );
                  return;
                }
                window.open(link, "_blank", "noopener");
              }}
            >
              {t("Real WA (wa.me)", "اصلی واٹس ایپ")}
            </Button>
            <Link href={`/order${activePhone ? `?phone=${encodeURIComponent(activePhone)}` : ""}`}>
              <Button variant="primary" icon={<ShoppingBag size={17} />}>
                {t("Catalog", "اسٹور")}
              </Button>
            </Link>
            <Link href="/owner">
              <Button variant="secondary" icon={<LayoutDashboard size={17} />}>
                {t("Owner", "مالک")}
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <div
        style={{
          flex: 1,
          width: "100%",
          maxWidth: 960,
          margin: "0 auto",
          padding: "14px 14px 124px",
          display: "flex",
          flexDirection: "column",
          gap: 14,
        }}
      >
        {/* Compact Hero Banner */}
        <Card
          tone="butter"
          style={{
            padding: 14,
            display: "grid",
            gridTemplateColumns: "1fr auto",
            alignItems: "center",
            gap: 14,
          }}
        >
          <div>
            <div style={{ fontWeight: 800, fontSize: "0.82rem", color: "var(--k-butter-fg)" }}>
              {t("FAST & EASY GROCERY ORDERS", "تیز اور آسان کریانہ آرڈر")}
            </div>
            <div className="k-display" style={{ fontSize: "1.15rem", marginTop: 2 }}>
              {t(
                "Order in Urdu, Roman Urdu, or English — we confirm every rupee first.",
                "اردو، رومن اردو یا انگریزی میں آرڈر کریں — ہر قیمت کی پہلے تصدیق کی جاتی ہے۔"
              )}
            </div>
          </div>
          <img
            src="/images/kiryana/hero-banner.jpg"
            alt=""
            className="k-animate-float"
            width={132}
            height={74}
            style={{ borderRadius: 14, objectFit: "cover", border: "1.5px solid #F0D88A" }}
          />
        </Card>

        {/* 11-digit WhatsApp Number Picker & Validator */}
        <Card style={{ padding: 14 }}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "flex-end" }}>
            <label style={{ flex: "1 1 220px", fontSize: "0.86rem", fontWeight: 700 }}>
              {t("11-Digit WhatsApp Number (03XXXXXXXXX)", "11 ہندسوں والا واٹس ایپ نمبر (03XXXXXXXXX)")}
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 4 }}>
                <Phone size={18} aria-hidden="true" />
                <input
                  type="tel"
                  inputMode="tel"
                  value={phoneInput}
                  onChange={(e) => {
                    setPhoneInput(e.target.value);
                    setPhoneError(null);
                  }}
                  placeholder="03005550192"
                  style={{
                    width: "100%",
                    minHeight: 48,
                    padding: "8px 14px",
                    borderRadius: 14,
                    border: phoneError ? "2px solid var(--k-red-fg)" : "1.5px solid var(--k-border)",
                    backgroundColor: "var(--k-bg)",
                    fontSize: "1rem",
                    fontWeight: 600,
                  }}
                />
              </div>
            </label>

            {customers.length > 0 ? (
              <label style={{ flex: "1 1 190px", fontSize: "0.86rem", fontWeight: 700 }}>
                {t("Or pick saved customer", "یا محفوظ گاہک چنیں")}
                <select
                  value={phoneInput}
                  onChange={(e) => {
                    setPhoneInput(e.target.value);
                    handleSelectOrValidatePhone(e.target.value);
                  }}
                  style={{
                    width: "100%",
                    minHeight: 48,
                    marginTop: 4,
                    padding: "8px 12px",
                    borderRadius: 14,
                    border: "1.5px solid var(--k-border)",
                    backgroundColor: "var(--k-bg)",
                  }}
                >
                  <option value="">{t("Choose customer...", "گاہک منتخب کریں...")}</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.phone}>
                      {c.name} ({c.phone}) — {c.type}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}

            <Button
              variant="primary"
              loading={validatingPhone}
              onClick={() => handleSelectOrValidatePhone(phoneInput)}
            >
              {t("Start / Verify WA", "واٹس ایپ چیک کریں")}
            </Button>
          </div>

          {phoneError ? (
            <div
              role="alert"
              style={{
                marginTop: 10,
                padding: "10px 14px",
                borderRadius: 12,
                backgroundColor: "var(--k-red-bg)",
                color: "var(--k-red-fg)",
                fontWeight: 700,
                fontSize: "0.9rem",
              }}
            >
              {phoneError}
            </div>
          ) : null}

          {activePhone ? (
            <div
              style={{
                marginTop: 10,
                padding: "8px 12px",
                borderRadius: 12,
                backgroundColor: "var(--k-sage-bg)",
                color: "var(--k-sage-fg)",
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 8,
                fontSize: "0.88rem",
                fontWeight: 700,
              }}
            >
              <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                <CheckCircle2 size={16} aria-hidden="true" />
                {activeCustomer
                  ? `${activeCustomer.name} (${activeCustomer.type}) • ${activePhone}`
                  : t(`Verified WhatsApp: ${activePhone} (New Number)`, `تصدیق شدہ واٹس ایپ: ${activePhone} (نیا نمبر)`)}
              </span>
              {activeCustomer ? (
                <span className="k-money">
                  {t("Khata:", "کھاتہ:")} {formatRs(activeCustomer.current_balance)} /{" "}
                  {formatRs(activeCustomer.credit_limit)}
                </span>
              ) : null}
            </div>
          ) : null}
        </Card>

        <ErrorBanner
          message={errorMsg}
          onRetry={activePhone ? () => loadHistory(activePhone) : undefined}
        />

        {/* Chat Thread */}
        <div aria-live="polite" style={{ flex: 1 }}>
          {loadingHistory ? (
            <div style={{ display: "grid", gap: 12 }}>
              <Skeleton height={84} />
              <Skeleton height={110} />
            </div>
          ) : messages.length === 0 ? (
            <EmptyState
              imageSrc="/images/kiryana/empty-chat.jpg"
              title={
                activePhone
                  ? t("No messages yet for this number", "اس نمبر پر ابھی کوئی پیغام نہیں")
                  : t("Verify an 11-digit WhatsApp number to start", "شروع کرنے کے لیے 11 ہندسوں کا واٹس ایپ نمبر چیک کریں")
              }
              hint={t(
                "Type an order, record or upload a voice note, or upload a handwritten grocery list photo below.",
                "نیچے پیغام لکھیں، وائس نوٹ ریکارڈ یا اپ لوڈ کریں، یا لکھی ہوئی فہرست کی تصویر بھیجیں۔"
              )}
              action={
                !activePhone && phoneInput ? (
                  <Button onClick={() => handleSelectOrValidatePhone(phoneInput)}>
                    {t("Verify Number Now", "نمبر کی تصدیق کریں")}
                  </Button>
                ) : undefined
              }
            />
          ) : (
            messages.map((m) => (
              <ChatBubble
                key={m.id}
                msg={m}
                busy={Boolean(sendingState)}
                onQuickReply={handleQuickReply}
                onCopyWhatsApp={(txt) => {
                  navigator.clipboard?.writeText(txt);
                  showToast(t("WhatsApp confirmation copied!", "واٹس ایپ رسید کاپی ہو گئی!"));
                }}
              />
            ))
          )}

          {sendingState ? (
            <div
              className="k-animate-enter"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 10,
                padding: "10px 16px",
                borderRadius: 18,
                backgroundColor: "var(--k-butter-bg)",
                color: "var(--k-butter-fg)",
                fontWeight: 700,
                marginBottom: 12,
              }}
            >
              <span
                className="k-animate-pulse"
                style={{ width: 10, height: 10, borderRadius: "50%", backgroundColor: "currentColor" }}
              />
              <span>{sendingState}</span>
            </div>
          ) : null}
          <div ref={endOfChatRef} />
        </div>
      </div>

      {/* WhatsApp-style Bottom Sticky Composer */}
      <div
        style={{
          position: "fixed",
          bottom: 0,
          left: 0,
          right: 0,
          zIndex: 40,
          backgroundColor: "#F0F2F5",
          borderTop: "1px solid #D1D7DB",
          padding: "10px 12px",
          boxShadow: "0 -4px 16px rgba(11, 20, 26, 0.08)",
        }}
      >
        <div style={{ maxWidth: 960, margin: "0 auto" }}>
          <input
            ref={imageInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={handleImageUpload}
            hidden
          />
          <input
            ref={audioFileInputRef}
            type="file"
            accept="audio/*,.ogg,.opus,.m4a,.mp3,.wav,.webm"
            onChange={handleAudioFileUpload}
            hidden
          />

          {recording ? (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 10,
                padding: "6px 8px",
                borderRadius: 18,
                backgroundColor: "var(--k-peach-bg)",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 10, fontWeight: 700, color: "var(--k-peach-fg)" }}>
                <div style={{ display: "flex", gap: 3, alignItems: "center", height: 22 }} aria-hidden="true">
                  {[0, 1, 2, 3].map((i) => (
                    <span
                      key={i}
                      className="k-wave-bar"
                      style={{
                        width: 4,
                        height: 20,
                        borderRadius: 4,
                        backgroundColor: "var(--k-peach-fg)",
                        animationDelay: `${i * 0.15}s`,
                      }}
                    />
                  ))}
                </div>
                <span>
                  {t(`Recording voice note... ${recordSeconds}s`, `ریکارڈنگ جاری ہے... ${recordSeconds}s`)}
                </span>
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <Button variant="secondary" icon={<X size={17} />} onClick={() => stopRecording(true)}>
                  {t("Cancel", "منسوخ")}
                </Button>
                <Button variant="primary" icon={<Square size={17} />} onClick={() => stopRecording(false)}>
                  {t("Send Voice", "وائس بھیجیں")}
                </Button>
              </div>
            </div>
          ) : (
            <form
              onSubmit={handleSendText}
              style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}
            >
              <Button
                type="button"
                variant="secondary"
                disabled={Boolean(sendingState) || !activePhone}
                icon={<Camera size={19} />}
                onClick={() => imageInputRef.current?.click()}
                aria-label={t("Upload handwritten list photo", "فہرست کی تصویر اپ لوڈ کریں")}
              >
                {t("Photo", "تصویر")}
              </Button>

              <Button
                type="button"
                variant="secondary"
                disabled={Boolean(sendingState) || !activePhone}
                icon={<Paperclip size={18} />}
                onClick={() => audioFileInputRef.current?.click()}
                aria-label={t("Upload audio file", "آڈیو فائل اپ لوڈ کریں")}
              >
                {t("Audio File", "آڈیو")}
              </Button>

              <Button
                type="button"
                variant="peach"
                disabled={Boolean(sendingState) || !activePhone}
                icon={<Mic size={19} />}
                onClick={startRecording}
                aria-label={t("Record voice note", "وائس نوٹ ریکارڈ کریں")}
              >
                {t("Mic", "مائیک")}
              </Button>

              <label style={{ flex: "1 1 200px" }}>
                <span className="sr-only">{t("Type your order message", "آرڈر لکھیں")}</span>
                <input
                  type="text"
                  value={textInput}
                  disabled={Boolean(sendingState) || !activePhone}
                  onChange={(e) => setTextInput(e.target.value)}
                  placeholder={
                    activePhone
                      ? t("Type order (e.g. 2 kg chawal, dedh dozen anday)...", "آرڈر لکھیں...")
                      : t("Verify 11-digit number above first", "اوپر 11 ہندسوں کا نمبر چیک کریں")
                  }
                  style={{
                    width: "100%",
                    minHeight: 48,
                    padding: "10px 14px",
                    borderRadius: "var(--k-radius-pill)",
                    border: "1.5px solid var(--k-border)",
                    backgroundColor: "var(--k-bg)",
                    fontSize: "1rem",
                  }}
                />
              </label>

              <Button
                type="submit"
                variant="primary"
                disabled={Boolean(sendingState) || !activePhone || !textInput.trim()}
                icon={<Send size={18} />}
                style={{
                  backgroundColor: "#00A884",
                  borderColor: "#00A884",
                  color: "#FFFFFF",
                }}
              >
                {t("Send", "بھیجیں")}
              </Button>
            </form>
          )}
        </div>
      </div>

      <Toast message={toastMsg} onClose={() => setToastMsg(null)} />
      {activeOrder ? null : null}
    </div>
  );
}

export default function CustomerChatPage() {
  return (
    <Suspense fallback={<div style={{ padding: 24 }}>Loading chat...</div>}>
      <CustomerChatInner />
    </Suspense>
  );
}
