/**
 * Typed FastAPI client for the Kiryana Order Agent.
 * All requests go to /api/* (rewritten in next.config.ts to FastAPI localhost:8000).
 * Zero hardcoded demo orders, items, customers, or metrics.
 */

export type OrderStatus = "new" | "needs_clarification" | "packed" | "delivered" | "cancelled";
export type LineChangeKind = "none" | "added" | "changed" | "removed";

export interface ApiErrorBody {
  error?: {
    code?: string;
    message?: string;
    details?: Record<string, unknown>;
  };
  detail?: string;
}

export class ApiRequestError extends Error {
  status: number;
  code: string;
  details?: Record<string, unknown>;

  constructor(status: number, code: string, message: string, details?: Record<string, unknown>) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export interface ReplyOption {
  label: string;
  value?: string;
}

export interface ChatReply {
  text: string;
  kind: "question" | "summary" | "confirmation" | "diff" | "ack" | "error" | "substitute";
  options?: string[];
  substitute?: {
    original_sku: string;
    original_name: string;
    substitute_sku: string;
    substitute_name: string;
    price_diff_rs: number;
    unit_diff_label?: string;
  };
}

export interface OrderLineOut {
  id: number;
  sku: string;
  name_en: string;
  name_ur?: string;
  quantity: number | string;
  unit: string;
  unit_price: number | string;
  line_total: number | string;
  tier_note?: string | null;
  substituted_from?: string | null;
  confidence?: number | null;
  change?: LineChangeKind;
  old_quantity?: number | string | null;
  old_line_total?: number | string | null;
}

export interface OrderOut {
  id: number;
  customer_id?: number;
  customer_name?: string;
  customer_phone?: string;
  customer_type?: "household" | "wholesale" | "new" | string;
  status: OrderStatus;
  reason?: string | null;
  version: number;
  lines: OrderLineOut[];
  subtotal?: number | string | null;
  discount_total?: number | string | null;
  total?: number | string | null;
  credit_used?: number | string | null;
  payment?: "cash" | "credit" | string | null;
  delivery_date?: string | null;
  badges?: string[];
  created_at?: string;
  updated_at?: string;
  whatsapp_confirmation?: string | null;
  diff?: {
    total_delta?: number | string;
    from_version?: number;
    to_version?: number;
    delivery_changed?: string | null;
  } | null;
}

export interface RiskFlag {
  rule: string;
  level: "ask" | "hold" | "route";
  reason?: string;
  values?: Record<string, unknown>;
}

export interface ChatMessageItem {
  id: number;
  direction: "inbound" | "outbound";
  kind: "text" | "audio" | "image" | "system";
  text?: string | null;
  transcript?: string | null;
  media_url?: string | null;
  audio_duration_sec?: number | null;
  extracted_items?: Array<{
    item: string;
    quantity?: number | string | null;
    unit?: string | null;
    brand?: string | null;
    confidence?: number | null;
    sku?: string | null;
    readable?: boolean;
  }>;
  reply?: ChatReply | null;
  order?: OrderOut | null;
  flags?: RiskFlag[];
  trace_id?: number | null;
  created_at: string;
}

export interface SendMessageResult {
  message_id: number;
  trace_id?: number | null;
  transcript?: string | null;
  detected_language?: string | null;
  extracted_items?: ChatMessageItem["extracted_items"];
  replies: ChatReply[];
  order?: OrderOut | null;
  flags?: RiskFlag[];
}

export interface PhoneValidationResponse {
  valid_11_digit: boolean;
  normalized_phone: string;
  has_whatsapp: boolean;
  message_en?: string;
  message_ur?: string;
  customer?: CustomerSummary | null;
}

export interface DecisionOut {
  id: number;
  type: string;
  status: "pending" | "approved" | "rejected" | "corrected" | "replied";
  order_id?: number | null;
  customer_id?: number | null;
  customer_name?: string | null;
  customer_phone?: string | null;
  reason: string;
  values?: Record<string, unknown>;
  message_text?: string | null;
  media_url?: string | null;
  suggested_skus?: Array<{ sku: string; name: string; price?: number | string }>;
  created_at: string;
  resolved_at?: string | null;
}

export interface CustomerSummary {
  id: number;
  phone: string;
  name: string;
  type: "household" | "wholesale" | string;
  preferred_lang?: string;
  credit_limit: number | string;
  current_balance: number | string;
  usual_items?: Array<{ sku: string; name_en: string; name_ur?: string; usual_qty?: number | string; unit?: string }>;
  last_order_summary?: string | null;
  order_count?: number;
}

export interface CustomerDetail extends CustomerSummary {
  past_orders: OrderOut[];
  ledger: Array<{
    id: number;
    order_id?: number | null;
    debit: number | string;
    credit: number | string;
    balance_after: number | string;
    note: string;
    created_at: string;
  }>;
}

export interface ProductItem {
  sku: string;
  name: string;
  name_ur?: string | null;
  aliases?: string[];
  category?: string | null;
  unit: string;
  price: number | string;
  bulk_min?: number | string | null;
  bulk_price?: number | string | null;
  bulk_rule_text?: string | null;
  stock: number | string;
  reorder_level: number | string;
  max_household_qty?: number | string | null;
  active?: boolean;
}

export interface DailySummary {
  orders_today: number;
  sales_today: number | string;
  low_stock_count: number;
  credit_outstanding: number | string;
  pending_decisions: number;
  cash_total?: number | string;
  credit_total?: number | string;
  hourly_sales?: Array<{ label: string; amount: number }>;
  top_items?: Array<{ name: string; share_pct: number; amount: number }>;
}

export interface TraceStep {
  step: string;
  started_at?: string;
  ms: number;
  output?: unknown;
  flags?: RiskFlag[];
  model?: string | null;
  tokens_in?: number | null;
  tokens_out?: number | null;
  audio_seconds?: number | null;
  cache_hit?: boolean;
  error?: string | null;
}

export interface TraceRecord {
  id: number;
  message_id: number;
  phone: string;
  customer_name?: string | null;
  kind: string;
  raw_text?: string | null;
  detected_language?: string | null;
  extracted_json?: unknown;
  flags?: RiskFlag[];
  total_ms?: number;
  total_tokens_in?: number | null;
  total_tokens_out?: number | null;
  created_at: string;
  steps: TraceStep[];
}

export interface ImportResult {
  counts: Record<string, number>;
  warnings: string[];
  errors: Array<{ file?: string; row?: number; column?: string; message: string }>;
}

const API_BASE = "/api";

export function getOwnerToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("kiryana_owner_token");
}

