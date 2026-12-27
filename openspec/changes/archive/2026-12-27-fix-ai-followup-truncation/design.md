# Design

- `extractGeminiText` joins all non-thought `text` parts with `""`, falling back to joining all `text` parts only if no non-thought text part exists.
- `callGeminiFollowUp` raises `maxOutputTokens` to `4096` to accommodate Nepali Devanagari tokenization and Gemini internal thought tokens while avoiding unbounded responses.
- When `candidates[0].finishReason === "MAX_TOKENS"`, the backend logs a warning with the model and language for visibility.
