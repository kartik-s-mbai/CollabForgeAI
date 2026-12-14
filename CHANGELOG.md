# CollabForgeAI: Development Changelog

## V2.2.1: Final Quality Assurance & Reliability Patch

### Key Corrections & Safeguards
- **Accurate Strategic Criterion Labeling:** Every evaluation strength, risk, and recommended action now maps to its true originating criterion and subcriterion (`criterionIds` / `subcriterionIds`) across Evaluate, Devil's Advocate, Refine, and Report, with multi-criterion display and `"General Strategic Finding"` fallback rather than arbitrary index assignment or defaulting to `Brand Compatibility`.
- **Conservative 10-Category Source Classification & Excerpt Fidelity:** Upgraded deterministic source classification to 10 categories (`Peer-reviewed academic research`, `Academic institution publications`, `Government and institutional publications`, `Official company publications`, `Established media and trade publications`, `Specialist publications and blogs`, `Collaborative reference sources`, `Commercial and affiliate publications`, `Forums and social media`, `Unclassified sources`), preventing Wikipedia, cashback/affiliate retailers, or opaque redirects from being misclassified. Added safe inline Markdown rendering (`SafeInlineMarkdown`) without `dangerouslySetInnerHTML` and prevented shared multi-source AI synthesis from duplicating beneath multiple source cards.
- **Strict Creativity Technique Attribution:** Validated all technique IDs against recognized CollabForgeAI identifiers (mapping unrecognized/fabricated names to `'unverified'`) and separated `Creativity Methodology`, `Contributing Technique(s)`, `Creative Mechanism`, and `Ideation Origin` across Ideate, comparison views, and Report.
- **Evaluation Preservation, Confirmation & History Comparison:** Added confirmation dialogs before full and targeted reassessments, preserved all prior evaluations in `session.evaluationHistory` with full metadata and change-context comparison (`Concept Refinement`, `Evidence Update`, `Targeted Criterion Reassessment`, `Repeated Assessment (Unchanged Concept)`), and kept current evaluations visible while requests run or fail.
- **Targeted Reassessment Efficiency & Quota Recovery:** Targeted single-criterion reassessment now reuses existing evaluation/brand/concept sources and user-provided evidence by default (1 Gemini API call instead of 2) with an opt-in checkbox for fresh search, leaves all 5 unaffected criteria intact, and distinguishes temporary `RATE_LIMITED` (retryable with `Retry-After`) from `QUOTA_EXCEEDED` / `BILLING_ERROR` (non-retryable; automatic retries halted immediately).
- **Accurate Status, Unknown Counts, Consecutive Report Numbering & Complete 6-Concept Demo:** Removed fabricated progress indicators in `AiLoadingPanel`, separated `Answered` vs. `Marked Unknown` counts in Discover, enforced strictly consecutive `01..N` section numbering in Report UI and Markdown export, and expanded the offline Saved Demonstration Session to a complete 6-concept portfolio (2 Safe, 2 Balanced, 2 Bold) with v1-to-v2 refinement and evaluation history snapshots.

## V2.2.0: Visual Brand Recognition, Progressive Disclosure & Concise Executive Presentation

### Key Additions
- **Authentic Brand Logo Integration:** Added free server-side logo proxy (`/api/brand-logo` in `server/brandLogo.ts` + `src/core/brandLogos.ts`) with domain resolution, memory + session caching, neutral light containers for Light/Dark legibility, side-by-side brand pairing (`×`), non-endorsement disclosures, and restrained initials fallbacks without broken images or paid subscriptions. Displayed across Discover, Ideate cards & comparisons, Evaluate, Devil's Advocate, Refine proposals, Concept Studio prototypes, and Strategy Reports.
- **Individually Expandable Strategic Findings (Levels 1/2/3):** Introduced `ExpandableFinding` and `ExpandableFindingList` powered by pure zero-API summary derivation (`src/core/presentation.ts`) so every key finding, strength, risk, and next action renders as a concise ~10 to 20 word bullet that expands individually to inspect full reasoning, supporting/contradictory evidence, citations, and assumptions.
- **Redesigned Collaboration Cards & Side-by-Side Comparison:** Simplified default cards to brand logo pair, concise metadata line, 1 to 2 sentence summary, up to 3 expandable findings, 1 primary CTA (`Evaluate Concept`), compact secondary controls, and 8 separate Level-3 detail accordions, plus multi-concept comparison in Ideate.
- **Versioned Concise Executive Prompts:** Added executive conciseness guidance to `UNTRUSTED_DATA_DEFENSE` and bumped `PROMPT_VERSIONS` (`discovery-v1.2.0`, `research-v1.2.0`, `ideation-v2.2.0`, `baseline-v1.2.0`, `collab-expand-v2.2.0`, `eval-scoring-v2.2.0-v1.0.0`, `eval-criterion-v1.2.0-v1.0.0`, `devils-advocate-v1.2.0`, `refinement-v2.2.0`, `prototype-v2.2.0`, `report-v2.2.0`) to preserve experimental comparability.

