# CollabForgeAI Standardized Experimental Briefs

This directory stores version-controlled standardized experimental briefs used for repeatable, controlled comparisons in the CollabForgeAI Experiment Lab.

## Policy

- No default experimental brief is pre-invented here. Teams author and agree on their own standardized experimental brief(s) before committing JSON files into this directory.
- The existing Aesop sample brief inside the application remains unchanged as a quick demonstration fixture and is kept separate from team experimental briefs.

## Workflow

1. Configure your agreed Business Brief in **Discover** (or load an existing brief).
2. Open **Experiment Lab** -> **Standardized Experimental Briefs**.
3. Assign a stable `briefId` (for example, `team-exp-brief-01`), semantic `version` (for example, `v1.0`), descriptive `title`, and optional protocol `notes`.
4. Click **Export Brief JSON** to download a schema-validated `collabforgeai-standardized-brief-v1` file.
5. Commit the exported JSON file into `experiments/briefs/` (for example, `experiments/briefs/team-exp-brief-01-v1.0.json`).
6. Any team member can import that JSON file in **Experiment Lab** to load the exact brief into their workspace and automatically tag every experiment run with `briefId` and `briefVersion`.

## JSON Schema (`collabforgeai-standardized-brief-v1`)

```json
{
  "schemaVersion": "collabforgeai-standardized-brief-v1",
  "briefId": "team-exp-brief-01",
  "version": "v1.0",
  "title": "Agreed Experimental Brief Title",
  "notes": "Optional study protocol notes or cohort constraints.",
  "updatedAt": "2026-01-01T00:00:00.000Z",
  "brief": {
    "primaryBrand": "Brand Name",
    "brandWebsite": "https://example.com",
    "businessObjective": "Clear strategic objective...",
    "targetAudience": "Target segment...",
    "targetAudienceUnknown": false,
    "geographicMarket": "Target region...",
    "geographicMarketUnknown": false,
    "budgetRange": "$250k to $500k",
    "budgetFlexibility": "moderately-flexible",
    "timeRequirements": "6-month pilot",
    "riskTolerance": "Balanced",
    "collaborationType": "open",
    "brandValuesAndConstraints": "Non-negotiable guardrails...",
    "additionalContext": ""
  }
}
```
