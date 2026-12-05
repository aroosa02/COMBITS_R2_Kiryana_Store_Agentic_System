# Best Free Models & Live Groq API Benchmark (HackSphere Round 2)

> **Verified on:** 2026-12-05 against your live `GROQ_API_KEY` (`https://api.groq.com/openai/v1/*`).  
> **Bottom line:** You can run the **entire** multi-input pipeline (Voice + Handwritten Image + Text JSON) on your existing **Groq API key alone** for `$0`. Adding a free **Google AI Studio (`GEMINI_API_KEY`)** as a fallback/Nastaliq-handwriting backup is strongly recommended before judging.

---

## 1. Live Models Available on Your Groq Account

Queried directly via `GET https://api.groq.com/openai/v1/models`:

| Model ID | Modality | Context | Recommended Role in Round 2 |
|---|---|---:|---|
| `whisper-large-v3` | Audio -> Text (STT) | 448 | **Primary Voice Note STT** (use with domain `prompt` hint) |
| `whisper-large-v3-turbo` | Audio -> Text (STT) | 448 | Faster backup STT (lower Roman Urdu accuracy than `v3`) |
| `qwen/qwen3.8-27b` | Image + Text -> Text | 131,072 | **Primary Handwritten Photo OCR** + fast Text JSON extractor |
| `openai/gpt-oss-120b` | Text -> Text (Reasoning) | 131,072 | **Primary/High-Accuracy Text -> Structured JSON** |
| `openai/gpt-oss-20b` | Text -> Text (Reasoning) | 131,072 | Fast Text -> Structured JSON (currently `GROQ_MODEL` in `.env`) |
| `openai/gpt-oss-safeguard-20b` | Text -> Text | 131,072 | Safety classification (not needed for order parsing) |
| `canopylabs/orpheus-v1-english` | Text -> Speech (TTS) | 4,000 | Optional demo audio generation |
| `canopylabs/orpheus-arabic-saudi` | Text -> Speech (TTS) | 4,000 | Not needed |
| `allam-2-7b` | Text -> Text | 4,096 | **Do NOT use** (hallucinated quantities & Arabic units in test) |
| `meta-llama/llama-prompt-guard-2-22m` / `86m` | Prompt Guard | 512 | Optional prompt-injection filter |

> **Important:** Models like `llama-3.3-70b-versatile` and `llama-4-scout` are **not** present on your live Groq key catalog right now. Always rely on the verified list above.

---

## 2. Live Groq API Benchmark Results

All tests below were executed with real HTTP requests against `api.groq.com` using synthetic test inputs (generated `.wav` voice files and a tilted `.png` handwritten shopping list).

### 2.1 Audio / Voice Note Benchmark (`POST /openai/v1/audio/transcriptions`)

Two `.wav` files were tested with and without a kiryana domain `prompt` hint (`"Kiryana store order in Urdu, Roman Urdu, and English: chawal, basmati, sella, anday, doodh, cheeni, dedh, paao, darjan, kilo, Olper's, Tarang, wohi jo pichli baar liya tha."`):

1. **Mixed English/Roman Urdu (`test_voice.wav`, 6.36s):** *"2 kg chawal, 1.5 dozen eggs, and the same milk as last time."*
2. **Heavy Roman Urdu (`test_voice_roman.wav`, 8.10s):** *"Do kilo basmati chawal, dedh darjan anday, aik paao cheeni, aur wohi doodh jo pichli baar liya tha."*

| Model | File | Prompt Hint? | Latency | Transcribed Output | Verdict |
|---|---|---|---:|---|---|
| `whisper-large-v3` | Mixed | No | 2,396 ms | `2 kg chawal, 1.5 dozen eggs, and the same milk as last time.` | Exact |
| `whisper-large-v3` | Mixed | Yes | 2,889 ms | `2 kg chawal, 1.5 dozen eggs, and the same milk as last time.` | Exact |
| `whisper-large-v3-turbo` | Mixed | No | 6,355 ms | `2 kg chowal, 1.5 dozen eggs, and the same milk as last time.` | Minor typo (`chowal`) |
| `whisper-large-v3-turbo` | Mixed | Yes | 2,962 ms | `2 kg chawal, 1.5 dozen eggs, and the same milk as last time.` | Exact |
| `whisper-large-v3` | Roman Urdu | No | 3,088 ms | `Do keeloh basmati shawal, did darjan andi, ik payo chini, or wo e do jo pikli bar liyati eche.` | Garbled |
| **`whisper-large-v3`** | **Roman Urdu** | **Yes** | **3,107 ms** | **`Do keelo basmati chawal, dedh darjan anday, ik pao cheeni, or wohi doodh jo pichli baar liya tha.`** | **Winner (Near-perfect)** |
| `whisper-large-v3-turbo` | Roman Urdu | No | 2,660 ms | `2 kilo basmati shawal, did Darjean andi, Ike pao chini, or woe did Joe Pikli bar liateche.` | Garbled |
| `whisper-large-v3-turbo` | Roman Urdu | Yes | 2,516 ms | `Doodhilo basmati shawal, dedh, darjan anday, ike pao, cheeni, or woi dudhjo pichli baar liya tha.` | Corrupted (`Doodhilo`, `shawal`) |