export function setOwnerToken(token: string | null) {
  if (typeof window === "undefined") return;
  if (token) localStorage.setItem("kiryana_owner_token", token);
  else localStorage.removeItem("kiryana_owner_token");
}

async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  const token = getOwnerToken();
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  const isFormData = typeof FormData !== "undefined" && init.body instanceof FormData;
  if (!isFormData && init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);

  try {
    const res = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers,
      signal: controller.signal,
      cache: "no-store",
    });

    const contentType = res.headers.get("content-type") || "";
    if (!res.ok) {
      let body: ApiErrorBody = {};
      if (contentType.includes("application/json")) {
        body = (await res.json().catch(() => ({}))) as ApiErrorBody;
      } else {
        const text = await res.text().catch(() => "");
        body = { detail: text || res.statusText };
      }
      const code = body.error?.code || `HTTP_${res.status}`;
      const message = body.error?.message || body.detail || `Request failed (${res.status})`;
      throw new ApiRequestError(res.status, code, message, body.error?.details);
    }

    if (contentType.includes("application/json")) {
      return (await res.json()) as T;
    }
    return (await res.text()) as unknown as T;
  } catch (err) {
    if (err instanceof ApiRequestError) throw err;
    if ((err as Error).name === "AbortError") {
      throw new ApiRequestError(408, "TIMEOUT", "Server took too long to respond. Please try again.");
    }
    throw new ApiRequestError(
      0,
      "NETWORK_ERROR",
      "Cannot reach FastAPI backend at /api (port 8000). Check that the backend server is running."
    );
  } finally {
    clearTimeout(timer);
  }
}