## V2.1.0: Source Quality, Evidence Credibility, Blind Rating Packs & Experimental Rigor

### Key Additions
- **Source Quality & Evidence Credibility:** Added conservative 7-category source classification (`Academic and peer-reviewed research`, `Government and institutional publications`, `Official company publications`, `Established media and trade publications`, `Specialist blogs and publications`, `Forums and social media`, `Unclassified or insufficient information`) without over-inferring obscured redirect URLs.
- **Claim-Level Evidence Quality & High-Score Guardrail:** Added 6-factor claim-level evidence quality grading (`Source Authority`, `Relevance`, `Independence & Bias`, `Recency`, `Corroboration`, `Directness`, plus `Overall Strength`) and enforced a deterministic guardrail preventing `3` (Strong) or `4` (Exceptional) subcriterion scores when evidence is `Weak`, `Insufficient`, or uncorroborated.
- **Cross-Browser Anonymized Rating Packs:** Added Anonymized Rating Pack JSON export (shuffled `ANON-1..N`, condition-stripped) + separate Organizer Mapping JSON, standalone blind Reviewer Mode, and multi-reviewer descriptive dispersion merge (with explicit caveats on formal IRR vs. dispersion and prose inference).
- **Repeated Experimental Runs & Standardized Briefs:** Added sequential `Repeat x1 / x3 / x5` execution with confirmation prompts, immediate per-run persistence including failed runs and `rawOutputSnapshot`, mismatch warnings when comparing heterogeneous runs, and Standardized Experimental Brief management (`collabforgeai-standardized-brief-v1`).
- **Originality Precedent Checks & Quota Transparency:** Added expandable Originality & Precedent Check blocks linked to `comparableExistingCollaborations`, explicit zero-hit vs. unavailable search notices, pre-action API call count notices, and opt-in Saved Demo recovery on `QUOTA_EXCEEDED`.
- **UI & Typography Polish:** Fixed Discover constraint panel wrapping and removed em dashes / decorative en dashes across UI, reports, and prompts.

## V2.0.0: Consolidated Platform Upgrade

### Major Features & Intelligence Upgrades
- **Dual Theme System (Light Default `#F6F5F1` / `#FFFFFF` + Dark Mode):** Classroom/daylight-ready Light mode default with persistent switcher in workspace and landing views.
- **Enhanced Ideation Intelligence (`ideation-v2.0.0`):** Added Partner Replacement Check, Portfolio Creative Diversity checks, Brief Alignment & `timeRequirements` timeline conflict detection, expandable creativity technique attribution, and Undo restore for soft-deleted concepts.
- **Expanded Strategic Evaluation (`eval-scoring-v2.0.0-v1.0.0`):** Added Conditional Feasibility Assessment, Strategic Validation Plan (assumptions + low-cost tests + non-standard recommended metrics), 7-Stage Engagement & Business Outcome Framework, and contextual score/provenance tooltips.
- **Redesigned Intelligent Refinement (`refinement-v2.0.0`):** Clear `Auto-Refine`, `Guided Refinement`, and `Manual Revision` workflows with programmatic `Optimize` (partner locked), `Reimagine` (partner locked), and `Strategic Pivot` (branching allowed) scope enforcement, neutral live Guided input validation, and comparability warnings when rubric `N/A` coverage shifts.
- **Prototype Visual Blueprint & Report Redesign:** Added 5-stage horizontal Service Blueprint flow diagram in Prototype, upfront Executive Summary + collapsible dossier sections (`Expand All` & auto-expand on print) + stage-grouped sources in Report.
- **Saved Demonstration Session Mode:** Added one-click Saved Demo loader with unmistakable `"Saved Demonstration Data: Not Live Web Research"` provenance badge and `"Exit Demo & Keep Brief"` workflow.
- **Experiment Lab V2:** Added `experimentScope` (`full-platform` | `prompt-only-pilot`), execution duration & failed-run logging, 4 distinct blind Academic Evaluation Criteria (`Originality`, `Practicality`, `Integrative Depth`, `Relevance to Business Brief`), and per-run Human Ratings JSON export + multi-evaluator merge.

## V1.0.0: Initial Prototype Release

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