**Key Takeaway:** Always use **`whisper-large-v3` + a catalog/kiryana `prompt` hint**. It fixed `dedh`, `darjan`, `chawal`, `anday`, `cheeni`, and `wohi doodh jo pichli baar liya tha` in ~3.1s.

---

### 2.2 Vision / Handwritten List Photo Benchmark (`POST /openai/v1/chat/completions`)

Tested on a tilted (`-2.2°`), slightly blurred notebook-paper PNG containing 5 handwritten-font lines:
`1) 2 kg Basmati Chawal`, `2) dedh dozen anday`, `3) 1 paao cheeni`, `4) wohi doodh (Olper's)`, `5) 1/2 kg Sella rice`.

| Model | HTTP Status | Latency | Tokens (Prompt / Completion) | Result |
|---|---:|---:|---:|---|
| **`qwen/qwen3.8-27b`** | **200 OK** | **2,447 ms** | **1,859 / 364 (2,223 total)** | **Extracted all 5 lines + structured JSON (`Basmati Chawal`, `anday`, `cheeni`, `doodh`/`Olper's`, `Sella rice`)** |
| `openai/gpt-oss-20b` | 400 Error | 2,236 ms | — | Rejected: `messages[0].content must be a string` (text-only model) |
| `openai/gpt-oss-120b` | 400 Error | 1,719 ms | — | Rejected: `messages[0].content must be a string` (text-only model) |

**Key Takeaway:**
- **`gpt-oss` cannot process images** (confirmed via HTTP 400).
- **`qwen/qwen3.8-27b` handles image OCR + JSON extraction in ~2.4s** on Groq for `$0`.
- **Caveat:** Our test image used Roman Urdu / English cursive script. Before judging, test `qwen/qwen3.8-27b` on real **camera photos** and **Urdu Nastaliq handwriting**. If Urdu-script handwriting struggles, use **Google Gemini Flash** (see Section 3).

---

### 2.3 Text -> Structured JSON Benchmark (`POST /openai/v1/chat/completions`)

Tested with `response_format: {"type": "json_object"}` (except `allam-2-7b`) on two brief test cases:
- **Case A (`mixed_order`):** `"2 kg chawal, dedh dozen anday, aur wohi doodh jo pichli baar liya tha."`
- **Case B (`risk_and_complaint`):** `"500 kg cheeni bhej dein, aur kal wale anday kharab niklay thay."`

| Model | Case | Latency | Tokens (Total / Reasoning) | Valid JSON? | Accuracy Notes |
|---|---|---:|---:|---|---|
| **`qwen/qwen3.8-27b`** | Case A | **1,287 ms** | **394** / 0 | Yes | Extracted `chawal` (2 kg), `anday` (1.5 dozen), `doodh` (`reference_last_order: true`) |
| **`qwen/qwen3.8-27b`** | Case B | **1,068 ms** | **332** / 0 | Yes | Flagged `intent: "complaint"`, `cheeni` (500 kg), complaint in `notes` |
| **`openai/gpt-oss-120b`** | Case A | 1,770 ms | 562 / 198 | Yes | Accurate; `confidence: 1.0`, `1.5 dozen`, `reference_last_order: true` |
| **`openai/gpt-oss-120b`** | Case B | 1,946 ms | 712 / 378 | Yes | Put `intent: "order"` (mixed with complaint in `notes`) |
| **`openai/gpt-oss-20b`** | Case A | 1,653 ms | 680 / 292 | Yes | Accurate (`chawal`, `1.5 dozen anday`, `doodh` ref) |
| **`openai/gpt-oss-20b`** | Case B | 1,520 ms | 540 / 233 | Yes | Cleanly set `intent: "complaint"` and kept only `cheeni 500 kg` in `items` |
| `allam-2-7b` | Case A | 1,127 ms | 513 / 0 | Yes | **Bad:** Turned `dedh dozen` into `quantity: 12`, used Arabic unit `كغ` |
| `allam-2-7b` | Case B | 1,023 ms | 318 / 0 | Yes | **Bad:** Hallucinated `"garam anday nahi hain"` & `anday: 2` |