export const kiryanaApi = {
  health: () => apiFetch<{ db?: string; stt?: string; vision?: string; llm?: string }>("/health"),

  loginOwner: (pin: string) =>
    apiFetch<{ token: string; expires_at?: string }>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ pin }),
    }),

  validatePhone: (phone: string) =>
    apiFetch<PhoneValidationResponse>("/chat/validate-phone", {
      method: "POST",
      body: JSON.stringify({ phone }),
    }),

  getChatHistory: (phone: string, afterId?: number) =>
    apiFetch<{
      messages: ChatMessageItem[];
      customer?: CustomerSummary | null;
      active_order?: OrderOut | null;
    }>(`/chat/${encodeURIComponent(phone)}/messages${afterId ? `?after_id=${afterId}` : ""}`),

  sendChatMessage: (payload: {
    phone: string;
    text?: string;
    audio?: File | Blob;
    audioFilename?: string;
    image?: File;
    clientId?: string;
  }) => {
    const fd = new FormData();
    fd.append("phone", payload.phone);
    if (payload.text) fd.append("text", payload.text);
    if (payload.audio) {
      fd.append("audio", payload.audio, payload.audioFilename || "voice-note.webm");
    }
    if (payload.image) {
      fd.append("image", payload.image, payload.image.name || "list.jpg");
    }
    if (payload.clientId) {
      fd.append("client_id", payload.clientId);
    }
    return apiFetch<SendMessageResult>("/chat/messages", {
      method: "POST",
      body: fd,
    });
  },

  getDecisions: (status = "pending") =>
    apiFetch<DecisionOut[]>(`/decisions?status=${encodeURIComponent(status)}`),

  resolveDecision: (
    id: number,
    body: {
      action: "approve" | "reject" | "correct" | "reply";
      line_id?: number;
      sku?: string;
      quantity?: number;
      unit?: string;
      learn_scope?: "customer" | "global";
      text?: string;
    }
  ) =>
    apiFetch<{ decision: DecisionOut; order?: OrderOut | null; learned?: boolean }>(
      `/decisions/${id}/resolve`,
      {
        method: "POST",
        body: JSON.stringify(body),
      }
    ),

  getOrders: (params?: { status?: string; date?: string }) => {
    const q = new URLSearchParams();
    if (params?.status) q.set("status", params.status);
    if (params?.date) q.set("date", params.date);
    const qs = q.toString();
    return apiFetch<OrderOut[]>(`/orders${qs ? `?${qs}` : ""}`);
  },

  getOrder: (id: number | string) => apiFetch<OrderOut>(`/orders/${id}`),

  updateOrderStatus: (id: number, status: OrderStatus) =>
    apiFetch<OrderOut>(`/orders/${id}/status`, {
      method: "POST",
      body: JSON.stringify({ status }),
    }),

  editOrder: (
    id: number,
    operations: Array<{
      op: "set_qty" | "remove" | "add" | "set_delivery";
      sku?: string;
      target_item?: string;
      qty_milli?: number;
      unit?: string;
      delivery_phrase?: string;
    }>
  ) =>
    apiFetch<OrderOut>(`/orders/${id}/edit`, {
      method: "POST",
      body: JSON.stringify({ operations }),
    }),

  getOrderInvoiceUrl: (id: number, version?: number, lang?: string) => {
    const q = new URLSearchParams();
    if (version !== undefined) q.set("version", String(version));
    if (lang) q.set("lang", lang);
    const qs = q.toString();
    return `${API_BASE}/orders/${id}/invoice.pdf${qs ? `?${qs}` : ""}`;
  },

  getCustomers: (q?: string) =>
    apiFetch<CustomerSummary[]>(`/customers${q ? `?q=${encodeURIComponent(q)}` : ""}`),

  getCustomer: (id: number | string) => apiFetch<CustomerDetail>(`/customers/${id}`),

  getProducts: (lowOnly = false) =>
    apiFetch<ProductItem[]>(`/products${lowOnly ? "?low_only=true" : ""}`),

  patchProduct: (
    sku: string,
    patch: Partial<{
      price: number;
      bulk_min: number;
      bulk_price: number;
      stock: number;
      reorder_level: number;
      max_household_qty: number;
    }>
  ) =>
    apiFetch<ProductItem>(`/products/${encodeURIComponent(sku)}`, {
      method: "PATCH",
      body: JSON.stringify(patch),
    }),

  getDailySummary: (date?: string) =>
    apiFetch<DailySummary>(`/summary/daily${date ? `?date=${encodeURIComponent(date)}` : ""}`),

  getTrace: (params?: { phone?: string; message_id?: number; limit?: number }) => {
    const q = new URLSearchParams();
    if (params?.phone) q.set("phone", params.phone);
    if (params?.message_id) q.set("message_id", String(params.message_id));
    if (params?.limit) q.set("limit", String(params.limit));
    const qs = q.toString();
    return apiFetch<TraceRecord[]>(`/trace${qs ? `?${qs}` : ""}`);
  },

  importData: (files: { catalog?: File; customers?: File; history?: File; dryRun?: boolean }) => {
    const fd = new FormData();
    if (files.catalog) fd.append("catalog", files.catalog);
    if (files.customers) fd.append("customers", files.customers);
    if (files.history) fd.append("history", files.history);
    fd.append("dry_run", String(Boolean(files.dryRun)));
    return apiFetch<ImportResult>("/admin/import", {
      method: "POST",
      body: fd,
    });
  },

  replayMessages: (messagesFile: File, mediaFiles?: File[]) => {
    const fd = new FormData();
    fd.append("messages_file", messagesFile);
    if (mediaFiles) {
      mediaFiles.forEach((f) => fd.append("media", f));
    }
    return apiFetch<{ processed: number; results: unknown[] }>("/admin/replay", {
      method: "POST",
      body: fd,
    });
  },

  resetSeed: (confirm: string) =>
    apiFetch<{ ok: boolean; snapshot_path?: string }>("/admin/reset", {
      method: "POST",
      body: JSON.stringify({ confirm }),
    }),

  getWhatsAppStatus: () =>
    apiFetch<{
      meta_configured: boolean;
      twilio_configured: boolean;
      bot_number?: string | null;
      verify_token_configured: boolean;
      endpoints: { meta_webhook: string; twilio_webhook: string };
    }>("/webhooks/whatsapp/status"),

  exportDownloadUrl: (kind: "stock" | "sales" | "ledger", date?: string) =>
    `${API_BASE}/exports/${kind}.csv${date ? `?date=${encodeURIComponent(date)}` : ""}`,
};
