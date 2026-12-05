"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Activity, Cpu, ShieldAlert } from "lucide-react";
import { useKiryana } from "@/lib/kiryana-i18n";
import { kiryanaApi, type TraceRecord } from "@/lib/kiryana-api";
import { OwnerShell } from "@/components/kiryana/OwnerShell";
import { Card, EmptyState, ErrorBanner, Skeleton } from "@/components/kiryana/primitives";

function TraceInner() {
  const searchParams = useSearchParams();
  const { t } = useKiryana();
  const [traces, setTraces] = useState<TraceRecord[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [phoneFilter, setPhoneFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadTraces = useCallback(async () => {
    setLoading(true);
    try {
      const msgParam = searchParams.get("message_id");
      const list = await kiryanaApi.getTrace({
        phone: phoneFilter || undefined,
        message_id: msgParam ? Number(msgParam) : undefined,
        limit: 40,
      });
      setTraces(list);
      if (list.length > 0) setSelectedId(list[0].id);
      setErrorMsg(null);
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [phoneFilter, searchParams]);

  useEffect(() => {
    const id = setTimeout(() => {
      void loadTraces();
    }, 0);
    return () => clearTimeout(id);
  }, [loadTraces]);

  const active = traces.find((tr) => tr.id === selectedId) || traces[0] || null;

  return (
    <OwnerShell
      title={t("AI Pipeline Traceability", "اے آئی پائپ لائن ٹریس")}
      subtitle={t(
        "Real pipeline steps, extracted JSON, risk flags, model names, and API token counts.",
        "پائپ لائن کے مراحل، JSON، خطرات اور حقیقی ٹوکن شمار۔"
      )}
      searchValue={phoneFilter}
      onSearchChange={setPhoneFilter}
    >
      <ErrorBanner message={errorMsg} onRetry={loadTraces} />

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(290px, 1fr))",
          gap: 16,
          marginTop: 14,
        }}
      >
        <Card style={{ display: "grid", gap: 8, alignContent: "start" }}>
          <h2 className="k-display" style={{ margin: 0, fontSize: "1.15rem" }}>
            {t("Processed Messages", "پیغامات")} ({traces.length})
          </h2>

          {loading ? (
            <Skeleton height={180} />
          ) : traces.length === 0 ? (
            <EmptyState
              title={t("No trace logs yet", "ابھی کوئی ٹریس لاگ نہیں")}
              hint={t(
                "Send a text, voice note, or photo in Customer Chat to inspect real pipeline logs here.",
                "کسٹمر چیٹ سے پیغام بھیجیں تاکہ ٹریس یہاں نظر آئے۔"
              )}
            />
          ) : (
            traces.map((tr) => {
              const isSelected = active?.id === tr.id;
              return (
                <button
                  key={tr.id}
                  type="button"
                  onClick={() => setSelectedId(tr.id)}
                  className="k-touch"
                  style={{
                    textAlign: "start",
                    padding: 10,
                    borderRadius: 12,
                    border: isSelected ? "2px solid var(--k-ink)" : "1.5px solid var(--k-border)",
                    backgroundColor: isSelected ? "var(--k-butter-bg)" : "var(--k-bg)",
                    cursor: "pointer",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700, fontSize: "0.86rem" }}>
                    <span>
                      #{tr.message_id} • {tr.phone} ({tr.kind})
                    </span>
                    <span>{tr.total_ms ? `${tr.total_ms} ms` : ""}</span>
                  </div>
                  <div style={{ fontSize: "0.82rem", color: "var(--k-ink-muted)", marginTop: 2 }}>
                    {tr.raw_text || "(media input)"}
                  </div>
                </button>
              );
            })
          )}
        </Card>

        <div>
          {active ? (
            <Card style={{ display: "grid", gap: 14 }}>
              <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 8 }}>
                <div>
                  <h2 className="k-display" style={{ margin: 0, fontSize: "1.2rem" }}>
                    Trace #{active.id} (Msg #{active.message_id})
                  </h2>
                  <div style={{ fontSize: "0.85rem", color: "var(--k-ink-muted)" }}>
                    {t("Language:", "زبان:")} <strong>{active.detected_language || "—"}</strong> •{" "}
                    {t("Total time:", "کل وقت:")} <strong>{active.total_ms ?? "—"} ms</strong> •{" "}
                    {t("Tokens in/out:", "ٹوکنز:")}{" "}
                    <strong>
                      {active.total_tokens_in ?? "null"} / {active.total_tokens_out ?? "null"}
                    </strong>
                  </div>
                </div>
              </div>

              {active.flags?.length ? (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                  {active.flags.map((f, i) => (
                    <span
                      key={i}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 6,
                        padding: "4px 12px",
                        borderRadius: 999,
                        backgroundColor: "var(--k-peach-bg)",
                        color: "var(--k-peach-fg)",
                        fontWeight: 700,
                        fontSize: "0.82rem",
                      }}
                    >
                      <ShieldAlert size={14} />
                      <span>
                        {f.rule} ({f.level}) {f.values ? JSON.stringify(f.values) : ""}
                      </span>
                    </span>
                  ))}
                </div>
              ) : null}

              {active.extracted_json ? (
                <details open>
                  <summary style={{ cursor: "pointer", fontWeight: 700 }}>
                    {t("Extracted Structured JSON", "نکالا گیا JSON")}
                  </summary>
                  <pre
                    className="k-mono"
                    style={{
                      backgroundColor: "var(--k-surface-muted)",
                      padding: 12,
                      borderRadius: 12,
                      fontSize: "0.82rem",
                      overflowX: "auto",
                      marginTop: 8,
                    }}
                  >
                    {JSON.stringify(active.extracted_json, null, 2)}
                  </pre>
                </details>
              ) : null}

              <div>
                <h3 className="k-display" style={{ margin: "0 0 8px", fontSize: "1.05rem" }}>
                  {t("Pipeline Steps", "پائپ لائن مراحل")}
                </h3>
                <div style={{ display: "grid", gap: 8 }}>
                  {active.steps?.map((st, idx) => (
                    <div
                      key={idx}
                      style={{
                        padding: 10,
                        borderRadius: 12,
                        backgroundColor: st.error ? "var(--k-red-bg)" : "var(--k-surface-muted)",
                        border: "1px solid var(--k-border)",
                      }}
                    >
                      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 8 }}>
                        <strong style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                          <Activity size={15} /> {st.step}
                        </strong>
                        <div style={{ display: "flex", gap: 10, fontSize: "0.8rem", color: "var(--k-ink-muted)" }}>
                          {st.model ? (
                            <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                              <Cpu size={13} /> {st.model}
                            </span>
                          ) : null}
                          <span>{st.ms} ms</span>
                          {st.tokens_in !== undefined && st.tokens_in !== null ? (
                            <span>
                              {st.tokens_in} in / {st.tokens_out ?? 0} out
                            </span>
                          ) : null}
                          {st.cache_hit ? <strong>CACHE</strong> : null}
                        </div>
                      </div>
                      {st.error ? (
                        <div style={{ color: "var(--k-red-fg)", fontWeight: 700, marginTop: 4 }}>{st.error}</div>
                      ) : null}
                      {st.output ? (
                        <details style={{ marginTop: 6 }}>
                          <summary style={{ cursor: "pointer", fontSize: "0.8rem", fontWeight: 600 }}>
                            {t("Step output", "تفصیل")}
                          </summary>
                          <pre
                            className="k-mono"
                            style={{
                              fontSize: "0.78rem",
                              overflowX: "auto",
                              backgroundColor: "var(--k-surface)",
                              padding: 8,
                              borderRadius: 8,
                              marginTop: 4,
                            }}
                          >
                            {JSON.stringify(st.output, null, 2)}
                          </pre>
                        </details>
                      ) : null}
                    </div>
                  ))}
                </div>
              </div>
            </Card>
          ) : null}
        </div>
      </div>
    </OwnerShell>
  );
}

export default function OwnerTracePage() {
  return (
    <Suspense fallback={<div style={{ padding: 24 }}>Loading trace...</div>}>
      <TraceInner />
    </Suspense>
  );
}
