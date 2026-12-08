# CollabForgeAI

**Tagline:** *Extraordinary brands. Unexpected possibilities.*

CollabForgeAI is an interactive, evidence-based strategic brand collaboration ideation, evaluation, refinement, and prototyping platform built with React, TypeScript, Express, Tailwind CSS, Recharts, and the official Google `@google/genai` SDK.

---

## Core Architecture & Modules

1. **Module 1 — Brand Intelligence:** Multi-step interactive discovery, intelligent follow-up questioning, live Google Search grounding with clickable citations, claim provenance classification (`Source-supported`, `Inferred`, `Assumed`, `Unknown`), strategic contradiction detection, and an editable profile confirmation gate.
2. **Module 2 — Collaboration Engine:** Adaptive Creativity Engine combining Strategic Forced Association, Capability-Based Conceptual Blending, Cross-Industry Analogical Thinking, and Strategic Assumption Reversal to produce calibrated 2 Safe / 2 Balanced / 2 Bold portfolios, plus human-supplied idea submission, individual regeneration, and rejection logging.
3. **Module 3 — Strategic Evaluation & Devil’s Advocate:** 6-criterion, 18-subcriterion ordinal rubric (`0–4` or `N/A`) with deterministic scoring (`Sum / 12 × 100`), configurable normalized weights, incomplete-evidence protection (missing evidence is never converted to `0`), 6D radar chart, side-by-side comparison matrix, and a distinct adversarial Devil’s Advocate pass.
4. **Module 4 — Intelligent Refinement:** Natural-language feedback & constraint iteration with before-and-after criterion score comparisons, explicit strategic trade-off disclosures, and preserved version history.
5. **Module 5 — Concept Studio:** Operational partial prototypes with interactive 5-stage Customer Journey & Service Blueprints, partner mechanics, phased roadmaps, validation methods, and hypothetical GEO opportunities.
6. **Module 6 — Strategy Report:** Executive dossier with clean light-paper print layout (`@media print`), Markdown export, and structured JSON session export.
7. **Module 7 — Experiment Lab:** Academic Human–AI creativity workbench comparing ordinary direct-prompt baselines against individual techniques and the adaptive engine, including Blind Review Mode (concealing techniques & AI scores until human ratings are recorded) and CSV/JSON dataset exports.

---

## Environment Variables

Configure these variables on the server (never expose secrets in frontend `VITE_*` variables). See `.env.example` for placeholders:

| Variable | Required | Default | Description |
| :--- | :--- | :--- | :--- |
| `GEMINI_API_KEY` | Yes | — | Google Gemini API key accessed exclusively server-side. |
| `GEMINI_MODEL` | No | `gemini-4-hydrogen` | Server-side Gemini model identifier. |
| `TEAM_ACCESS_PASSCODE` | No | `""` | Optional shared team passcode enforcing server-side Bearer auth across `/api/ai/*`. |
| `API_TIMEOUT_MS` | No | `120000` | Timeout in milliseconds for upstream Gemini calls. |
| `SESSION_SECRET` | No | Random per boot | HMAC signing secret for team access session tokens. |
| `PORT` | No | `3000` | HTTP server port for Node/Express runtime. |

---

## Local Development

```bash
npm install
cp .env.example .env
# Set GEMINI_API_KEY in .env
npm run dev
```

The application serves both the Vite frontend and `/api/*` backend routes on `http://localhost:3000`.

### Unit Tests & Verification

```bash
npm run test
npx tsx --test server/workflows.test.ts
npm run lint
npm run build
```

---

## GitHub Export & Vercel Deployment

This repository includes `vercel.json` and a Vercel serverless entrypoint at `api/index.ts` wrapping the Express API app (`server/app.ts`).

1. Push the repository to GitHub (`.env*` files are excluded via `.gitignore`; only `.env.example` is committed).
2. Import the repository into **Vercel**.
3. Configure Build & Output settings (also codified in `vercel.json`):
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
4. Add Environment Variables in Vercel Project Settings:
   - `GEMINI_API_KEY` (Encrypted / Production & Preview)
   - `GEMINI_MODEL` (optional, e.g., `gemini-4-hydrogen`)
   - `TEAM_ACCESS_PASSCODE` (recommended for shared deployments to restrict API quota usage)
   - `SESSION_SECRET` (recommended persistent random 32+ char secret in serverless environments so HMAC Bearer tokens validate across cold starts)
5. Deploy. Vercel routes `/api/(.*)` to `api/index.ts` with a 300s function timeout and serves the Vite SPA from `dist/`.

---

## Security, Quotas & Cost Controls

- **Zero Client Secret Exposure:** `GEMINI_API_KEY` is read exclusively in `server/config.ts` and never bundled into `dist/`.
- **Prompt Injection Defense:** Retrieved Google Search grounding snippets are wrapped inside `<untrusted_research_data>` delimiters and prompts instruct Gemini to treat web text strictly as passive data.
- **Citation Integrity:** `filterValidSourceIds` restricts structured claims and evaluations to cite only real source IDs returned by `groundingMetadata.groundingChunks`.
- **Serverless Access Protection:** Set `TEAM_ACCESS_PASSCODE` in production/Vercel rather than relying on in-memory rate limiters (which do not persist across serverless instances). Combined with Google Cloud API key quota caps in Google AI Studio / GCP Console, this bounds API spend for V1 academic/team prototypes.
- **No Silent Mock Fallbacks:** Upstream Gemini key, quota, model, or timeout failures return structured HTTP errors with actionable retry controls while preserving browser-local session inputs.
