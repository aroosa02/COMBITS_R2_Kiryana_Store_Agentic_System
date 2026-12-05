"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Play, RotateCcw, Save, Upload } from "lucide-react";
import { formatRs, useKiryana } from "@/lib/kiryana-i18n";
import { kiryanaApi, type ImportResult, type ProductItem } from "@/lib/kiryana-api";
import { OwnerShell } from "@/components/kiryana/OwnerShell";
import {
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Skeleton,
  StatusBadge,
  Toast,
} from "@/components/kiryana/primitives";

export default function OwnerStockAndImportPage() {
  const { t } = useKiryana();
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [edits, setEdits] = useState<Record<string, { stock: string; price: string }>>({});
  const [loading, setLoading] = useState(true);
  const [savingSku, setSavingSku] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Import & Replay state
  const [catalogFile, setCatalogFile] = useState<File | undefined>();
  const [customersFile, setCustomersFile] = useState<File | undefined>();
  const [historyFile, setHistoryFile] = useState<File | undefined>();
  const [importRes, setImportRes] = useState<ImportResult | null>(null);
  const [importing, setImporting] = useState(false);

  const [replayFile, setReplayFile] = useState<File | undefined>();
  const [replayStatus, setReplayStatus] = useState<string | null>(null);
  const [resetText, setResetText] = useState("");

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3200);
  };

  const loadProducts = useCallback(async () => {
    setLoading(true);
    try {
      const list = await kiryanaApi.getProducts(false);
      setProducts(list);
      const map: Record<string, { stock: string; price: string }> = {};
      list.forEach((p) => {
        map[p.sku] = { stock: String(p.stock), price: String(p.price) };
      });
      setEdits(map);
      setErrorMsg(null);
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const id = setTimeout(() => {
      void loadProducts();
    }, 0);
    return () => clearTimeout(id);
  }, [loadProducts]);

  const handleSaveRow = async (sku: string) => {
    const val = edits[sku];
    if (!val) return;
    setSavingSku(sku);
    try {
      await kiryanaApi.patchProduct(sku, {
        stock: Number(val.stock),
        price: Number(val.price),
      });
      showToast(t(`Saved ${sku}`, `${sku} محفوظ ہو گیا`));
      await loadProducts();
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setSavingSku(null);
    }
  };

  const handleImport = async (dryRun: boolean) => {
    if (!catalogFile && !customersFile && !historyFile) return;
    setImporting(true);
    setErrorMsg(null);
    try {
      const res = await kiryanaApi.importData({
        catalog: catalogFile,
        customers: customersFile,
        history: historyFile,
        dryRun,
      });
      setImportRes(res);
      if (!dryRun && res.errors.length === 0) {
        showToast(t("New data applied cleanly!", "نیا ڈیٹا کامیابی سے شامل ہو گیا!"));
        await loadProducts();
      }
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setImporting(false);
    }
  };

  const handleReplay = async () => {
    if (!replayFile) return;
    setImporting(true);
    try {
      const res = await kiryanaApi.replayMessages(replayFile);
      setReplayStatus(t(`Processed ${res.processed} test messages`, `${res.processed} پیغامات چلائے گئے`));
      showToast(t("Replay finished!", "ری پلے مکمل!"));
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setImporting(false);
    }
  };

  const handleReset = async () => {
    if (resetText.trim() !== "RESET") return;
    try {
      await kiryanaApi.resetSeed("RESET");
      setResetText("");
      showToast(t("Seed data restored!", "ابتدائی ڈیٹا بحال ہو گیا!"));
      await loadProducts();
    } catch (err) {
      setErrorMsg((err as Error).message);
    }
  };

  return (
    <OwnerShell
      title={t("Live Stock, Prices & Data Import", "اسٹاک، قیمتیں اور ڈیٹا امپورٹ")}
      subtitle={t(
        "Adjust prices/stock live or load unseen catalog and customer CSV/JSON files.",
        "قیمتیں اور اسٹاک بدلیں یا نئی فائلیں امپورٹ کریں۔"
      )}
    >
      <ErrorBanner message={errorMsg} onRetry={loadProducts} />

      <div style={{ display: "grid", gap: 18, marginTop: 14 }}>
        {/* Live Stock Table / Cards */}
        <Card>
          <h2 className="k-display" style={{ margin: "0 0 12px" }}>
            {t("Inventory", "اسٹاک فہرست")} ({products.length})
          </h2>

          {loading ? (
            <Skeleton height={180} />
          ) : products.length === 0 ? (
            <EmptyState
              title={t("No products loaded", "کوئی آئٹم لوڈ نہیں")}
              hint={t("Upload a catalog CSV or JSON below to populate stock.", "نیچے کیٹلاگ فائل اپ لوڈ کریں۔")}
            />
          ) : (
            <div style={{ display: "grid", gap: 10 }}>
              {products.map((p) => {
                const isOut = Number(p.stock) <= 0;
                const isLow = !isOut && Number(p.stock) <= Number(p.reorder_level);
                const edit = edits[p.sku] || { stock: String(p.stock), price: String(p.price) };
                return (
                  <div
                    key={p.sku}
                    style={{
                      padding: 12,
                      borderRadius: 16,
                      backgroundColor: isOut
                        ? "var(--k-red-bg)"
                        : isLow
                          ? "var(--k-butter-bg)"
                          : "var(--k-surface-muted)",
                      display: "grid",
                      gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
                      gap: 10,
                      alignItems: "center",
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 800 }}>
                        {p.name} <span style={{ color: "var(--k-ink-muted)" }}>({p.sku})</span>
                      </div>
                      <div style={{ fontSize: "0.82rem", color: "var(--k-ink-muted)" }}>
                        {p.bulk_rule_text || (p.bulk_min ? `${p.bulk_min}+ ${p.unit}: ${formatRs(p.bulk_price)}` : "Standard")}
                      </div>
                      <div style={{ marginTop: 4 }}>
                        <StatusBadge status={isOut ? "out_of_stock" : isLow ? "low_stock" : "new"} />
                      </div>
                    </div>

                    <label style={{ fontSize: "0.82rem", fontWeight: 700 }}>
                      {t(`Price (Rs / ${p.unit})`, `قیمت (روپے / ${p.unit})`)}
                      <input
                        type="number"
                        inputMode="decimal"
                        value={edit.price}
                        onChange={(e) =>
                          setEdits((prev) => ({ ...prev, [p.sku]: { ...edit, price: e.target.value } }))
                        }
                        style={{
                          width: "100%",
                          minHeight: 48,
                          marginTop: 4,
                          padding: "6px 10px",
                          borderRadius: 12,
                          border: "1.5px solid var(--k-border)",
                          backgroundColor: "var(--k-surface)",
                        }}
                      />
                    </label>

                    <label style={{ fontSize: "0.82rem", fontWeight: 700 }}>
                      {t(`Stock (${p.unit})`, `اسٹاک (${p.unit})`)}
                      <input
                        type="number"
                        inputMode="decimal"
                        value={edit.stock}
                        onChange={(e) =>
                          setEdits((prev) => ({ ...prev, [p.sku]: { ...edit, stock: e.target.value } }))
                        }
                        style={{
                          width: "100%",
                          minHeight: 48,
                          marginTop: 4,
                          padding: "6px 10px",
                          borderRadius: 12,
                          border: "1.5px solid var(--k-border)",
                          backgroundColor: "var(--k-surface)",
                        }}
                      />
                    </label>

                    <Button
                      variant="primary"
                      loading={savingSku === p.sku}
                      icon={<Save size={17} />}
                      onClick={() => handleSaveRow(p.sku)}
                    >
                      {t("Save", "محفوظ")}
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        {/* Judge Data Importer & Message Replay */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))",
            gap: 16,
          }}
        >
          <Card>
            <h2 className="k-display" style={{ margin: "0 0 10px" }}>
              {t("Import Catalog / Customers / History", "نیا ڈیٹا امپورٹ کریں")}
            </h2>
            <div style={{ display: "grid", gap: 10 }}>
              <label style={{ fontSize: "0.86rem", fontWeight: 700 }}>
                {t("Catalog & Stock (CSV/JSON)", "کیٹلاگ اور اسٹاک")}
                <input
                  type="file"
                  accept=".csv,.json"
                  onChange={(e) => setCatalogFile(e.target.files?.[0])}
                  style={{ display: "block", marginTop: 4 }}
                />
              </label>
              <label style={{ fontSize: "0.86rem", fontWeight: 700 }}>
                {t("Customers (CSV/JSON)", "گاہک")}
                <input
                  type="file"
                  accept=".csv,.json"
                  onChange={(e) => setCustomersFile(e.target.files?.[0])}
                  style={{ display: "block", marginTop: 4 }}
                />
              </label>
              <label style={{ fontSize: "0.86rem", fontWeight: 700 }}>
                {t("Past Orders History (JSON/CSV)", "پچھلے آرڈرز")}
                <input
                  type="file"
                  accept=".csv,.json"
                  onChange={(e) => setHistoryFile(e.target.files?.[0])}
                  style={{ display: "block", marginTop: 4 }}
                />
              </label>

              <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 6 }}>
                <Button variant="secondary" loading={importing} onClick={() => handleImport(true)}>
                  {t("Preview (Dry Run)", "پہلے چیک کریں")}
                </Button>
                <Button
                  variant="primary"
                  loading={importing}
                  icon={<Upload size={17} />}
                  onClick={() => handleImport(false)}
                >
                  {t("Apply Import", "اپ لوڈ لاگو کریں")}
                </Button>
              </div>

              {importRes ? (
                <div
                  style={{
                    marginTop: 8,
                    padding: 10,
                    borderRadius: 12,
                    backgroundColor: importRes.errors.length ? "var(--k-red-bg)" : "var(--k-sage-bg)",
                    fontSize: "0.85rem",
                  }}
                >
                  <div>
                    <strong>{t("Counts:", "تعداد:")}</strong> {JSON.stringify(importRes.counts)}
                  </div>
                  {importRes.errors.map((er, i) => (
                    <div key={i} style={{ color: "var(--k-red-fg)", fontWeight: 700 }}>
                      Row {er.row}: {er.column} — {er.message}
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          </Card>

          <Card>
            <h2 className="k-display" style={{ margin: "0 0 10px" }}>
              {t("Message Stream Replay & Reset", "پیغامات ری پلے اور ری سیٹ")}
            </h2>
            <div style={{ display: "grid", gap: 12 }}>
              <label style={{ fontSize: "0.86rem", fontWeight: 700 }}>
                {t("Upload unseen message batch (JSON/CSV)", "ٹیسٹ پیغامات کی فائل")}
                <input
                  type="file"
                  accept=".csv,.json"
                  onChange={(e) => setReplayFile(e.target.files?.[0])}
                  style={{ display: "block", marginTop: 4 }}
                />
              </label>
              <Button
                variant="sage"
                disabled={!replayFile}
                loading={importing}
                icon={<Play size={17} />}
                onClick={handleReplay}
              >
                {t("Run Message Replay", "پیغامات چلائیں")}
              </Button>
              {replayStatus ? <strong>{replayStatus}</strong> : null}

              <hr style={{ border: "none", borderTop: "1.5px dashed var(--k-border)" }} />

              <label style={{ fontSize: "0.86rem", fontWeight: 700 }}>
                {t('Type "RESET" to restore initial seed data', 'ابتدائی ڈیٹا بحال کرنے کے لیے "RESET" لکھیں')}
                <input
                  type="text"
                  value={resetText}
                  onChange={(e) => setResetText(e.target.value)}
                  placeholder="RESET"
                  style={{
                    width: "100%",
                    minHeight: 48,
                    marginTop: 4,
                    padding: "8px 12px",
                    borderRadius: 12,
                    border: "1.5px solid var(--k-border)",
                  }}
                />
              </label>
              <Button
                variant="danger"
                disabled={resetText.trim() !== "RESET"}
                icon={<RotateCcw size={17} />}
                onClick={handleReset}
              >
                {t("Reset to Seed Data", "ڈیٹا ری سیٹ کریں")}
              </Button>
            </div>
          </Card>
        </div>
      </div>

      <Toast message={toastMsg} onClose={() => setToastMsg(null)} />
    </OwnerShell>
  );
}
