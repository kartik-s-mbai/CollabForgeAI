# CollabForgeAI — Development Changelog

## V1.0.0 — Initial Prototype Release

### Prompt & Rubric Versions
- **Scoring Rubric:** `v1.0.0` (6 criteria, 18 subcriteria, explicit anchors for `0, 1, 2, 3, 4, N/A`; default weights `25/20/20/15/10/10`)
- **Discovery Questions:** `discovery-v1.1.0`
- **Brand Research & Contradiction Analysis:** `research-v1.1.0`
- **Creativity Technique Selection:** `technique-v1.0.0`
- **Collaboration Portfolio Generation:** `ideation-v1.2.0`
- **Experimental Baseline Prompt:** `baseline-v1.0.0`
- **Grounded Evaluation Research:** `eval-research-v1.1.0`
- **Structured Subcriterion Evaluation:** `eval-scoring-v1.2.0-v1.0.0`
- **Strategic Devil's Advocate:** `devils-advocate-v1.1.0`
- **Intelligent Refinement:** `refinement-v1.1.0`
- **Concept Studio Prototype:** `prototype-v1.1.0`
- **Strategy Report Synthesis:** `report-v1.0.0`

### Implementation Decisions
1. **Two-Stage Grounded Research & Structured Scoring:** Separated `googleSearch` grounding calls from `responseSchema` structured JSON synthesis so every source URL originates strictly from `groundingMetadata.groundingChunks` and cannot be fabricated during JSON generation.
2. **Deterministic Scoring Engine (`src/core/scoring.ts`):** All criterion and composite scores are calculated in TypeScript rather than relying on LLM arithmetic. Missing subcriteria (`null` / `N/A`) never convert to zero, never redistribute weights silently, and suppress definitive overall rankings when weighted criteria are incomplete.
3. **Dual Deployment Architecture:** Runs as a single-port Express + Vite server (`server.ts`) for Google AI Studio preview and local Node execution, and exports the Express app via `api/index.ts` + `vercel.json` for serverless deployment on Vercel.
4. **Browser-Local Persistence:** Session state persists in `localStorage` with JSON export/import and explicit single-browser scope disclosures, avoiding database/auth complexity for V1.

### Known Limitations
- **Academic Prototype Scope:** Generated concepts, market assessments, and GEO opportunities are hypothetical strategic analyses and do not constitute empirical market validation or guaranteed AI answer-engine visibility.
- **Serverless Statelessness:** Without `SESSION_SECRET` configured on Vercel, ephemeral per-process HMAC secrets reset across serverless cold starts (set `SESSION_SECRET` alongside `TEAM_ACCESS_PASSCODE` in production).
- **Web Search Availability:** Some niche private companies may return limited Google Search grounding chunks, resulting in `N/A` subcriterion ratings and `Low` / `Insufficient Evidence` confidence disclosures.