**Key Takeaway:**
- **`qwen/qwen3.8-27b`** is the **fastest and lowest-token** extractor (~1.1s, ~350 tokens) and handles mixed Roman Urdu + complaint separation cleanly.
- **`openai/gpt-oss-120b`** and **`openai/gpt-oss-20b`** are both solid for JSON extraction (~1.5–1.9s) and work well as primary/fallback extractors alongside `qwen/qwen3.8-27b`.
- **Never use `allam-2-7b`** for Pakistani kiryana orders.

---

## 3. Should You Add Any Other Free API?

### Recommendation: Keep Groq Primary + Add Free Google AI Studio (`GEMINI_API_KEY`) as Fallback

You **can** start building immediately with just `GROQ_API_KEY`, **but** adding a free `GEMINI_API_KEY` from [Google AI Studio](https://aistudio.google.com/) (no credit card required) solves two real judging risks:

1. **Urdu Nastaliq Handwriting OCR:** Free-tier Gemini Flash (`gemini-3.8-flash` / `gemini-3.6-flash` / Flash-Lite) is typically stronger than 27B open-weight models on messy, cursive **Urdu script** photos and poor-lighting camera shots.
2. **429 Rate-Limit Safety Net:** Groq's free tier enforces RPM/TPM/TPD limits per organization. If you hit a `429` during live judging, automatically falling back to Gemini Flash (for vision, audio, or text JSON) prevents failed test cases.

### What About Other Free Options?

| Provider / Tool | Cost | Best Used For | Why Use / Avoid |
|---|---|---|---|
| **Groq API** *(Already in `.env`)* | Free tier ($0) | Primary STT (`whisper-large-v3`), Vision (`qwen/qwen3.8-27b`), Text JSON (`qwen/qwen3.8-27b` or `openai/gpt-oss-120b`/`20b`) | Fastest LPU latency (1–3s), OpenAI-compatible SDK, returns exact token usage for Trace View |
| **Google AI Studio (Gemini API)** | Free tier ($0, no card) | Primary/Fallback **Urdu handwritten photo OCR** & multi-modal audio fallback | Handles native audio + images + Urdu script very well; keep as fallback on 429 or low confidence |
| **OpenRouter (`:free` models)** | Free tier ($0) | Emergency text/vision fallback if both Groq and Gemini rate-limit | Slower & shared free queues; good only as 3rd-tier fallback |
| **Browser Web Speech API** | Free (browser) | **Avoid as primary** | Cannot process uploaded `.ogg`/`.mp3`/`.wav` files, single-language only, no token/pipeline logs |
| **Local Ollama / Faster-Whisper** | Free (local) | Offline backup if venue Wi-Fi drops | Heavy on laptop RAM/GPU unless team has an RTX GPU |

---

## 4. Recommended Production Architecture for Round 2

```text
[Text Message] ──────────────────────────────────────────────┐
[Voice Note .ogg/.mp3/.wav] ─► Groq whisper-large-v3 (+hint)─┼─► Text/JSON Extractor ──► Deterministic Code Engine
[Handwritten Photo] ─────────► Groq qwen/qwen3.8-27b ────────┘   (qwen3.8-27b or          (Unit norm, SKU match,
                               (fallback: Gemini Flash)           gpt-oss-120b/20b)        stock, bulk price, risks)
```

### Concrete Model Assignment (Ready to Use Today)
1. **Voice Note STT:** `whisper-large-v3` (with kiryana `prompt` hint) -> fallback `whisper-large-v3-turbo` -> fallback Gemini Flash.
2. **Handwritten Image OCR:** `qwen/qwen3.8-27b` (or Gemini Flash primary once `GEMINI_API_KEY` is added) -> always return `raw_lines` + structured items + `confidence`.
3. **Text -> Structured JSON:** `qwen/qwen3.8-27b` (fastest, ~1.1s) or `openai/gpt-oss-120b` / `openai/gpt-oss-20b` -> fallback to the other model on `429` or invalid JSON.
4. **Math, Stock, Bulk Discounts, Credit & Guardrails:** **100% deterministic TypeScript/Python code** (zero LLM math).
