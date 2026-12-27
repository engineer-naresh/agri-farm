# Proposal: Fix Truncated AI Follow-Up Responses

## Why
Clicking follow-up suggestion buttons (or sending follow-up questions) returned incomplete/half-cut replies because `extractGeminiText` only read the first text part and `callGeminiFollowUp` capped `maxOutputTokens` at `1024`, which was insufficient for Devanagari (Nepali) output plus thinking tokens.

## What Changes
- Updated `extractGeminiText` in `backend/src/feature/ai/ai.controllers.ts` to filter and concatenate all non-thought text parts instead of using `.find()`.
- Raised `callGeminiFollowUp` `maxOutputTokens` from `1024` to `4096`.
- Added a `finishReason === "MAX_TOKENS"` warning log and updated the system instruction to finish with a complete sentence.

## Impact
- No database or frontend changes required.
- Ensures complete follow-up replies in both Nepali and English.
