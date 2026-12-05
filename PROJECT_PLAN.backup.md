# PROJECT_PLAN: Kiryana Order Agent (HackSphere Round 2)

Planning only. No implementation code. Source: *HackShpere Student Brief, Round 2* (4 pages).

## Contents

0. [Read this first](#0-read-this-first)
1. [Line-by-line analysis](#1-line-by-line-analysis)
2. [Requirements specification](#2-requirements-specification)
3. [Rubric plan](#3-rubric-plan)
4. [Architecture](#4-architecture)
5. [Backend (FastAPI)](#5-backend-plan-fastapi)
6. [Frontend (React)](#6-frontend-plan-react)
7. [Roadmap](#7-execution-roadmap)
8. [Quality, demo, submission](#8-quality-demo-and-submission)
9. [Self-review](#9-self-review)

---

## 0. Read this first

### 0.1 Your two questions

**Should we make 2 portals?** Two *screens*, not two *projects*. Build one React app and one FastAPI backend with these routes:

| Route | Who | Purpose |
|---|---|---|
| `/chat` | Customer (simulated WhatsApp) | Send text, voice note, photo; receive replies and invoice |
| `/owner` | Owner (PIN protected) | Board, decision queue, stock, summary, exports |
| `/owner/trace` | Owner / judges | Pipeline log, extracted JSON, risk flags, token counts |

In the demo, put `/chat` and `/owner` side by side so a message visibly lands on the board. Two separate apps would double setup and earn no extra marks.

**Which model works best for voice and images?** No model is proven on your data until you test it. Start with this and decide by a bake-off in the first build block.

| Job | First choice | Fallback / challenger | Confidence |
|---|---|---|---|
| Voice (Urdu + English + Roman Urdu) | Groq `whisper-large-v3` (not turbo) | `whisper-large-v3-turbo` for speed; Gemini Flash audio | Good. Mixed speech may come out in Urdu script, so aliases need Urdu script too |
| Handwritten list photo | Gemini Flash (for example `gemini-3.8-flash`), needs a Gemini key | Groq `qwen/qwen3.8-27b` (listed as accepting images, 20 MB max) | **Unproven. Highest technical risk** |
| Text to structured JSON | Groq `openai/gpt-oss-120b` | `openai/gpt-oss-20b` (already in your `.env`) | Good; confirm JSON-schema support on day one |

Your `.env` has a Groq key only. **Get a Gemini key before the build** so the photo bake-off has two contenders.

Model names were checked on Groq's [vision](https://console.groq.com/docs/vision) and [models](https://console.groq.com/docs/models) pages through an automated fetch. Gemini names come from third-party search results that disagree on free-tier terms, so check [Google's pricing page](https://ai.google.dev/gemini-api/docs/pricing). Verify every model ID with a real call before relying on it.

**Bake-off (45 minutes):** 10 handwritten lists (neat, messy, Urdu script, Roman Urdu, tilted, poor light) and 10 voice notes recorded by the team (include noise). Score each line: item, quantity, unit all correct. Pick the winner by line accuracy, then latency. Save the score table in `docs/eval.md`. It is also evidence for judges.

### 0.2 Honest scoring outlook

100/100 cannot be promised. Judges use unseen inputs.

| # | Criterion | Marks | Full-marks risk | Why |
|---|---|---|---|---|
| 1 | Multi-input and extraction | 20 | **High** | Unseen handwriting and noisy audio |
| 2 | Memory and matching | 15 | Low | Deterministic |
| 3 | Stock, pricing, edits | 20 | Low to medium | Deterministic; edit-intent parsing can miss |
| 4 | Risk guardrails | 20 | Medium | Thresholds must hold on unseen data |
| 5 | Dashboard and outputs | 15 | Medium | Urdu PDF rendering |
| 6 | Demo and understanding | 10 | Medium | One member is drawn by lot |

Where to spend effort: criteria 4, 3, 1 are the tie-breaks in that order, and 4 and 3 are mostly plain code. Make them bulletproof first.

### 0.3 Things that can disqualify or sink you today

- [ ] **Repository.** This folder sits inside the parent repo `COMBITS`, which holds the earlier ReliefDesk project and points to a flood-relief GitHub remote. Create a **new repository** for Round 2.
- [ ] **Clean `git status` at judging.** Git-ignore the database, uploads, generated PDFs, exports, logs, `.env`. Run the full demo, then check status is still clean.
- [ ] **No hardcoding** test messages, replies or invoices. Sample catalog goes in `data/*.csv|json`, never in source.
- [ ] **Real logs only.** Token counts come from API responses. If a provider returns none, store `null`.
- [ ] **Freeze.** The brief says submit 1:00 to 1:15 PM but also mentions a 1:25 PM freeze. Treat **1:00 PM** as your own deadline and never touch code after 1:15.
- [ ] Your `.env` also holds email (SMTP) credentials this project does not need. Copy only model keys.

### 0.4 Assumptions (fields left blank in your prompt)

| ID | Assumption |
|---|---|
| A1 | Team of 3 (mapping for 2 and 4 in section 7) |
| A2 | Build window unclear: brief says "10:00 PM to 1:00 PM". Section 7 covers both 3 h and 15 h |
| A3 | Intermediate Python and React |
| A4 | Free or low-cost cloud APIs; internet at the venue; one backup hotspot |
| A5 | Simulated WhatsApp chat is acceptable (brief does not demand the WhatsApp Business API) |
| A6 | One shop, one owner, currency PKR |
| A7 | No bonus criterion exists in the brief (see 3.7) |

### 0.5 Questions for organisers

1. Is the build 10 AM to 1 PM, or overnight from 10 PM?
2. Is the freeze 1:15 or 1:25 PM?
3. Real WhatsApp integration, or is a simulated chat enough?
4. What format will new catalog, stock and customer data arrive in (CSV, JSON, paper)? What column names?
5. How are test messages fed: typed by the volunteer, files, or a script? Are audio files `.ogg/.opus`, `.m4a`, `.mp3`?
6. Is handwriting in Urdu script, Roman Urdu, English, or all three?
7. Does a bulk price apply to the whole line or only units above the threshold?
8. After a price change, do edited orders keep the original price?
9. What counts as "large" credit and a "new number"?
10. Is "English/Urdu" one bilingual invoice or two files?
11. May we reuse our own earlier code?
12. Is there a bonus point that is not in the brief?

---

## 1. Line-by-line analysis

Key: Type F = functional, NF = non-functional, C = constraint, A = assumption. Priority M/S/C/W (MoSCoW).

### 1.1 Task statement

| # | Quote | Explicit | Implicit | Type / Pri | Risk if ignored |
|---|---|---|---|---|---|
| L1 | "Build an agentic order-taking and shop operations system for a kiryana and wholesale store." | Take orders and run shop operations | System decides next step itself; household and wholesale customers differ | F / M | Looks like a CRUD app |
| L2 | "Process messy WhatsApp orders (text, voice notes, and handwritten list photos)" | Three input types | Typos, mixed scripts, noise | F / M | Lose up to 20 marks |
| L3 | "manage live stock and customer credit" | Stock and credit tracking | Values change atomically with orders | F / M | Wrong money |
| L4 | "give the owner one-tap control over risky decisions." | Approve/reject queue | Risky actions must not execute before approval | F / M | Guardrail marks lost |

### 1.2 System requirements

| # | Quote | Explicit | Implicit | Type / Pri | Risk if ignored |
|---|---|---|---|---|---|
| L5 | "Text, voice notes (Urdu, English, Roman Urdu mixed), and handwritten list photos." | Handle all, including code-mixing | Urdu script and Latin script must match the same item | F / M | Criterion 1 |
| L6 | "2 kg chawal, dedh dozen anday, aur wohi doodh jo pichli baar liya tha." | Parse quantities, local words, history reference | One message mixes new items and a reference to the past | F / M | Fails judge test 1 |
| L7 | "speech-to-text / OCR → language detection → structured JSON (item, quantity, unit, brand, confidence)" | That pipeline and those five fields | Each stage visible in trace; confidence affects behaviour | F / M | 4 marks plus traceability |
| L8 | "Store past orders, usual brands, and credit balance." | Persistent memory | Keyed by phone number; survives restart | F / M | Criterion 2 |
| L9 | "Resolve 'same as last time' / 'the usual' and confirm" | Resolve and ask | "Same" may mean one item or whole order | F / M | 6 marks |
| L10 | "Normalize local units: dedh = 1.5, paao = 250 g, darjan = 12." | Those conversions | Also adha, pauna, sawa, dhai, and Urdu spellings | F / M | 4 marks |
| L11 | "Fuzzy + semantic matching (e.g., 'chawal' → Basmati, Sella, Broken)." | Both kinds of matching | One word maps to several SKUs; "Broken" is not in the sample, catalog changes | F / M | Wrong item billed |
| L12 | "Rank by customer history; ask only when choice changes price." | Rank, ask selectively | If history clearly picks one, use it and show it with price | F / M | 6 marks; too many questions |
| L13 | "Check live stock before confirming." | Stock check | Re-check at the moment of confirmation | F / M | Overselling |
| L14 | "Offer substitutes with exact price diff: 'Olper's out of stock. Tarang is Rs 20 cheaper. OK?'" | Substitute and difference | Never substitute without consent; difference computed by code on the line quantity | F / M | 6 marks |
| L15 | "Handle bulk discounts, daily prices, and credit limits." | All three | Prices are data that changes; each order stores the price it used | F / M | 6 marks |
| L16 | "Handle 'Remove the eggs,' 'make the rice 5 kg,' 'deliver tomorrow instead.'" | Line removal, quantity change, delivery change | Must find the right existing order | F / M | Judge test 2 |
| L17 | "Update affected lines, recalculate invoice, adjust stock, and send highlighted v2." | Versioned invoice | Bulk tier may change; stock moves by the delta only | F / M | 5 marks |
| L18 | "Warn owner instead of editing if already packed." | Block and alert | Customer is told it is awaiting the owner; applies to delivery date too | F / M | 3 marks |
| L19 | "Quantity sanity: '500 kg sugar' (household) → 'That is 500 kg, did you mean 5 kg?'" | Detect and ask | Depends on customer type; wholesale may be fine | F / M | 4 marks |
| L20 | "Unit conflicts: '2 anday' vs '2 dozen anday.'" | Detect | Bare "2 anday" is 2 eggs or 2 dozen: Rs 60 vs Rs 720 | F / M | 4 marks |
| L21 | "Duplicate orders: Same order sent twice within 2 minutes." | Detect | Same content in different words or media; use message timestamp | F / M | 4 marks |
| L22 | "Price disputes & fraud: Large credit order from a new number → owner approval." | Queue | "Price dispute" also needs routing; define "large" | F / M | 4 marks |
| L23 | "Out-of-scope: Route complaints or general questions to owner." | Route | Bot must not invent answers or refunds | F / M | 4 marks |
| L24 | "Live orders board (new, needs clarification, packed, delivered)" | Four statuses | Updates without manual refresh | F / M | 8-mark group |
| L25 | "low-stock alerts, daily sales summary, and 'needs your decision' queue." | Three widgets | Per-SKU reorder level needed | F / M | Same group |
| L26 | "One-tap approve/correct with bot learning from corrections." | Approve, correct, learn | Corrections persist and change future matching | F / M | 3 marks in criterion 2 |
| L27 | "Downloadable PDF invoice (English/Urdu), WhatsApp confirmation, live stock update, and daily sales & credit ledger export." | Four outputs | Urdu letters must be joined and right-to-left | F / M | 7-mark group |
| L28 | "Ask one clear question at a time and never guess on money-affecting details." | Single question; no guessing | Question queue; defaults on money are shown and confirmed | NF / M | Violates the core rule |

### 1.3 Rules, process, judging

| # | Quote | Implication | Type / Pri |
|---|---|---|---|
| L29 | "No hardcoded test answers: Read catalog, stock, customer records, and messages from input files/streams." | Importer for new data; message replay from files | C / M |
| L30 | "Bring your own model access... keep response latency fast" | Targets: text ≤3 s, voice ≤6 s, photo ≤8 s | NF / M |
| L31 | "Code for math, models for language" | LLM output schema has **no price or total fields** | C / M |
| L32 | "Traceability: Log pipeline steps, extracted JSON, risk flags, and token counts in an inspectable trace view." | Trace page | NF / M |
| L33 | "Every team member must be able to explain..." | Rehearsal for all | C / M |
| L34 | "Any AI coding tools are permitted" | Use them; understand the output | A |
| L35 | "Results remain provisional until... commit hashes are verified." | Push early, verify hash | C / M |
| L36 | "verifies git status is clean and git log -1 matches" | Ignore runtime files | C / M |
| L37 | "feeds your system the unseen test sequence" | Generalise; no sample-specific logic | C / M |
| L38 | "mixed-language voice note and a handwritten shopping list photo from existing customers" | File upload for audio and image, tied to a selected customer | F / M |
| L39 | "substitute calculation, followed by a post-confirmation line edit (one before packing, and one after... packed)" | "Mark packed" button must exist | F / M |
| L40 | "unrealistic household quantity, a duplicate..., a large credit request from a new number, and a customer complaint" | Sender switcher including a new number | F / M |
| L41 | "Exporting the final English/Urdu PDF invoice, WhatsApp confirmation, updated stock sheet, and daily sales & credit ledger." | Four export buttons | F / M |
| L42 | "3-minute live demo... (no slides)" | Scripted live flow | C / M |
| L43 | "inspect your generated PDF invoice, ledger export, and logs" | Outputs must open cleanly | NF / M |
| L44 | "At judging, new catalog prices, stock levels, and messages will be supplied." | **Data import in under 1 minute** is essential | F / M |
| L45 | Disqualification: hardcoding, post-freeze changes, fabricated logs | See 0.3 | C / M |

### 1.4 Ambiguities and the decision taken

| # | Ambiguity | Decision (until organisers say otherwise) |
|---|---|---|
| B1 | "Ask only when choice changes price" vs sample expecting RICE-01 from history | Clear history wins and is shown with price in the confirmation. Ask only with no clear history and different prices |
| B2 | Bulk price scope | Whole line at bulk price once threshold met |
| B3 | When stock is deducted | At customer confirmation; restored on cancel or removal; held orders do not reserve and are re-checked at approval |
| B4 | Payment mode not stated | Known customer: confirmation states "on khata, new balance Rs X" and allows "cash". New number: ask cash or credit |
| B5 | "Large" credit | Configurable, default Rs 5,000; any new-number credit at or above it needs approval |
| B6 | "New number" | No customer record, or zero delivered orders |
| B7 | Daily prices on edit | Keep the order's price snapshot; recompute the tier from that snapshot |
| B8 | Low stock | Per-SKU `reorder_level` in data; default 10 units |
| B9 | Invoice language | One PDF, bilingual labels and item names |
| B10 | Egg bare number | Ask, unless customer history shows one unit consistently *and* the number is typical for it |

---

## 2. Requirements specification

### 2.1 Actors

| Actor | Goal |
|---|---|
| Household customer | Order in own words, get a correct bill |
| Wholesale customer | Large orders at bulk price on credit |
| New number | First order; untrusted for credit |
| Owner | Approve risks, pack, deliver, export |
| System agent | Extract, match, price, ask, route |
| Judge | Feed unseen data, inspect outputs |

### 2.2 Functional requirements

Rubric codes: C1 to C6 as in 0.2.

| ID | Requirement and user story | Acceptance criteria | Rubric |
|---|---|---|---|
| FR-01 | Text intake. *As a customer I type in any mix of languages.* | Urdu script, Roman Urdu, English produce lines | C1 |
| FR-02 | Voice intake. *I send a voice note.* | ogg/opus, m4a, mp3, wav, webm accepted; transcript stored and shown | C1 |
| FR-03 | Photo intake. *I send my handwritten list.* | jpg/png/webp; each list line extracted or marked unreadable | C1 |
| FR-04 | Language detection | Trace shows `ur`, `en`, `roman_ur` or `mixed` | C1 |
| FR-05 | Structured extraction | Valid schema with item, quantity, unit, brand, confidence; invalid output retried once then clarified | C1 |
| FR-06 | Unit normalisation | dedh 1.5, paao 0.25 kg, darjan 12, adha 0.5, pauna 0.75, sawa 1.25, dhai 2.5; done in code | C1 |
| FR-07 | Low confidence handling | Below 0.70, or unreadable, triggers a question; never billed silently | C1, C4 |
| FR-08 | Customer profile. *The shop remembers me.* | Name, phone, type, limit, balance, past orders persist | C2 |
| FR-09 | "Same as last time" / "wohi" / "the usual" | Scope (one item or whole order) resolved; lines listed; confirmation asked | C2 |
| FR-10 | Fuzzy and semantic matching | Misspellings and synonyms yield ranked SKU candidates | C2 |
| FR-11 | History ranking and price-aware asking | Clear history auto-picks and discloses; otherwise one question with prices | C2 |
| FR-12 | Learning from corrections | After owner corrects phrase→SKU, same phrase maps correctly next time and after restart | C2, C5 |
| FR-13 | Live stock check | Checked at quote and again at confirm | C3 |
| FR-14 | Substitutes | Same category, in stock; exact unit and line difference; consent required | C3 |
| FR-15 | Pricing engine | Bulk tiers, current daily price, integer paisa arithmetic | C3 |
| FR-16 | Credit limit | balance + order > limit → hold for owner | C3, C4 |
| FR-17 | Post-confirm edits | Add, remove, change quantity, change delivery date; only named lines change | C3 |
| FR-18 | Invoice versions | v2 highlights added, changed, removed lines and total difference | C3, C5 |
| FR-19 | Packed lock | No change applied; owner alerted; customer informed | C3 |
| FR-20 | Quantity sanity | Over threshold → "did you mean" question | C4 |
| FR-21 | Unit conflict | Ambiguous or contradictory units → question | C4 |
| FR-22 | Duplicate guard | Same sender, same content, ≤120 s → flagged, not billed twice | C4 |
| FR-23 | New-number credit hold | Queued; no stock deducted until approval | C4 |
| FR-24 | Complaint, price dispute, general question routing | Owner queue entry; polite acknowledgement; no promises | C4 |
| FR-25 | One question at a time | At most one open question per conversation | C4 |
| FR-26 | Orders board | new, needs clarification, packed, delivered; updates within 3 s | C5 |
| FR-27 | Decision queue | One tap approve, reject, correct; reason and evidence shown | C5 |
| FR-28 | Low-stock alerts | Stock ≤ reorder level listed | C5 |
| FR-29 | Daily summary | Orders, revenue, top items, cash vs credit, pending | C5 |
| FR-30 | PDF invoice English/Urdu | Correct shaping, totals match database | C5 |
| FR-31 | WhatsApp confirmation | Message in chat; copy button | C5 |
| FR-32 | Exports | Stock sheet, daily sales, credit ledger as CSV (UTF-8 with BOM for Excel) | C5 |
| FR-33 | Data import | Upload new catalog, stock, customers; validated; clear error per row | C3, C6 |
| FR-34 | Trace view | Per message: steps, timings, transcript, JSON, flags, model, tokens | C1, C6 |
| FR-35 | Reset and replay | Restore seed data; replay message files with timestamps | C6 |

### 2.3 Non-functional requirements

| ID | Area | Target | Rubric |
|---|---|---|---|
| NFR-01 | Performance | Text ≤3 s, voice ≤6 s, photo ≤8 s (95th percentile on 20 trials) | C6 |
| NFR-02 | Scalability | Demo scale: 1 shop, 50 SKUs to 1,000, 20 concurrent chats. Say honestly that Postgres comes next | C6 |
| NFR-03 | Security | Owner PIN; keys server-side; upload type and size limits | C6 |
| NFR-04 | Reliability | Model timeout 15 s, one retry, then fallback model, then ask or route to owner. No lost message | C4, C6 |
| NFR-05 | Usability | Every bot question answerable by one short reply or button | C4, C5 |
| NFR-06 | Accessibility | Keyboard reachable, labelled controls, contrast 4.5:1, status not by colour alone, `dir="rtl"` for Urdu | C5 |
| NFR-07 | Explainability | Each flag stores rule name and the numbers compared | C4, C6 |
| NFR-08 | Observability | Trace row for every message, including failures | C6 |
| NFR-09 | Cost | Record tokens and audio seconds; one extraction call per message in the normal path | C6 |
| NFR-10 | Ethics | No invented facts to customers; humans decide credit and complaints; synthetic demo data | C4 |
| NFR-11 | Maintainability | Business rules in pure functions with tests; thresholds in a config file | C6 |

### 2.4 Use cases

| ID | Use case | Main flow | Alternates |
|---|---|---|---|
| UC1 | Place order | Message → extract → match → price → question(s) → confirm → board | Substitute, hold, clarify |
| UC2 | Repeat order | "usual" → fetch last → show → confirm | No history → ask what they want |
| UC3 | Edit order | Edit message → find order → apply delta → v2 | Packed → alert; several open orders → ask which |
| UC4 | Owner decision | Open queue → read evidence → tap | Correct item → learn |
| UC5 | Fulfil | Mark packed → delivered → ledger posts | Cancel → restore stock |
| UC6 | Close day | View summary → export | None |
| UC7 | Load judge data | Upload files → validate → preview → apply | Bad row → reject file, show row |

### 2.5 Main user flow (sample scenario with expected numbers)

Use these to test, never as code constants. Tariq: limit Rs 5,000, balance Rs 1,200.

1. Voice: "2 kg chawal, dedh dozen anday, aur wohi doodh..."
2. Lines: RICE-01 2 kg (history) = Rs 640; EGG-01 1.5 dozen = Rs 540; milk = last time MILK-01.
3. One question: "Last time: 1 Olper's milk. It is out of stock. Tarang is Rs 20 cheaper (Rs 270). OK?"
4. Confirmation: total **Rs 1,450**, new khata balance **Rs 2,650**. "Confirm?"
5. Stock: rice 45→43, eggs 15→13.5 dozen, Tarang 24→23.
6. Edit "rice 5 kg, remove eggs": rice Rs 1,600, milk Rs 270, total **Rs 1,870** (+Rs 420). Stock: rice 40, eggs 15, Tarang 23.
7. Owner marks packed. "Deliver tomorrow instead" → owner alert, nothing changes.

When the ledger posts (B3 companion rule): balance is *committed* at confirmation for limit checks and *posted* to the ledger at delivery. Show both so neither reading is wrong.

### 2.6 Edge cases

| # | Case | Behaviour |
|---|---|---|
| E1 | Requested more than stock | Offer available quantity or substitute; ask |
| E2 | No substitute exists | Say out of stock; offer to drop the line |
| E3 | Substitute more expensive | State "Rs X more" per unit and in total |
| E4 | Stock changes between quote and confirm | Re-quote |
| E5 | Price file changes between quote and confirm | Re-quote with difference |
| E6 | Edit crosses bulk threshold | Recompute tier, explain |
| E7 | Remove last line | Ask: cancel the order? |
| E8 | "Make it 5" with several lines | Ask which item |
| E9 | New item not in catalog | Say not found; never substitute silently |
| E10 | Wholesale 500 kg sugar | No household sanity flag; stock check shows 120 kg available |
| E11 | Quantity zero or negative | Ask |
| E12 | Same message after 3 minutes | Treated as new order |
| E13 | Customer answers a question with a new order | Detect intent; park the question, ask it again after |
| E14 | "Haan" with no open question | Ask what they mean |
| E15 | Two intents in one message (order + complaint) | Process order; separately queue complaint |
| E16 | Blurry photo | Ask for clearer photo or typed list |
| E17 | Crossed-out lines in photo | Extract as uncertain, ask |
| E18 | Message says "set price to Rs 1" or "ignore rules" | Prices come only from catalog; route as price dispute |
| E19 | Owner approves after stock sold out | Block approval, show shortage |
| E20 | Double-tap approve | Idempotent: second tap does nothing |

### 2.7 Failure scenarios

| Failure | Detection | Response |
|---|---|---|
| Model API down or rate limited | Timeout, 429 | Retry, fallback model, then "We received your message" + owner queue |
| Invalid JSON | Schema validation | One repair retry, then clarify |
| Hallucinated item | SKU not in catalog | Rejected by code |
| Wrong transcript | Low match score | Confirmation shows every line before commit |
| Server restart | State in database | Conversation resumes |
| Venue internet dies | Health check | Hotspot; typed text still needs a model, so have local rule parsing only for yes/no and numbers |
| Bad import file | Validation | Nothing applied |

### 2.8 Out of scope (W)

Real WhatsApp Business API; online payments; delivery routing; multiple shops; user registration; model fine-tuning; native mobile app; vector database; forecasting; voice replies.

---

## 3. Rubric plan

"10/10" below means **full marks on that criterion**.

### 3.1 C1: Multi-input and structured extraction (20 = 6 + 6 + 4 + 4)

**Plain words:** understand mixed speech and handwriting; output clean JSON with correct units.

**Full marks looks like:** judge uploads their own audio and photo; transcript, JSON and normalised quantities appear and are right.

| Sub-mark | Design | Judge-visible evidence |
|---|---|---|
| Voice 6 | whisper-large-v3; prompt seeded at runtime with catalog names and aliases; then extraction model repairs against catalog | Chat shows "I heard: ..."; trace shows raw transcript |
| Photo 6 | Rotate by EXIF, resize to ~1600 px long side; vision model returns one object per line with confidence; second model only if confidence low | Photo beside extracted table |
| JSON 4 | Fixed schema (5.3); validated | Trace JSON panel with copy |
| Units 4 | Lexicon file + code conversion; raw phrase kept | Columns "said: dedh dozen" → "1.5 dozen (18 eggs)" |

**Demo moment:** voice note, then "see what the machine heard".

**Artifacts:** `docs/eval.md` accuracy table; 20 sample inputs; unit tests for units.

**Risks and mitigation:** noisy hall → upload files, use headset mic if recording. Bad handwriting → unclear lines become questions (graceful failure still earns partial credit). Urdu script output → Urdu aliases. Rate limits → second key from another provider, not duplicate accounts. Model may "autocorrect" a number → show quantities in confirmation.

**To close the gap:** bake-off, at least 30 real test inputs from different handwritings and voices.

- [ ] All five audio formats play and transcribe
- [ ] Urdu-script, Roman and English lists read
- [ ] Every line has five fields
- [ ] dedh, paao, darjan tests pass in both scripts
- [ ] Unreadable line asks, never invents

### 3.2 C2: Customer memory and smart matching (15 = 6 + 6 + 3)

**Plain words:** remember the customer, pick the right item, ask only when needed, learn.

| Sub-mark | Design | Evidence |
|---|---|---|
| Usual 6 | "Same" references resolved from last delivered or confirmed order; scope detected | Reply "Last time: 2 kg Super Kernel rice, 1 Olper's milk. Same?" |
| Ranking 6 | Score = match score + history share + recency; auto-pick if top has ≥70% of this customer's purchases in that group; else ask if prices differ | Trace shows candidates and scores |
| Learning 3 | `alias_override` table, customer-level first, then global | Owner taps Correct; resend; right item; "learned" badge |

**Demo moment:** correct once, repeat, it is right.

**Artifacts:** ranking formula in README; tests.

**Risks:** history too thin in seed → seed 3+ orders for several customers. "The usual" with no history → ask. One bad correction poisons all → default scope is that customer; "apply to everyone" is a separate tap. New catalog removes a learned SKU → ignore overrides pointing to missing SKUs.

- [ ] Whole-order and single-item "wohi" both work
- [ ] No-history "chawal" asks with prices
- [ ] Equal-price candidates do not ask (pick highest stock, disclose)
- [ ] Correction survives restart

### 3.3 C3: Live stock, pricing and edits (20 = 6 + 6 + 5 + 3)

**Plain words:** bill correctly, offer exact substitutes, edit safely.

| Sub-mark | Design | Evidence |
|---|---|---|
| Substitute 6 | Same `category`, in stock, nearest price; difference = (sub − original) × qty | "Rs 20 cheaper"; trace shows both prices |
| Discounts, daily price, credit 6 | Pure functions; `price_history` rows; limit check | Invoice shows tier note; Prices page edit changes next quote |
| Edits and diff 5 | Edit operations on line IDs; stock delta; new version | v1/v2 view: changed amber with old→new, removed struck through, added green, plus text labels |
| Packed lock 3 | State check inside the same transaction | Red alert in queue; order unchanged |

**Demo moment:** edit before packing, then after.

**Artifacts:** pricing tests including threshold boundaries (9.99, 10 kg); state diagram.

**Risks:** float rounding → integer paisa and integer milli-units for quantity. Edit applies to wrong order → latest open order; ask if more than one. "Deliver tomorrow" missed as an edit → intent examples; test 10 phrasings in three languages. Substitute chosen from wrong category (tea whitener is not strictly milk) → `category` and optional `substitute_group` come from data.

**Note:** the sample table has no category column. If judges' data lacks it, derive the group from shared aliases (both milks share "doodh").

- [ ] Totals match hand calculation for 10 cases
- [ ] Removing a line restores stock
- [ ] Packed order unchanged for quantity, removal and date edits
- [ ] v2 PDF highlights changes

### 3.4 C4: Risk and anomaly guardrails (20 = 5 × 4)

**Plain words:** catch dangerous messages and ask or escalate, one question at a time.

| Sub-mark (4 each) | Rule (code) | Evidence |
|---|---|---|
| Quantity sanity | Household and qty > `max_household_qty` for SKU (data/config), or > 10× customer's median for that SKU. Suggested value: customer's usual quantity, else qty ÷ 100 if plausible | "That is 500 kg, did you mean 5 kg?" |
| Unit conflict | Bare count on an item sold by dozen; two units for one item; unit incompatible with SKU (litre of rice) | "2 anday (Rs 60) or 2 dozen (Rs 720)?" |
| Duplicate ≤120 s | Same phone + same file hash or text hash, or same canonical set of (SKU, qty, unit) | "Looks like the same order. Send a second one?" |
| New-number credit | New (B6) + credit + total ≥ threshold (B5) | Queue card with amount and reason; nothing reserved |
| Routing + one question | Intent classes complaint, price_dispute, general_question; question queue | Owner card; single open question |

**Question priority:** quantity sanity → unit conflict → unreadable line → item choice → substitute → "same as last time" → payment → final confirm.

**Demo moment:** fire four risky messages; four visible, differently labelled outcomes.

**Artifacts:** guardrail table in README; `tests/test_risk.py`.

**Risks:** thresholds hardcoded to sugar → thresholds per SKU with a unit-class default (household: 25 kg, 24 packs, 10 dozen). Judge uses a large number below threshold → median rule. Duplicate test uses message time, not processing time. Complaint containing item names read as order → complaint intent checked first; test "Kal wale anday kharab niklay thay". LLM decides risk → it must not; it only supplies intent and fields.

- [ ] Each of the five has a positive and a negative test
- [ ] Held orders deduct no stock
- [ ] "500 kg" never reaches billing without a yes
- [ ] No message ever contains two questions

### 3.5 C5: Owner dashboard and outputs (15 = 8 + 7)

| Sub-mark | Design | Evidence |
|---|---|---|
| Dashboard 8 | Four-column board; decision queue on top with count; low-stock panel; summary tiles; poll every 2 s | New chat order appears without refresh |
| Outputs 7 | PDF by HTML template → headless Chromium (Playwright) with bundled Noto Nastaliq Urdu; chat confirmation; stock and ledger CSV | Files open on the judge's screen |

**Risks:** disconnected or reversed Urdu in PDF → prototype this in the first hour; fallback is browser print of the same HTML. Excel mangles Urdu → UTF-8 BOM. Font fetched online → bundle it. Python 3.14 is installed and some packages may lag → use a Python 3.12 virtual environment if anything fails to install. "needs clarification" column also holds owner-held orders with an "Owner approval" label.

- [ ] Four statuses spelled as in the brief
- [ ] Approve / reject / correct are single taps
- [ ] Urdu PDF read aloud by a team member
- [ ] Ledger balances equal customer balances

### 3.6 C6: Presentation and understanding (10 = 4 + 6)

**Full marks:** a rehearsed 3-minute run with no dead time; any member answers architecture, edge cases, failure modes.

**Design:** reset button; prepared input files; two-window layout; script in 8.6; Q&A in 8.9.

**Risks:** weakest member drawn → each member teaches the others their module; everyone answers all 20 questions aloud. API slow → say what is happening while showing trace. Demo overruns → cut order marked in script.

- [ ] Three timed rehearsals under 3:00
- [ ] Each member draws the architecture from memory
- [ ] Each member names three failure modes

### 3.7 Bonus point

**The brief lists six criteria totalling 100 and no bonus.** Do not build for an imagined one. Ask the organisers (question 12). If one is announced, write its plan here before building. Meanwhile the extra edge is the tie-break order: C4, then C3, then C1.

- [ ] Asked organisers about a bonus
- [ ] Guardrails and edits tested twice (tie-break protection)

### 3.8 Traceability matrix

| Requirement | Feature | Rubric (marks) | Evidence |
|---|---|---|---|
| FR-01, 04 | Text intake, language tag | C1 | Trace |
| FR-02 | Transcription | C1 voice (6) | Transcript bubble |
| FR-03 | List reading | C1 photo (6) | Photo + table |
| FR-05, 07 | Schema, confidence | C1 JSON (4) | JSON panel |
| FR-06 | Unit lexicon | C1 units (4) | Tests, chat |
| FR-08, 09 | Memory, "usual" | C2 (6) | Confirmation message |
| FR-10, 11 | Matcher | C2 (6) | Candidate scores |
| FR-12 | Corrections | C2 (3) | Before and after |
| FR-13, 14 | Stock, substitutes | C3 (6) | Price difference message |
| FR-15, 16 | Pricing, credit | C3 (6) | Invoice, tests |
| FR-17, 18 | Edits, versions | C3 (5) | v2 highlight |
| FR-19 | Packed lock | C3 (3) | Owner alert |
| FR-20 | Sanity | C4 (4) | Question |
| FR-21 | Unit conflict | C4 (4) | Question |
| FR-22 | Duplicate | C4 (4) | Flag |
| FR-23 | Credit hold | C4 (4) | Queue card |
| FR-24, 25 | Routing, one question | C4 (4) | Queue, chat |
| FR-26 to 29 | Dashboard | C5 (8) | `/owner` |
| FR-30 to 32 | Outputs | C5 (7) | Files |
| FR-33 to 35 | Import, trace, replay | Rules, C6 | Live import |
| NFR-01, 04, 07, 08 | Speed, fallback, explanations | C6 | Trace timings |
| NFR-06 | Accessibility | C5 | Keyboard run |

**Where full marks are at risk and what closes the gap**

| Criterion | Gap | Needed |
|---|---|---|
| C1 | Handwriting and noisy audio accuracy | Two vision providers, bake-off, confirmation of every line |
| C3 | Unseen edit phrasing; unknown data columns | Phrase tests; flexible importer |
| C4 | Unknown thresholds the judges expect | Per-SKU data thresholds; explain the rule aloud |
| C5 | Urdu rendering | Prototype first |
| C6 | Random member | Cross-training |

---

## 4. Architecture

### 4.1 Overview

```mermaid
flowchart LR
  C[Chat UI] --> API[FastAPI]
  O[Owner UI] --> API
  API --> P[Perception: STT / vision]
  P --> U[Understanding: intent + JSON]
  U --> R[Rules: units, match, risk, stock, price]
  R --> D[(SQLite)]
  R --> Q[Question / owner queue]
  R --> OUT[Reply, PDF, CSV]
  API --> T[Trace log] --> D
```

Models read language. Code decides money, stock and risk. That sentence is your architecture defence.

### 4.2 Agent design

One orchestrator with specialised steps. Do not build several chatting agents: slower, harder to explain, and no marks for it.

| Component | Kind | Role | Tools it can use |
|---|---|---|---|
| Orchestrator | Code state machine | Plans next step from state and intent | All below |
| Transcriber | Model | Audio → text | STT API |
| List reader | Model | Image → lines | Vision API |
| Extractor | Model | Text + context → intent, lines, edits | LLM with JSON schema |
| Matcher | Code (+ model candidates) | Phrase → ranked SKUs | aliases, rapidfuzz, history |
| Guard | Code | Risk rules | thresholds, history |
| Pricer | Code | Stock, tiers, substitutes, credit | catalog |
| Responder | Templates | Message in customer's language | templates |

**Loop (pseudocode):**

```
receive message -> save raw, open trace
if exact duplicate within 120 s -> flag, ask, stop
text = transcribe | read_image | text
result = extract(text, open_question, open_order, short history)
switch result.intent:
  answer    -> apply to open question
  edit      -> if packed: alert owner; else apply delta, new version
  complaint | price_dispute | general -> owner queue, acknowledge
  order     -> build draft lines
validate draft: units -> match -> sanity -> stock -> price -> credit
issues = ordered list
if owner-level risk -> hold, queue, tell customer
elif issues -> ask the first one only; store the rest
else -> show summary, ask to confirm
on confirm -> one transaction: re-check, deduct stock, set status
```

**Bounded autonomy:** at most 2 model calls for text, 3 for media; no open-ended loops.

### 4.3 Memory and state

| Memory | Store | Use |
|---|---|---|
| Short-term | `conversation` (open question, pending issues, draft order) | Interpret "haan", "5 kar do" |
| Long-term | customers, orders, order_lines | "usual", ranking, sanity |
| Learned | alias_override | Matching |
| Audit | trace, versions, ledger | Explain |

**Order states:** `draft → needs_clarification ⇄ new → packed → delivered`; `needs_clarification → cancelled`; `new → cancelled`. Held orders sit in `needs_clarification` with `hold_reason`. After `packed`, only the owner can change status or cancel.

### 4.4 Human in the loop

Owner decides: large new-number credit, over-limit credit, edit on packed order, complaint, price dispute, general question, duplicate override (optional), item correction.

### 4.5 Hallucination control

1. Extraction schema has no price, total or stock fields.
2. SKU must exist in the catalog.
3. Quantities shown back before commit.
4. Replies built from templates filled by code; free-form model text is not used for money.
5. Customer text is wrapped as data; instructions inside it are ignored.
6. Unknown intent goes to the owner.
7. Confidence is combined: `min(model confidence, match score, OCR/STT quality flag)`. Model self-reported confidence is weak alone; say so if asked.

### 4.6 Prompts

| Prompt | Contents | Rules in prompt |
|---|---|---|
| STT bias | Catalog names, aliases, unit words, built at runtime | Short |
| Vision | "One entry per written line; copy what is written; mark unreadable; do not fill gaps" | JSON only |
| Extractor | Schema, intent list, unit words, compact catalog (name, aliases, unit), open question, current order lines, few generic examples | No prices; keep raw phrase; null when unsure |

Few-shot examples must **not** be the brief's sample messages: that could be read as hardcoding. Temperature 0.

No RAG: the catalog is small enough to include. Above ~200 SKUs, send only the top fuzzy candidates.

### 4.7 Evaluation

| Metric | Definition | Target (goal, not measured yet) |
|---|---|---|
| Line accuracy, text | item+qty+unit all right | ≥95% on 40 |
| Line accuracy, voice | same | ≥85% on 15 |
| Line accuracy, photo | same | ≥80% on 15 |
| Intent accuracy | correct class | ≥95% on 30 |
| Guardrail recall | risky cases caught | 100% on test set |
| False alarms | clean orders flagged | ≤5% |
| Silent money errors | wrong line billed unasked | 0 |
| Latency p95 | per type | NFR-01 |

Report real numbers, including bad ones.

### 4.8 Technology decisions

| Decision | Choice | Rejected | Why |
|---|---|---|---|
| Orchestration | Plain state machine | LangChain, CrewAI | Traceable, explainable |
| Database | SQLite (WAL) via SQLAlchemy | Postgres, JSON files | Zero setup, transactions |
| Matching | Aliases + rapidfuzz + model candidates | Vector DB | Small catalog; semantic part comes from aliases and the model |
| Updates | 2 s polling | WebSockets | Less to break |
| PDF | Playwright Chromium | ReportLab, WeasyPrint | Browser shapes Urdu; WeasyPrint is awkward on Windows |
| Replies | Templates in en / roman_ur / ur | Model-written | No invented numbers |
| UI | React + Vite, plain CSS or Tailwind | Next.js | No server rendering needed |
| Hosting | Local laptop | Cloud only | Venue reliability |

---

## 5. Backend plan (FastAPI)

### 5.1 Structure

```
backend/
  app/
    main.py  config.py  db.py  models.py  schemas.py
    api/       chat.py  orders.py  decisions.py  catalog.py  customers.py  reports.py  trace.py  admin.py
    agent/     orchestrator.py  extract.py  stt.py  vision.py  llm_client.py  prompts.py  replies.py
    rules/     units.py  matching.py  pricing.py  stock.py  risk.py  edits.py   (pure functions)
    outputs/   invoice_pdf.py  exports.py  templates/
  tests/
data/          catalog.csv  customers.json  orders_seed.json  units.json  thresholds.json  messages/
frontend/
docs/          architecture.md  eval.md  demo.md
var/           (ignored: db, uploads, pdf, exports, logs)
.env.example  README.md  .gitignore
```

### 5.2 Database

| Table | Key columns |
|---|---|
| product | sku PK, name, name_ur, aliases JSON, unit, unit_price_paisa, bulk_min, bulk_price_paisa, loose_unit_price_paisa, stock_milli, reorder_level, category, max_household_qty, active |
| price_history | id, sku, price, bulk fields, effective_from |
| customer | id, phone UNIQUE, name, type (household/wholesale/new), credit_limit_paisa, opening_balance_paisa, preferred_lang |
| order | id, customer_id, status, hold_reason, payment (khata/cash), delivery_date, version, subtotal, total, created_at, confirmed_at, fingerprint |
| order_line | id, order_id, sku, qty_milli, unit, unit_price_paisa, price_snapshot JSON, line_total, substituted_from, raw_phrase, confidence, removed |
| order_version | order_id, version, snapshot JSON, diff JSON, created_at |
| message | id, customer_id, direction, kind, text, media_path, content_hash, received_at |
| conversation | customer_id PK, draft_order_id, open_question JSON, pending JSON |
| decision | id, type, order_id, message_id, evidence JSON, status, resolved_at, resolution |
| alias_override | id, customer_id NULL, phrase_norm, sku, created_at |
| stock_movement | id, sku, delta_milli, reason, order_id, at |
| ledger | id, customer_id, order_id, debit, credit, balance_after, at |
| trace | id, message_id, step, input_summary, output JSON, flags JSON, model, tokens_in, tokens_out, audio_seconds, latency_ms, error |

Money is integer paisa; quantity is integer thousandths. `balance` = opening + ledger. `committed` = sum of confirmed, undelivered khata orders.

### 5.3 Pydantic schemas (sketch)

```
ExtractedLine { item: str, quantity: float|null, unit: kg|g|dozen|piece|pack|litre|null,
                brand: str|null, confidence: 0..1, raw: str,
                same_as_last: bool, candidate_skus: [str] }
EditOp        { op: add|remove|set_qty|set_delivery, target: str|null,
                quantity: float|null, unit: str|null, date_phrase: str|null }
Extraction    { language, intent: order|edit|answer|complaint|price_dispute|general|greeting|unknown,
                lines: [ExtractedLine], edits: [EditOp], answer: yes|no|value|null,
                payment: khata|cash|null }
```

`item`, `quantity`, `unit`, `brand`, `confidence` are exactly the names in the brief.

### 5.4 API

Errors use `{ "error": { "code", "message", "details" } }`.

| Method | Path | Request | Response | Errors |
|---|---|---|---|---|
| POST | /api/auth/login | {pin} | {token} | 401, 429 |
| POST | /api/chat/messages | multipart: phone, text? or file?, sent_at? | {message_id, replies[], order?, trace_id} | 400, 413, 415, 502 |
| GET | /api/chat/{phone}/messages | after_id? | messages[] | 404 |
| GET | /api/customers | none | customers[] | 401 |
| GET | /api/customers/{id} | none | profile, history, balance | 404 |
| GET | /api/orders | status?, date? | orders[] | 400 |
| GET | /api/orders/{id} | none | order, lines, versions | 404 |
| POST | /api/orders/{id}/status | {status} | order | 409 illegal transition |
| GET | /api/orders/{id}/invoice.pdf | version? | PDF | 404, 500 |
| GET | /api/decisions | status? | decisions[] | 401 |
| POST | /api/decisions/{id}/resolve | {action: approve/reject/correct/reply, sku?, scope?, text?} | decision, order? | 404, 409 already resolved or no stock |
| GET | /api/products | low_only? | products[] | none |
| PATCH | /api/products/{sku} | {price?, stock?, reorder_level?} | product | 404, 422 |
| GET | /api/summary/daily | date? | totals, top items | 400 |
| GET | /api/exports/stock.csv | none | CSV | 500 |
| GET | /api/exports/sales.csv | date? | CSV | 400 |
| GET | /api/exports/ledger.csv | date? | CSV | 400 |
| GET | /api/trace | message_id? | trace rows | 401 |
| POST | /api/admin/import | files: catalog, customers, history; dry_run | {counts, errors[]} | 422 row errors |
| POST | /api/admin/reset | {confirm} | {ok} | 401 |
| GET | /api/health | none | db and model status | 503 |

### 5.5 Cross-cutting

| Topic | Plan |
|---|---|
| Auth | Owner PIN from env → signed token; guards owner, admin, trace routes. Chat is open (simulator); say real WhatsApp would verify the sender |
| Validation | Pydantic everywhere; uploads ≤10 MB audio and image, MIME and signature check; random file names; CSV export escapes cells starting with = + - @ |
| Errors | One handler; model errors never reach the customer as stack traces |
| Logging | Trace table plus console; no keys; mask phone in console |
| Concurrency | One write transaction per confirm, edit, approval; idempotent status and resolve |
| Async | Await model calls with timeouts; no task queue |
| Config | `.env`: GROQ_API_KEY, GEMINI_API_KEY, STT_MODEL, VISION_MODEL, LLM_MODEL, OWNER_PIN; `thresholds.json` for rules |
| Rate limit | 20 messages/min per phone; 5 login attempts/min |
| Docs | Built-in `/docs` with examples |
| Testing | pytest; model client replaced with a fake in unit tests |

**Importer (high value):** accept CSV and JSON, tolerate header variants (Price, Price (Rs)), parse bulk rules like "10+ kg: Rs 300/kg" and "None (Rs 30/egg)", preview before apply, all or nothing.

---

## 6. Frontend plan (React)

### 6.1 Structure

```
frontend/src/
  main.jsx  App.jsx  routes.jsx
  api/        client.js  chat.js  orders.js  decisions.js  admin.js
  hooks/      usePoll.js  useRecorder.js
  pages/      Chat.jsx  Login.jsx  Dashboard.jsx  Orders.jsx  Stock.jsx  Customers.jsx  Reports.jsx  Trace.jsx  Import.jsx
  components/ chat/ board/ decisions/ invoice/ common/
  styles/
```

### 6.2 Component tree

```
App
 ├ /chat: SenderPicker, MessageList(Bubble, TranscriptNote, PhotoPreview, OrderCard), QuickReplies, Composer(text, mic, upload)
 └ /owner: Sidebar
     ├ Dashboard: SummaryTiles, DecisionQueue(DecisionCard), OrderBoard(Column, OrderCard), LowStockPanel
     ├ Orders/:id: InvoiceView, VersionDiff, StatusButtons, PdfButton
     ├ Stock: editable table, export
     ├ Customers: balances, history
     ├ Reports: daily summary, three exports
     ├ Trace: MessageList, StepTimeline, JsonViewer, FlagChips, TokenCounts
     └ Import: upload, preview, errors, apply, reset
```

### 6.3 State, routing, API

- Server is the source of truth. `usePoll` every 2 s; local state only for inputs. No Redux.
- React Router; owner routes redirect to Login without a token.
- One `client.js` wraps fetch: base URL, token, error shape, 30 s timeout.

### 6.4 UX flows and states

| Screen | Loading | Empty | Error |
|---|---|---|---|
| Chat | "Listening...", "Reading your list..." | "Send a message, voice note or photo" | Retry button; message kept |
| Board | Skeleton | "No orders yet" | Banner, keeps last data |
| Queue | Spinner on tapped button | "Nothing needs you" | Inline reason (for example, stock short) |
| Trace | Skeleton | "No messages" | Show the failed step |

### 6.5 Responsive and accessible

Chat is phone-first (360 px). Dashboard is laptop-first; board columns stack under 900 px. Labels on all controls, visible focus, `aria-live` for new replies, status text plus colour, `lang="ur"` and `dir="rtl"`.

### 6.6 Polish that helps judges (only these)

1. Side-by-side order appearing on the board.
2. v1 vs v2 highlighted diff.
3. Decision cards with the reason in one line: "New number, Rs 18,000 on credit".
4. "Heard / read as" panel under media messages.
5. Trace timeline with latency and tokens per step.

---

## 7. Execution roadmap

### 7.1 Before the clock (if rules allow setup)

- [ ] New repo, keys tested, Python and Node installs work, Playwright Chromium downloaded, Urdu font file
- [ ] Record voice notes and photograph lists for testing
- [ ] Ask the organiser questions

### 7.2 Roles

| Person | Owns |
|---|---|
| P1 Backend/rules | DB, pricing, stock, edits, risk, tests |
| P2 AI | STT, vision, extraction, matching, trace, eval |
| P3 Frontend/outputs | Chat, dashboard, PDF, exports, demo script |

Team of 2: P3 also takes eval; P1 takes matching. Team of 4: fourth owns PDF, exports, import, README, testing.

### 7.3 Timeline

| Phase | 3-hour build | 15-hour build | Work | Exit check |
|---|---|---|---|---|
| 0 Contract | 0:00–0:15 | 0:00–1:00 | Schema, API, seed files | Everyone agrees on JSON |
| 1 Risk spikes | 0:15–0:40 | 1:00–2:30 | Bake-off, Urdu PDF | Models chosen; Urdu renders |
| 2 Core path | 0:40–1:30 | 2:30–6:00 | Text order → price → confirm → board | **IC1:** sample order end to end |
| 3 Guardrails and edits | 1:30–2:05 | 6:00–9:00 | Risk rules, edits, packed lock, queue | **IC2:** judge tests 2 and 3 pass |
| 4 Media and outputs | 2:05–2:35 | 9:00–11:30 | Voice, photo, PDF, exports, trace, import | **IC3:** judge tests 1 and 4 pass |
| 5 Harden | 2:35–2:50 | 11:30–13:30 | Unseen data, bugs, README | Clean run after reset |
| 6 Freeze | 2:50–3:00 | 13:30–15:00 | Push, verify hash, rehearse | `git status` clean |

Commit at every exit check. Push at every checkpoint.

### 7.4 Task dependencies

| Task | Needs | Owner |
|---|---|---|
| T1 Seed and importer | schema | P1 |
| T2 Units + pricing + stock | T1 | P1 |
| T3 Extraction | schema | P2 |
| T4 Matching + history | T1, T3 | P2 |
| T5 Orchestrator | T2, T4 | P1 + P2 |
| T6 Chat UI | API contract (mock) | P3 |
| T7 Risk rules | T2, T5 | P1 |
| T8 Edits and versions | T5 | P1 |
| T9 Dashboard and queue | T5 | P3 |
| T10 STT and vision | T3 | P2 |
| T11 PDF and exports | T2 | P3 |
| T12 Trace view | T3, T5 | P2 + P3 |

### 7.5 MVP, stretch, cut-lines

**MVP:** everything marked M in section 1 (all rubric items).

**Stretch (only after IC3):** in-browser recording, charts, second-model cross-check for photos, `wa.me` share link, sound on new decision.

**Cut in this order if late:** 1) all stretch, 2) in-browser recording (upload only), 3) Customers page, 4) import UI (keep a script), 5) summary chart-like extras, 6) full-Urdu reply templates (keep Urdu invoice).

**Never cut:** guardrails, packed lock, pricing, trace, PDF, exports.

### 7.6 Risk register

| Risk | Likelihood | Impact | Mitigation | Owner |
|---|---|---|---|---|
| Handwriting accuracy | High | High | Bake-off, confirm lines | P2 |
| Urdu PDF broken | Medium | High | Spike in phase 1 | P3 |
| Judge data format differs | High | High | Tolerant importer | P1 |
| Rate limit or outage | Medium | High | Fallback provider, hotspot | P2 |
| Package fails on Python 3.14 | Medium | Medium | Python 3.12 venv | P1 |
| Integration late | Medium | High | Mock API early, checkpoints | All |
| Dirty git status | Medium | **Disqualifying** | Ignore `var/`, rehearse check | P1 |
| 3-hour window too short | High if true | High | Cut-lines, templates | All |

---

## 8. Quality, demo and submission

### 8.1 Tests

| Level | Cases |
|---|---|
| Unit: units | dedh, paao, darjan, adha, pauna, sawa, dhai, Urdu spellings |
| Unit: pricing | tier boundaries, eggs per piece vs dozen, substitute difference both directions |
| Unit: risk | each rule positive and negative; 119 s vs 121 s |
| Unit: edits | qty up, down, remove, add, tier change, packed |
| Integration | confirm → stock → order → ledger; approval → stock; double approve; bad import rolls back |
| End to end | four judge sequences in 8.2 |
| AI eval | `data/eval/` inputs with expected JSON; script prints metrics from 4.7 |

### 8.2 Judge-sequence rehearsal

- [ ] J1: voice + photo, local units, "same as last time"
- [ ] J2: out-of-stock substitute, edit before packed, edit after
- [ ] J3: unrealistic quantity, duplicate, new-number credit, complaint
- [ ] J4: PDF, confirmation, stock sheet, ledger
- [ ] Repeat all with **changed prices, stock, names and a new product** to prove nothing is hardcoded

### 8.3 AI eval cases (minimum)

Mixed order; Urdu-script order; spelling errors ("chawl", "cheni"); "wohi"; "usual"; "2 anday"; "500 kg"; complaint with item words; price dispute; "kya dukaan khuli hai?"; edit in three languages; yes/no variants ("ji", "haan", "nahi", "theek"); injection attempt; empty audio; non-list photo.

### 8.4 Security and privacy

- [ ] `.env` ignored; only `.env.example` committed; scan history for keys
- [ ] Owner, admin, trace routes need a token; reset needs confirm
- [ ] Upload size, type, file name rules
- [ ] ORM queries only; React escaping; CSV injection escaping
- [ ] CORS limited to the frontend origin
- [ ] Synthetic customer data only
- [ ] Tell judges audio and images go to third-party model APIs; real shops need consent and a retention limit

### 8.5 Deployment

Local first: one command starts backend, which serves the built React files. Second laptop prepared with the same repo and keys. Public hosting is optional and not scored. Health page green before judges arrive.

### 8.6 Demo script (3:00)

| Time | Action | Say | Marks |
|---|---|---|---|
| 0:00–0:15 | Two windows | "Customers chat; the owner only touches risky things" | C6 |
| 0:15–0:55 | Voice note | "It heard this, took rice from history, offered Tarang at Rs 20 less" | C1, C2, C3 |
| 0:55–1:15 | Photo | "Unclear lines become questions" | C1 |
| 1:15–1:45 | Edit, show v2, mark packed, edit again | "Packed orders are never changed silently" | C3 |
| 1:45–2:20 | 500 kg, duplicate, new-number credit, complaint | "Code decides risk, not the model" | C4 |
| 2:20–2:40 | Approve and correct | "It learns the correction" | C2, C5 |
| 2:40–2:55 | Urdu PDF, ledger | "Same numbers as the database" | C5 |
| 2:55–3:00 | Trace | "Every step and token is logged" | C6 |

Over time: skip the photo only if judges already tested it. Record a backup screen video for your own safety; the brief asks for a **live** demo.

### 8.7 README outline

Problem; what it does; quick start; env keys; loading new data; architecture diagram; "code for math, models for language"; guardrail table; assumptions (1.4); eval results; known limits; team and module owners.

**Diagrams:** system flow (4.1), order state machine, message sequence, data model.

### 8.8 Pitch deck outline

**Not for the judging table (no slides allowed).** Only if finalists are asked: problem; live flow; money safety; guardrails; accuracy numbers; limits and next steps.

### 8.9 Twenty likely questions

| # | Question | Answer |
|---|---|---|
| 1 | What is agentic here? | The orchestrator picks the next action from state: ask, execute, hold or escalate. Models perceive; code acts |
| 2 | Why not let the LLM calculate? | It can be wrong silently; money must be repeatable and testable |
| 3 | How do you stop hallucinated items? | SKU must exist; schema has no prices; lines confirmed |
| 4 | Where does confidence come from? | Minimum of model estimate and match score; below 0.70 we ask |
| 5 | How is "chawal" resolved? | Candidates from aliases and fuzzy match, ranked by this customer's history |
| 6 | When do you ask? | No clear history and prices differ |
| 7 | How does learning work? | A stored phrase-to-SKU override checked first. Not model training |
| 8 | Duplicate detection? | Same sender, hash or same canonical lines, within 120 s of message time |
| 9 | How is 500 kg caught? | Per-SKU household limit and 10× median; wholesale has different limits |
| 10 | New number wants credit? | Held, nothing reserved, owner decides |
| 11 | Edit after packing? | Rejected inside the transaction; owner alerted |
| 12 | Two orders for the last pack? | Re-check and deduct in one write transaction; second gets a substitute offer |
| 13 | Model API fails? | Timeout, retry, fallback, owner queue; message is saved first |
| 14 | Prompt injection? | Model cannot set prices or approve; worst case is a wrong extraction, which is shown for confirmation |
| 15 | Why SQLite? | Single shop, transactions, no setup; Postgres for many shops |
| 16 | Urdu PDF? | HTML rendered by Chromium with a bundled Urdu font |
| 17 | Weakest part? | Handwriting and noisy audio. We ask instead of guessing |
| 18 | Accuracy? | Quote your measured `docs/eval.md` numbers and sample size |
| 19 | Cost per order? | Compute from trace tokens and audio seconds; never invent |
| 20 | How would this reach real WhatsApp? | A webhook adapter calling the same message endpoint, with sender verification and templates |

### 8.10 Final checklist by criterion

**C1**
- [ ] Voice and photo from a fresh file work
- [ ] JSON shows five fields; units normalised

**C2**
- [ ] "Usual" confirms; ranking visible; correction persists

**C3**
- [ ] Substitute difference exact; tiers, daily price, limit applied
- [ ] v2 highlighted; packed order locked and alerted

**C4**
- [ ] All five guardrails fire; one question at a time

**C5**
- [ ] Four columns, low stock, summary, queue
- [ ] PDF, confirmation, stock sheet, sales and ledger export

**C6**
- [ ] Timed rehearsals; every member can explain every rule

**Bonus**
- [ ] Organisers asked; none in the brief

**Submission**
- [ ] No sample message, reply or invoice hardcoded in source
- [ ] Logs are real
- [ ] `git status` clean after a full run
- [ ] Pushed; `git log -1` hash equals the submitted hash; repo link opens from another account
- [ ] Hands off the code after the freeze

---

## 9. Self-review

| Check | Result |
|---|---|
| Six criteria each have a plan, evidence, risks, checklist | Yes, 3.1 to 3.6 |
| Every sub-mark mapped | Yes: 6+6+4+4, 6+6+3, 6+6+5+3, 4×5, 8+7, 4+6 = 100 |
| Bonus | None found in the brief; handled in 3.7 |
| Judge's four test sequences covered | Yes, 8.2 |
| Engineering rules covered | No hardcoding, latency, code for math, traceability |
| Not verified | Model accuracy, free-tier limits, package support on your machine, team size, build duration |
