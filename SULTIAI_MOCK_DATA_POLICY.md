# SultiAI — Mock Data Policy

**Status: SYNTHETIC / MOCK — not actual collected data.**

## Purpose

The 100-record dataset is for **analysis-pipeline testing only**: Excel formulas, weighted means, frequencies, reliability/correlation scaffolding, and dashboard tables. It is **not** evidence that 100 real participants used SultiAI and must never be reported as study findings.

## What it is / is not

| It is | It is not |
|---|---|
| 100 synthetic records, `P001`–`P100` | Actual consented responses |
| Realistic rating variation and natural-style open answers | Verified participant testimony |
| A test fixture for statistical workflows | A basis for final capstone conclusions |
| Reproducible from a fixed seed | Anonymous "found" data with unknown origin |

## Compliance checklist

| Requirement | Status |
|---|---|
| 100 synthetic records with varied rating combinations | ✅ |
| Exact questionnaire structure: 25 items, approved codes, 1–5 / NA scale | ✅ |
| No forced target means or uniform distribution | ✅ |
| Ratings and written feedback internally consistent | ✅ |
| Natural variation in length, wording, sentiment | ✅ |
| Mock and actual data kept separate | ✅ `dataset_type = MOCK`, `Type = MOCK`, XLSX README sheet |
| Reproducible generation documented | ✅ Seed `20261130`, `npm run mock:survey` |

## Non-negotiable rules

1. Use the mock files only to test the analysis pipeline.
2. Do **not** merge mock records with actual collected responses.
3. Do **not** report mock means, frequencies, or themes as findings.
4. Do **not** remove `MOCK` labels, add real names/emails, or relabel records to look collected. Cosmetic changes do not change provenance.
5. Final findings must come from **verified, consented respondents** and be recomputed from the actual forms.

## Reproducibility

```powershell
npm run mock:survey
```

- Seed: `20261130`
- Generator: `scripts/generate-mock-survey.mjs`
- Outputs: `SULTIAI_MOCK_SURVEY_RESPONSES.md`, `.csv`, `.xlsx`

## Verification status

| Check | Status |
|---|---|
| Actual-data pipeline rejects MOCK records automatically | ✅ `scripts/validate-survey-data.mjs --mode=actual` rejects any `MOCK` / non-`ACTUAL` row and exits non-zero |
| 25 items and NA handling exactly match the approved questionnaire | ✅ Validator checks exact ordered header and `1–5 / NA` domain |
| Statistical calculations validated with independent test cases | ✅ Validator self-test uses hand-computed fixture values before reading the dataset |

Validate the mock file:

```powershell
npm run validate:survey -- SULTIAI_MOCK_SURVEY_RESPONSES.csv --mode=mock
```

When real data exists:

```powershell
npm run validate:survey -- path/to/actual-responses.csv --mode=actual
```

## Related files

- `SULTIAI_EVALUATION_FORM.md` — approved instrument
- `SULTIAI_MOCK_SURVEY_RESPONSES.md` — full mock report and policy
- `SULTIAI_MOCK_SURVEY_RESPONSES.csv` — machine-readable mock records
- `SULTIAI_MOCK_SURVEY_RESPONSES.xlsx` — Data + README sheets
- `scripts/generate-mock-survey.mjs` — deterministic generator
- `scripts/validate-survey-data.mjs` — schema, provenance, and stats validator
