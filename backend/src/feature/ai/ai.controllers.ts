import crypto from "node:crypto";
import type { Request, Response } from "express";
import { QueryTypes } from "sequelize";
import { sequelize } from "../../config/index.js";
import type { AuthenticatedRequest } from "../../shared/auth.middleware.js";
import { env } from "../../shared/env.js";
import {
  STORAGE_BUCKETS,
  type StorageObjectRef,
  deleteStoredObjectsQuietly,
  handleStorageError,
  resolveStoredObjectBytes,
  uploadPrivateObject,
} from "../../shared/object-storage.js";

const VALID_SEVERITIES = new Set(["LOW", "MEDIUM", "HIGH", "CRITICAL", "UNKNOWN"]);
const GEMINI_MODEL = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
const GEMINI_TTS_MODEL =
  process.env.GEMINI_TTS_MODEL?.trim() || "gemini-3.8-flash-lite-tts";
const GEMINI_TTS_VOICE = process.env.GEMINI_TTS_VOICE?.trim() || "Kore";
const MAX_TTS_TEXT_LENGTH = 4000;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ALLOWED_IMAGE_MIME_TYPES = new Set(["image/jpeg", "image/png"]);
const ALLOWED_AUDIO_MIME_MAP = new Map<string, string>([
  ["audio/webm", "audio/webm"],
  ["audio/ogg", "audio/ogg"],
  ["audio/mp4", "audio/mp4"],
  ["audio/m4a", "audio/mp4"],
  ["audio/x-m4a", "audio/mp4"],
  ["audio/mpeg", "audio/mp3"],
  ["audio/mp3", "audio/mp3"],
  ["audio/wav", "audio/wav"],
  ["audio/x-wav", "audio/wav"],
  ["audio/wave", "audio/wav"],
  ["audio/aac", "audio/aac"],
  ["audio/flac", "audio/flac"],
]);
const MAX_AUDIO_BYTES = 5 * 1024 * 1024;
const MAX_FOLLOW_UP_LENGTH = 2000;
const MAX_FOLLOW_UP_HISTORY = 20;
const MAX_FOLLOW_UP_INLINE_IMAGE_BYTES = 12 * 1024 * 1024;
const parsedMaxFollowUps = Number.parseInt(
  process.env.AI_MAX_FOLLOW_UP_MESSAGES ?? "",
  10
);
const MAX_FOLLOW_UP_TURNS =
  Number.isInteger(parsedMaxFollowUps) && parsedMaxFollowUps >= 0
    ? parsedMaxFollowUps
    : 2;

class GeminiRateLimitError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GeminiRateLimitError";
  }
}

type AiResponseLanguage = "ne" | "en";
type GeminiPart =
  | { text: string }
  | { inlineData: { mimeType: string; data: string } };
type GeminiContent = { role: "user" | "model"; parts: GeminiPart[] };

function extractGeminiText(raw: {
  candidates?: Array<{
    content?: { parts?: Array<{ text?: string; thought?: boolean }> };
    finishReason?: string;
  }>;
}): string {
  const partsList = raw.candidates?.[0]?.content?.parts ?? [];
  const visibleText = partsList
    .filter((p) => !p.thought && typeof p.text === "string")
    .map((p) => p.text ?? "")
    .join("");
  if (visibleText) return visibleText;
  return partsList.map((p) => (typeof p.text === "string" ? p.text : "")).join("");
}

function appendGeminiTurn(
  contents: GeminiContent[],
  role: "user" | "model",
  parts: GeminiPart[]
): void {
  if (parts.length === 0) return;
  const last = contents[contents.length - 1];
  if (last && last.role === role) {
    last.parts.push(...parts);
  } else {
    contents.push({ role, parts: [...parts] });
  }
}

function normalizeLanguage(value: unknown): AiResponseLanguage {
  return value === "en" ? "en" : "ne";
}

interface ParsedAiJson {
  severity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL" | "UNKNOWN";
  recommendTechnician: boolean;
  confidence: number | null;
  possibleProblem: string;
  observations: string;
  safeNextSteps: string;
  missingInformation: string;
}

function parseDataUrl(dataUrl: string): { mimeType: string; base64: string } | null {
  const match = /^data:(image\/(?:jpeg|png));base64,(.+)$/.exec(dataUrl);
  if (!match || !match[1] || !match[2]) return null;
  return { mimeType: match[1], base64: match[2] };
}

function parseAudioDataUrl(dataUrl: string): { mimeType: string; base64: string } | null {
  const match = /^data:(audio\/[a-z0-9.+-]+)(?:;[^,]*)?;base64,(.+)$/i.exec(dataUrl.trim());
  if (!match || !match[1] || !match[2]) return null;
  const rawMime = match[1].toLowerCase();
  const normalizedMime = ALLOWED_AUDIO_MIME_MAP.get(rawMime);
  if (!normalizedMime) return null;
  return { mimeType: normalizedMime, base64: match[2].replace(/\s+/g, "") };
}

async function callGeminiTranscribe(input: {
  mimeType: string;
  base64: string;
  language: AiResponseLanguage;
}): Promise<string> {
  const instruction =
    input.language === "ne"
      ? [
          "Transcribe the spoken audio accurately for an agricultural diagnosis app used by farmers in Nepal.",
          "Write Nepali speech in natural Devanagari script. If a word is clearly spoken in English (such as a crop variety or product name), write it naturally as spoken.",
          "Return ONLY the plain transcribed text with no quotes, labels, markdown, or extra commentary.",
          "If there is no intelligible speech (only silence or background noise), return an empty response.",
        ].join(" ")
      : [
          "Transcribe the spoken audio accurately for an agricultural diagnosis app used by farmers in Nepal.",
          "Write English speech in clear English, and if the speaker speaks Nepali, transcribe it accurately in Devanagari script without translating.",
          "Return ONLY the plain transcribed text with no quotes, labels, markdown, or extra commentary.",
          "If there is no intelligible speech (only silence or background noise), return an empty response.",
        ].join(" ");

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`;
  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [
        {
          parts: [
            { text: instruction },
            {
              inlineData: {
                mimeType: input.mimeType,
                data: input.base64,
              },
            },
          ],
        },
      ],
      generationConfig: {
        temperature: 0,
        maxOutputTokens: 1024,
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    if (res.status === 429) {
      throw new GeminiRateLimitError(
        `Gemini rate limit reached (429): ${errText.slice(0, 300)}`
      );
    }
    throw new Error(`Gemini transcribe API error (${res.status}): ${errText.slice(0, 300)}`);
  }

  const raw = (await res.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string; thought?: boolean }> };
    }>;
  };
  return extractGeminiText(raw).trim();
}

function formatAnswerText(fields: ParsedAiJson): string {
  return [
    `Possible problem: ${fields.possibleProblem}`,
    `Observations: ${fields.observations}`,
    `Safe next steps: ${fields.safeNextSteps}`,
    `Missing information: ${fields.missingInformation}`,
  ].join("\n");
}

function parseAnswerText(text: string | null): {
  possibleProblem: string;
  observations: string;
  safeNextSteps: string;
  missingInformation: string;
} {
  const fallback = {
    possibleProblem: "Preliminary assessment pending details.",
    observations: text ?? "No observations returned.",
    safeNextSteps: "Avoid unverified chemical dosages and consult a verified technician if symptoms worsen.",
    missingInformation: "Duration of symptoms and recent field/weather conditions.",
  };
  if (!text) return fallback;

  const extract = (label: string): string => {
    const regex = new RegExp(`${label}:\\s*([\\s\\S]*?)(?=\\n(?:Possible problem|Observations|Safe next steps|Missing information):|$)`, "i");
    const match = regex.exec(text);
    return match?.[1]?.trim() ?? "";
  };

  return {
    possibleProblem: extract("Possible problem") || fallback.possibleProblem,
    observations: extract("Observations") || fallback.observations,
    safeNextSteps: extract("Safe next steps") || fallback.safeNextSteps,
    missingInformation: extract("Missing information") || fallback.missingInformation,
  };
}

async function callGeminiDiagnosis(input: {
  cropName: string;
  subjectType: string;
  description: string;
  language: AiResponseLanguage;
  images: Array<{ mimeType: string; base64: string }>;
}): Promise<{ parsed: ParsedAiJson; raw: unknown }> {
  const languageInstruction =
    input.language === "ne"
      ? [
          "IMPORTANT LANGUAGE REQUIREMENT: Write all values for possibleProblem, observations, safeNextSteps, and missingInformation strictly in simple, natural, everyday Nepali (Devanagari script) that a local Nepali farmer can easily read and understand.",
          "Avoid difficult Sanskrit or overly academic words. Use common Nepali farming terms (e.g., पात, डाँठ, दाग, किरा, ढुसी, मल, पानी, लक्षण, प्रविधिज्ञ).",
          "Keep the JSON keys and the severity enum value (LOW, MEDIUM, HIGH, or CRITICAL) strictly in English.",
        ]
      : [
          "Write all values for possibleProblem, observations, safeNextSteps, and missingInformation in clear, simple English suitable for farmers in Nepal.",
        ];

  const prompt = [
    "You are an agricultural preliminary triage assistant for farmers in Nepal.",
    "Never claim a confirmed diagnosis. Recommend a verified technician for HIGH or CRITICAL cases.",
    ...languageInstruction,
    `Subject type: ${input.subjectType}`,
    `Crop/Animal: ${input.cropName}`,
    `Farmer description: ${input.description}`,
    "Respond ONLY with strict JSON (no markdown fences) matching this exact schema:",
    '{"severity":"LOW|MEDIUM|HIGH|CRITICAL","recommendTechnician":boolean,"confidence":number,"possibleProblem":"string","observations":"string","safeNextSteps":"string","missingInformation":"string"}',
  ].join("\n");

  const parts: Array<Record<string, unknown>> = [{ text: prompt }];
  for (const img of input.images) {
    parts.push({
      inlineData: {
        mimeType: img.mimeType,
        data: img.base64,
      },
    });
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`;
  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts }],
      generationConfig: {
        responseMimeType: "application/json",
        temperature: 0.2,
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Gemini API error (${res.status}): ${errText.slice(0, 300)}`);
  }

  const raw = (await res.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string; thought?: boolean }> };
    }>;
  };
  const text = extractGeminiText(raw) || "{}";
  const cleaned = text.replace(/^```(?:json)?\s*|\s*```$/g, "").trim();
  const obj = JSON.parse(cleaned) as Record<string, unknown>;

  const rawSeverity =
    typeof obj.severity === "string" ? obj.severity.toUpperCase() : "UNKNOWN";
  const severity = (
    VALID_SEVERITIES.has(rawSeverity) ? rawSeverity : "UNKNOWN"
  ) as ParsedAiJson["severity"];
  const recommendTechnician =
    typeof obj.recommendTechnician === "boolean"
      ? obj.recommendTechnician
      : severity === "HIGH" || severity === "CRITICAL";
  const confidence =
    typeof obj.confidence === "number" && obj.confidence >= 0 && obj.confidence <= 1
      ? obj.confidence
      : null;

  const isNepali = input.language === "ne";

  return {
    parsed: {
      severity,
      recommendTechnician,
      confidence,
      possibleProblem:
        typeof obj.possibleProblem === "string" && obj.possibleProblem.trim()
          ? obj.possibleProblem.trim()
          : isNepali
            ? "सम्भावित समस्याको लागि थप जाँच आवश्यक छ।"
            : "Possible issue requires further inspection.",
      observations:
        typeof obj.observations === "string" && obj.observations.trim()
          ? obj.observations.trim()
          : input.description,
      safeNextSteps:
        typeof obj.safeNextSteps === "string" && obj.safeNextSteps.trim()
          ? obj.safeNextSteps.trim()
          : isNepali
            ? "अवस्था नजिकबाट हेर्नुहोस् र कुनै पनि औषधि वा विषादी हाल्नुअघि प्रमाणित कृषि प्रविधिज्ञसँग सल्लाह लिनुहोस्।"
            : "Monitor closely and consult a verified technician before applying treatments.",
      missingInformation:
        typeof obj.missingInformation === "string" && obj.missingInformation.trim()
          ? obj.missingInformation.trim()
          : isNepali
            ? "लक्षण सुरु भएको समय र हालको मौसम वा पानी/दाना परिवर्तनको जानकारी।"
            : "Duration of symptoms and recent weather or feed changes.",
    },
    raw,
  };
}

async function callGeminiFollowUp(input: {
  cropName: string;
  subjectType: string;
  initialDescription: string;
  initialAnswerText: string | null;
  images: Array<{ mimeType: string; fileData: Buffer }>;
  history: Array<{ sender: "FARMER" | "AI"; content: string }>;
  userMessage: string;
  language: AiResponseLanguage;
}): Promise<string> {
  const languageRule =
    input.language === "ne"
      ? "Always reply strictly in simple, natural everyday Nepali (Devanagari script) that a local Nepali farmer can easily read and understand. Avoid difficult Sanskrit or overly academic words."
      : "Always reply in clear, simple English suitable for farmers in Nepal.";

  const systemText = [
    "You are a helpful agricultural preliminary triage assistant continuing a follow-up conversation with a farmer in Nepal.",
    "Never claim a confirmed diagnosis or prescribe unverified chemical dosages. Recommend booking a verified technician if symptoms worsen, spread quickly, or appear severe/urgent.",
    "Keep replies practical, concise, direct to the farmer's follow-up question, and easy to read (short paragraphs or simple plain-text bullet points using '- '). Always complete your full thought and end with a finished sentence.",
    languageRule,
  ].join("\n");

  const contents: GeminiContent[] = [];
  const initialParts: GeminiPart[] = [
    {
      text: [
        `Initial diagnosis case context:`,
        `Subject type: ${input.subjectType}`,
        `Crop/Animal: ${input.cropName}`,
        `Farmer description: ${input.initialDescription}`,
      ].join("\n"),
    },
  ];

  let totalImageBytes = 0;
  for (const img of input.images) {
    if (!ALLOWED_IMAGE_MIME_TYPES.has(img.mimeType)) continue;
    if (totalImageBytes + img.fileData.length > MAX_FOLLOW_UP_INLINE_IMAGE_BYTES) {
      continue;
    }
    totalImageBytes += img.fileData.length;
    initialParts.push({
      inlineData: {
        mimeType: img.mimeType,
        data: img.fileData.toString("base64"),
      },
    });
  }
  appendGeminiTurn(contents, "user", initialParts);

  if (input.initialAnswerText && input.initialAnswerText.trim()) {
    appendGeminiTurn(contents, "model", [
      { text: input.initialAnswerText.trim() },
    ]);
  }

  for (const msg of input.history.slice(-MAX_FOLLOW_UP_HISTORY)) {
    if (!msg.content.trim()) continue;
    appendGeminiTurn(contents, msg.sender === "FARMER" ? "user" : "model", [
      { text: msg.content.trim() },
    ]);
  }

  appendGeminiTurn(contents, "user", [{ text: input.userMessage }]);

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`;
  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: systemText }],
      },
      contents,
      generationConfig: {
        temperature: 0.4,
        maxOutputTokens: 4096,
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    if (res.status === 429) {
      throw new GeminiRateLimitError(
        `Gemini rate limit reached (429): ${errText.slice(0, 300)}`
      );
    }
    throw new Error(`Gemini follow-up API error (${res.status}): ${errText.slice(0, 300)}`);
  }

  const raw = (await res.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string; thought?: boolean }> };
      finishReason?: string;
    }>;
  };
  const finishReason = raw.candidates?.[0]?.finishReason;
  if (finishReason === "MAX_TOKENS") {
    console.warn(
      `Gemini follow-up response hit MAX_TOKENS limit (model=${GEMINI_MODEL}, language=${input.language}).`
    );
  }
  const reply = extractGeminiText(raw).trim();
  if (!reply) {
    throw new Error("Gemini returned an empty follow-up response.");
  }
  return reply;
}

export async function listCrops(
  _req: Request,
  res: Response
): Promise<void> {
  try {
    const rows = await sequelize.query<{
      id: string;
      code: string;
      name: string;
      subject_type: string;
    }>(
      `
      SELECT id, code, name, subject_type::text AS subject_type
      FROM crops
      WHERE is_active = true
      ORDER BY subject_type ASC, (code LIKE 'OTHER_%') ASC, name ASC
      `,
      { type: QueryTypes.SELECT }
    );

    res.status(200).json({
      crops: rows.map((r) => ({
        id: r.id,
        code: r.code,
        name: r.name,
        subjectType: r.subject_type,
      })),
    });
  } catch (error) {
    console.error("List crops error:", error);
    res.status(500).json({ message: "Failed to load crop catalog." });
  }
}

export async function createAiRequest(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const farmerId = req.auth?.sub;
  if (!farmerId) {
    res.status(401).json({ message: "Authentication required." });
    return;
  }

  const body = req.body as
    | {
        cropCode?: unknown;
        description?: unknown;
        images?: unknown;
        language?: unknown;
      }
    | undefined;

  const cropCode =
    typeof body?.cropCode === "string" ? body.cropCode.trim().toUpperCase() : "";
  const description =
    typeof body?.description === "string" ? body.description.trim() : "";
  const language = normalizeLanguage(body?.language);
  const rawImages = Array.isArray(body?.images) ? body.images : [];

  if (!cropCode) {
    res.status(400).json({ message: "Please select a crop or animal type." });
    return;
  }
  if (!description) {
    res.status(400).json({ message: "Please describe your problem." });
    return;
  }
  if (rawImages.length === 0 || rawImages.length > 5) {
    res.status(400).json({ message: "Please upload between 1 and 5 PNG/JPEG photos." });
    return;
  }

  const images: Array<{ name: string; mimeType: string; base64: string; sizeBytes: number }> = [];
  for (const img of rawImages) {
    if (typeof img !== "object" || img === null) continue;
    const item = img as Record<string, unknown>;
    const name = typeof item.name === "string" ? item.name.trim() : "photo.jpg";
    const dataUrl = typeof item.dataUrl === "string" ? item.dataUrl : "";
    const parsed = parseDataUrl(dataUrl);
    if (!parsed) {
      res.status(400).json({ message: `${name}: only valid PNG and JPEG images are allowed.` });
      return;
    }
    const sizeBytes = Math.ceil((parsed.base64.length * 3) / 4);
    if (sizeBytes <= 0 || sizeBytes > 10 * 1024 * 1024) {
      res.status(400).json({ message: `${name}: exceeds 10 MB limit.` });
      return;
    }
    images.push({ name, mimeType: parsed.mimeType, base64: parsed.base64, sizeBytes });
  }

  if (images.length === 0) {
    res.status(400).json({ message: "At least 1 valid image is required." });
    return;
  }

  const [crop] = await sequelize.query<{
    id: string;
    code: string;
    name: string;
    subject_type: string;
  }>(
    `SELECT id, code, name, subject_type::text AS subject_type FROM crops WHERE code = :cropCode AND is_active = true LIMIT 1`,
    { replacements: { cropCode }, type: QueryTypes.SELECT }
  );

  if (!crop) {
    res.status(400).json({
      message: `Crop "${cropCode}" is not available in the database catalog yet. Please add crops to the Supabase "crops" table first.`,
    });
    return;
  }

  const uploadedObjects: StorageObjectRef[] = [];
  const transaction = await sequelize.transaction();
  let requestId = "";
  try {
    const [inserted] = await sequelize.query<{ id: string }>(
      `
      INSERT INTO ai_requests (id, farmer_id, crop_id, description, status, created_at, updated_at)
      VALUES (gen_random_uuid(), :farmerId, :cropId, :description, 'AI_PROCESSING', NOW(), NOW())
      RETURNING id
      `,
      {
        replacements: { farmerId, cropId: crop.id, description },
        type: QueryTypes.SELECT,
        transaction,
      }
    );
    requestId = inserted?.id ?? "";

    for (const img of images) {
      const safeName = img.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120);
      const fileData = Buffer.from(img.base64, "base64");
      const storageKey = `${requestId}/${crypto.randomUUID()}_${safeName}`;
      const stored = await uploadPrivateObject({
        bucket: STORAGE_BUCKETS.AI_REQUEST_IMAGES,
        key: storageKey,
        buffer: fileData,
        contentType: img.mimeType,
      });
      uploadedObjects.push(stored);

      await sequelize.query(
        `
        INSERT INTO ai_request_images (
          id, ai_request_id, storage_bucket, storage_key, mime_type, size_bytes, file_data, created_at
        )
        VALUES (
          gen_random_uuid(), :requestId, :storageBucket, :storageKey, :mimeType, :sizeBytes, NULL, NOW()
        )
        `,
        {
          replacements: {
            requestId,
            storageBucket: stored.bucket,
            storageKey: stored.key,
            mimeType: img.mimeType,
            sizeBytes: fileData.length,
          },
          transaction,
        }
      );
    }

    await transaction.commit();
  } catch (error) {
    await transaction.rollback();
    await deleteStoredObjectsQuietly(uploadedObjects);
    handleStorageError(res, error, "Failed to create AI diagnosis request.");
    return;
  }

  try {
    const { parsed, raw } = await callGeminiDiagnosis({
      cropName: crop.name,
      subjectType: crop.subject_type,
      description,
      language,
      images: images.map((i) => ({ mimeType: i.mimeType, base64: i.base64 })),
    });

    const answerText = formatAnswerText(parsed);
    const nextStatus = parsed.recommendTechnician
      ? "TECHNICIAN_RECOMMENDED"
      : "AI_COMPLETED";

    await sequelize.query(
      `
      INSERT INTO ai_responses (
        id, ai_request_id, provider, model, prompt_version, answer_text,
        severity, recommend_technician, confidence, status, raw_response, created_at
      )
      VALUES (
        gen_random_uuid(), :requestId, 'GEMINI', :model, :promptVersion, :answerText,
        :severity, :recommendTechnician, :confidence, 'SUCCESS', CAST(:raw AS jsonb), NOW()
      )
      `,
      {
        replacements: {
          requestId,
          model: GEMINI_MODEL,
          promptVersion: language === "ne" ? "v2-ne" : "v2-en",
          answerText,
          severity: parsed.severity,
          recommendTechnician: parsed.recommendTechnician,
          confidence: parsed.confidence,
          raw: JSON.stringify(raw),
        },
      }
    );

    await sequelize.query(
      `UPDATE ai_requests SET status = :status, updated_at = NOW() WHERE id = :requestId`,
      { replacements: { status: nextStatus, requestId } }
    );

    res.status(201).json({
      id: requestId,
      status: nextStatus,
      severity: parsed.severity,
      recommendTechnician: parsed.recommendTechnician,
      confidence: parsed.confidence,
      fields: {
        possibleProblem: parsed.possibleProblem,
        observations: parsed.observations,
        safeNextSteps: parsed.safeNextSteps,
        missingInformation: parsed.missingInformation,
      },
    });
  } catch (error) {
    console.error("Gemini diagnosis error:", error);
    await sequelize.query(
      `UPDATE ai_requests SET status = 'FAILED', updated_at = NOW() WHERE id = :requestId`,
      { replacements: { requestId } }
    ).catch(() => {});
    res.status(502).json({
      id: requestId,
      message: "AI analysis failed. Your request was saved and you can book a technician directly.",
    });
  }
}

export async function listMyAiRequests(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const farmerId = req.auth?.sub;
  if (!farmerId) {
    res.status(401).json({ message: "Authentication required." });
    return;
  }

  try {
    const rows = await sequelize.query<{
      id: string;
      crop_code: string;
      crop_name: string;
      subject_type: string;
      description: string;
      status: string;
      farmer_approved_at: Date | null;
      created_at: Date;
      severity: string | null;
      recommend_technician: boolean | null;
      answer_text: string | null;
      image_count: string;
    }>(
      `
      SELECT
        ar.id,
        c.code AS crop_code,
        c.name AS crop_name,
        c.subject_type::text AS subject_type,
        ar.description,
        ar.status::text AS status,
        ar.farmer_approved_at,
        ar.created_at,
        rsp.severity::text AS severity,
        rsp.recommend_technician,
        rsp.answer_text,
        (SELECT COUNT(*)::text FROM ai_request_images img WHERE img.ai_request_id = ar.id) AS image_count
      FROM ai_requests ar
      JOIN crops c ON c.id = ar.crop_id
      LEFT JOIN ai_responses rsp ON rsp.ai_request_id = ar.id
      WHERE ar.farmer_id = :farmerId
      ORDER BY ar.created_at DESC
      `,
      { replacements: { farmerId }, type: QueryTypes.SELECT }
    );

    res.status(200).json({
      requests: rows.map((r) => ({
        id: r.id,
        cropCode: r.crop_code,
        cropName: r.crop_name,
        subjectType: r.subject_type,
        description: r.description,
        status: r.status,
        approvedAt: r.farmer_approved_at,
        createdAt: r.created_at,
        severity: r.severity ?? "UNKNOWN",
        recommendTechnician: Boolean(r.recommend_technician),
        answerText: r.answer_text ?? "",
        fields: parseAnswerText(r.answer_text),
        imageCount: Number(r.image_count ?? 0),
      })),
    });
  } catch (error) {
    console.error("List AI requests error:", error);
    res.status(500).json({ message: "Failed to load AI diagnosis history." });
  }
}

export async function getAiRequestById(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const farmerId = req.auth?.sub;
  const id = typeof req.params.id === "string" ? req.params.id : "";
  if (!farmerId) {
    res.status(401).json({ message: "Authentication required." });
    return;
  }
  if (!UUID_REGEX.test(id)) {
    res.status(400).json({ message: "Invalid AI diagnosis ID." });
    return;
  }

  try {
    const [row] = await sequelize.query<{
      id: string;
      crop_code: string;
      crop_name: string;
      subject_type: string;
      description: string;
      status: string;
      farmer_approved_at: Date | null;
      created_at: Date;
      severity: string | null;
      recommend_technician: boolean | null;
      confidence: string | null;
      answer_text: string | null;
    }>(
      `
      SELECT
        ar.id,
        c.code AS crop_code,
        c.name AS crop_name,
        c.subject_type::text AS subject_type,
        ar.description,
        ar.status::text AS status,
        ar.farmer_approved_at,
        ar.created_at,
        rsp.severity::text AS severity,
        rsp.recommend_technician,
        rsp.confidence::text AS confidence,
        rsp.answer_text
      FROM ai_requests ar
      JOIN crops c ON c.id = ar.crop_id
      LEFT JOIN ai_responses rsp ON rsp.ai_request_id = ar.id
      WHERE ar.id = :id AND ar.farmer_id = :farmerId
      LIMIT 1
      `,
      { replacements: { id, farmerId }, type: QueryTypes.SELECT }
    );

    if (!row) {
      res.status(404).json({ message: "AI diagnosis request not found." });
      return;
    }

    const images = await sequelize.query<{
      id: string;
      storage_bucket: string;
      storage_key: string;
      mime_type: string;
      size_bytes: string;
      has_file: boolean;
    }>(
      `
      SELECT id, storage_bucket, storage_key, mime_type, size_bytes::text AS size_bytes,
             (file_data IS NOT NULL OR (storage_bucket IS NOT NULL AND storage_key IS NOT NULL)) AS has_file
      FROM ai_request_images
      WHERE ai_request_id = :id
      ORDER BY created_at ASC
      `,
      { replacements: { id }, type: QueryTypes.SELECT }
    );

    const messages = await sequelize.query<{
      id: string;
      sender: "FARMER" | "AI";
      content: string;
      created_at: Date;
    }>(
      `
      SELECT id, sender, content, created_at
      FROM ai_messages
      WHERE ai_request_id = :id
      ORDER BY created_at ASC
      `,
      { replacements: { id }, type: QueryTypes.SELECT }
    );

    const farmerFollowUpsUsed = messages.filter((msg) => msg.sender === "FARMER").length;

    res.status(200).json({
      request: {
        id: row.id,
        cropCode: row.crop_code,
        cropName: row.crop_name,
        subjectType: row.subject_type,
        description: row.description,
        status: row.status,
        approvedAt: row.farmer_approved_at,
        createdAt: row.created_at,
        severity: row.severity ?? "UNKNOWN",
        recommendTechnician: Boolean(row.recommend_technician),
        confidence: row.confidence ? Number(row.confidence) : null,
        answerText: row.answer_text ?? "",
        fields: parseAnswerText(row.answer_text),
        images: images.map((img) => ({
          id: img.id,
          name: img.storage_key.split("/").pop() ?? "photo",
          bucket: img.storage_bucket,
          mimeType: img.mime_type,
          sizeBytes: Number(img.size_bytes),
          hasFile: Boolean(img.has_file),
        })),
        messages: messages.map((msg) => ({
          id: msg.id,
          sender: msg.sender,
          content: msg.content,
          createdAt: msg.created_at,
        })),
        maxFollowUpMessages: MAX_FOLLOW_UP_TURNS,
        remainingFollowUps: Math.max(0, MAX_FOLLOW_UP_TURNS - farmerFollowUpsUsed),
      },
    });
  } catch (error) {
    console.error("Get AI request error:", error);
    res.status(500).json({ message: "Failed to load AI diagnosis." });
  }
}

export async function postAiFollowUpMessage(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const farmerId = req.auth?.sub;
  const id = typeof req.params.id === "string" ? req.params.id : "";
  if (!farmerId) {
    res.status(401).json({ message: "Authentication required." });
    return;
  }
  if (!UUID_REGEX.test(id)) {
    res.status(400).json({ message: "Invalid AI diagnosis ID." });
    return;
  }

  const body = req.body as
    | {
        message?: unknown;
        language?: unknown;
      }
    | undefined;

  const message =
    typeof body?.message === "string" ? body.message.trim() : "";
  const language = normalizeLanguage(body?.language);

  if (!message) {
    res.status(400).json({ message: "Please enter a follow-up question." });
    return;
  }
  if (message.length > MAX_FOLLOW_UP_LENGTH) {
    res.status(400).json({
      message: `Message is too long (maximum ${MAX_FOLLOW_UP_LENGTH} characters).`,
    });
    return;
  }

  try {
    const [aiReq] = await sequelize.query<{
      id: string;
      crop_name: string;
      subject_type: string;
      description: string;
      answer_text: string | null;
    }>(
      `
      SELECT
        ar.id,
        c.name AS crop_name,
        c.subject_type::text AS subject_type,
        ar.description,
        rsp.answer_text
      FROM ai_requests ar
      JOIN crops c ON c.id = ar.crop_id
      LEFT JOIN ai_responses rsp ON rsp.ai_request_id = ar.id
      WHERE ar.id = :id AND ar.farmer_id = :farmerId
      LIMIT 1
      `,
      { replacements: { id, farmerId }, type: QueryTypes.SELECT }
    );

    if (!aiReq) {
      res.status(404).json({ message: "AI diagnosis request not found." });
      return;
    }

    const storedImages = await sequelize.query<{
      storage_bucket: string | null;
      storage_key: string | null;
      mime_type: string | null;
      file_data: Buffer | null;
    }>(
      `
      SELECT storage_bucket, storage_key, mime_type, file_data
      FROM ai_request_images
      WHERE ai_request_id = :id
      ORDER BY created_at ASC
      LIMIT 5
      `,
      { replacements: { id }, type: QueryTypes.SELECT }
    );

    const history = await sequelize.query<{
      sender: "FARMER" | "AI";
      content: string;
    }>(
      `
      SELECT sender, content
      FROM ai_messages
      WHERE ai_request_id = :id
      ORDER BY created_at ASC
      `,
      { replacements: { id }, type: QueryTypes.SELECT }
    );

    const farmerTurnsUsed = history.filter((m) => m.sender === "FARMER").length;
    if (farmerTurnsUsed >= MAX_FOLLOW_UP_TURNS) {
      res.status(429).json({
        message: `You have reached the limit of ${MAX_FOLLOW_UP_TURNS} follow-up questions for this diagnosis. Please book a verified technician for further assistance.`,
        maxFollowUpMessages: MAX_FOLLOW_UP_TURNS,
        remainingFollowUps: 0,
      });
      return;
    }

    const images: Array<{ mimeType: string; fileData: Buffer }> = [];
    for (const img of storedImages) {
      if (!img.mime_type) continue;
      const bytes = await resolveStoredObjectBytes({
        legacyBytes: img.file_data,
        bucket: img.storage_bucket,
        key: img.storage_key,
      });
      if (bytes) {
        images.push({ mimeType: img.mime_type, fileData: bytes });
      }
    }

    let reply: string;
    try {
      reply = await callGeminiFollowUp({
        cropName: aiReq.crop_name,
        subjectType: aiReq.subject_type,
        initialDescription: aiReq.description,
        initialAnswerText: aiReq.answer_text,
        images,
        history,
        userMessage: message,
        language,
      });
    } catch (error) {
      console.error("Gemini follow-up error:", error);
      if (error instanceof GeminiRateLimitError) {
        res.status(429).json({
          message:
            "AI rate limit reached right now. Please wait a moment and try again, or book a verified technician.",
        });
        return;
      }
      res.status(502).json({
        message: "AI reply failed. Please try sending your question again.",
      });
      return;
    }

    const transaction = await sequelize.transaction();
    try {
      await sequelize.query(
        `SELECT id FROM ai_requests WHERE id = :id FOR UPDATE`,
        { replacements: { id }, type: QueryTypes.SELECT, transaction }
      );

      const [countRow] = await sequelize.query<{ count: string }>(
        `
        SELECT COUNT(*)::text AS count
        FROM ai_messages
        WHERE ai_request_id = :id AND sender = 'FARMER'
        `,
        { replacements: { id }, type: QueryTypes.SELECT, transaction }
      );
      const currentCount = Number(countRow?.count ?? 0);
      if (currentCount >= MAX_FOLLOW_UP_TURNS) {
        await transaction.rollback();
        res.status(429).json({
          message: `You have reached the limit of ${MAX_FOLLOW_UP_TURNS} follow-up questions for this diagnosis. Please book a verified technician for further assistance.`,
          maxFollowUpMessages: MAX_FOLLOW_UP_TURNS,
          remainingFollowUps: 0,
        });
        return;
      }

      const [userRow] = await sequelize.query<{
        id: string;
        sender: "FARMER";
        content: string;
        created_at: Date;
      }>(
        `
        INSERT INTO ai_messages (id, ai_request_id, sender, content, created_at)
        VALUES (gen_random_uuid(), :id, 'FARMER', :content, clock_timestamp())
        RETURNING id, sender, content, created_at
        `,
        {
          replacements: { id, content: message },
          type: QueryTypes.SELECT,
          transaction,
        }
      );

      if (!userRow) {
        throw new Error("Failed to store farmer follow-up message.");
      }

      const [assistantRow] = await sequelize.query<{
        id: string;
        sender: "AI";
        content: string;
        created_at: Date;
      }>(
        `
        INSERT INTO ai_messages (id, ai_request_id, sender, content, created_at)
        VALUES (
          gen_random_uuid(),
          :id,
          'AI',
          :content,
          GREATEST(clock_timestamp(), CAST(:afterTime AS timestamptz) + interval '1 millisecond')
        )
        RETURNING id, sender, content, created_at
        `,
        {
          replacements: {
            id,
            content: reply,
            afterTime: new Date(userRow.created_at).toISOString(),
          },
          type: QueryTypes.SELECT,
          transaction,
        }
      );

      if (!assistantRow) {
        throw new Error("Failed to store AI follow-up reply.");
      }

      await sequelize.query(
        `UPDATE ai_requests SET updated_at = clock_timestamp() WHERE id = :id`,
        { replacements: { id }, transaction }
      );

      await transaction.commit();

      res.status(201).json({
        userMessage: {
          id: userRow.id,
          sender: userRow.sender,
          content: userRow.content,
          createdAt: userRow.created_at,
        },
        assistantMessage: {
          id: assistantRow.id,
          sender: assistantRow.sender,
          content: assistantRow.content,
          createdAt: assistantRow.created_at,
        },
        maxFollowUpMessages: MAX_FOLLOW_UP_TURNS,
        remainingFollowUps: Math.max(0, MAX_FOLLOW_UP_TURNS - (currentCount + 1)),
      });
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  } catch (error) {
    console.error("Post AI follow-up error:", error);
    res.status(500).json({ message: "Failed to continue AI conversation." });
  }
}

export async function getAiRequestImageFile(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const userId = req.auth?.sub;
  const role = req.auth?.role;
  const requestId = typeof req.params.id === "string" ? req.params.id : "";
  const imageId = typeof req.params.imageId === "string" ? req.params.imageId : "";

  if (!userId || !role) {
    res.status(401).json({ message: "Authentication required." });
    return;
  }
  if (!UUID_REGEX.test(requestId) || !UUID_REGEX.test(imageId)) {
    res.status(400).json({ message: "Invalid request or image ID." });
    return;
  }

  try {
    const [aiReq] = await sequelize.query<{ id: string; farmer_id: string }>(
      `SELECT id, farmer_id FROM ai_requests WHERE id = :requestId LIMIT 1`,
      { replacements: { requestId }, type: QueryTypes.SELECT }
    );
    if (!aiReq) {
      res.status(404).json({ message: "AI request not found." });
      return;
    }

    let authorized = role === "ADMIN" || aiReq.farmer_id === userId;
    if (!authorized && role === "TECHNICIAN") {
      const [booking] = await sequelize.query<{ id: string }>(
        `
        SELECT id FROM bookings
        WHERE ai_request_id = :requestId AND technician_id = :userId
        LIMIT 1
        `,
        { replacements: { requestId, userId }, type: QueryTypes.SELECT }
      );
      authorized = Boolean(booking);
    }

    if (!authorized) {
      res.status(403).json({ message: "Forbidden: you cannot access this image." });
      return;
    }

    const [img] = await sequelize.query<{
      storage_bucket: string | null;
      storage_key: string;
      mime_type: string | null;
      file_data: Buffer | null;
    }>(
      `
      SELECT storage_bucket, storage_key, mime_type, file_data
      FROM ai_request_images
      WHERE id = :imageId AND ai_request_id = :requestId
      LIMIT 1
      `,
      { replacements: { imageId, requestId }, type: QueryTypes.SELECT }
    );

    if (!img) {
      res.status(404).json({ message: "Image not found." });
      return;
    }
    const bytes = await resolveStoredObjectBytes({
      legacyBytes: img.file_data,
      bucket: img.storage_bucket,
      key: img.storage_key,
    });
    if (!bytes) {
      res.status(404).json({
        message: "Image preview unavailable (submitted before image storage was enabled).",
      });
      return;
    }

    const mimeType =
      img.mime_type && ALLOWED_IMAGE_MIME_TYPES.has(img.mime_type)
        ? img.mime_type
        : "application/octet-stream";
    const safeName =
      (img.storage_key.split("/").pop() ?? "photo")
        .replace(/[^a-zA-Z0-9._-]/g, "_")
        .slice(0, 120) || "photo";

    res.setHeader("Content-Type", mimeType);
    res.setHeader("Content-Disposition", `inline; filename="${safeName}"`);
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.status(200).send(bytes);
  } catch (error) {
    console.error("Get AI request image error:", error);
    res.status(500).json({ message: "Failed to load image." });
  }
}

export async function transcribeAiAudio(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const farmerId = req.auth?.sub;
  if (!farmerId) {
    res.status(401).json({ message: "Authentication required." });
    return;
  }

  const body = req.body as
    | {
        audioDataUrl?: unknown;
        language?: unknown;
      }
    | undefined;

  const audioDataUrl =
    typeof body?.audioDataUrl === "string" ? body.audioDataUrl : "";
  const language = normalizeLanguage(body?.language);

  if (!audioDataUrl) {
    res.status(400).json({ message: "Please provide a recorded audio clip." });
    return;
  }

  const parsed = parseAudioDataUrl(audioDataUrl);
  if (!parsed) {
    res.status(400).json({
      message: "Unsupported audio format. Please record using your microphone and try again.",
    });
    return;
  }

  const sizeBytes = Buffer.byteLength(parsed.base64, "base64");
  if (sizeBytes <= 0 || sizeBytes > MAX_AUDIO_BYTES) {
    res.status(400).json({
      message: "Audio clip must be 5 MB or smaller (up to 60 seconds).",
    });
    return;
  }

  try {
    const transcript = await callGeminiTranscribe({
      mimeType: parsed.mimeType,
      base64: parsed.base64,
      language,
    });

    if (!transcript) {
      res.status(422).json({
        message: "No clear speech detected. Please speak closer to your microphone and try again.",
      });
      return;
    }

    res.status(200).json({ transcript });
  } catch (error) {
    console.error("Gemini transcribe error:", error);
    if (error instanceof GeminiRateLimitError) {
      res.status(429).json({
        message: "Voice transcription rate limit reached. Please wait a moment and try again.",
      });
      return;
    }
    res.status(502).json({
      message: "Failed to transcribe voice input. Please try again or type your message.",
    });
  }
}

function wrapPcmAsWav(pcmData: Buffer, sampleRate = 24000, channels = 1, bitsPerSample = 16): Buffer {
  const byteRate = (sampleRate * channels * bitsPerSample) / 8;
  const blockAlign = (channels * bitsPerSample) / 8;
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + pcmData.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write("data", 36);
  header.writeUInt32LE(pcmData.length, 40);
  return Buffer.concat([header, pcmData]);
}

async function callGeminiSpeak(text: string): Promise<{
  mimeType: string;
  audioBase64: string;
}> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_TTS_MODEL}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`;
  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text }] }],
      generationConfig: {
        responseModalities: ["AUDIO"],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: {
              voiceName: GEMINI_TTS_VOICE,
            },
          },
        },
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    if (res.status === 429) {
      throw new GeminiRateLimitError(
        `Gemini TTS rate limit reached (429): ${errText.slice(0, 300)}`
      );
    }
    throw new Error(`Gemini TTS API error (${res.status}): ${errText.slice(0, 300)}`);
  }

  const raw = (await res.json()) as {
    candidates?: Array<{
      content?: {
        parts?: Array<{
          inlineData?: { mimeType?: string; data?: string };
        }>;
      };
    }>;
  };
  const inline = raw.candidates?.[0]?.content?.parts?.find(
    (p) => typeof p.inlineData?.data === "string" && p.inlineData.data.length > 0
  )?.inlineData;

  if (!inline?.data) {
    throw new Error("Gemini TTS returned no audio data.");
  }

  const rawMime = (inline.mimeType ?? "audio/wav").toLowerCase();
  const baseMime = rawMime.split(";")[0]?.trim() || "audio/wav";
  if (baseMime === "audio/l16" || baseMime === "audio/pcm") {
    const rateMatch = /rate=(\d+)/i.exec(rawMime);
    const sampleRate = rateMatch?.[1] ? Number.parseInt(rateMatch[1], 10) : 24000;
    const pcmBuffer = Buffer.from(inline.data, "base64");
    const wavBuffer = wrapPcmAsWav(pcmBuffer, sampleRate > 0 ? sampleRate : 24000);
    return {
      mimeType: "audio/wav",
      audioBase64: wavBuffer.toString("base64"),
    };
  }

  return {
    mimeType: baseMime,
    audioBase64: inline.data,
  };
}

export async function speakAiText(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const farmerId = req.auth?.sub;
  if (!farmerId) {
    res.status(401).json({ message: "Authentication required." });
    return;
  }

  const body = req.body as { text?: unknown } | undefined;
  const text = typeof body?.text === "string" ? body.text.trim() : "";

  if (!text) {
    res.status(400).json({ message: "No text provided to read aloud." });
    return;
  }
  if (text.length > MAX_TTS_TEXT_LENGTH) {
    res.status(400).json({
      message: `Text is too long to read aloud (maximum ${MAX_TTS_TEXT_LENGTH} characters).`,
    });
    return;
  }

  try {
    const audio = await callGeminiSpeak(text);
    res.status(200).json(audio);
  } catch (error) {
    console.error("Gemini TTS error:", error);
    if (error instanceof GeminiRateLimitError) {
      res.status(429).json({
        message: "Voice playback rate limit reached. Please wait a moment and try again.",
      });
      return;
    }
    res.status(502).json({
      message: "Failed to generate speech audio.",
    });
  }
}

export async function approveAiRequest(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const farmerId = req.auth?.sub;
  const id = typeof req.params.id === "string" ? req.params.id : "";
  if (!farmerId) {
    res.status(401).json({ message: "Authentication required." });
    return;
  }

  try {
    const [updated] = await sequelize.query<{ id: string }>(
      `
      UPDATE ai_requests
      SET farmer_approved_at = NOW(), status = 'RESOLVED', updated_at = NOW()
      WHERE id = :id AND farmer_id = :farmerId
      RETURNING id
      `,
      { replacements: { id, farmerId }, type: QueryTypes.SELECT }
    );

    if (!updated) {
      res.status(404).json({ message: "AI diagnosis request not found." });
      return;
    }
    res.status(200).json({ id, status: "RESOLVED" });
  } catch (error) {
    console.error("Approve AI request error:", error);
    res.status(500).json({ message: "Failed to approve diagnosis." });
  }
}

export async function deleteAiRequest(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const userId = req.auth?.sub;
  const role = req.auth?.role;
  const id = typeof req.params.id === "string" ? req.params.id : "";

  if (!userId || !role) {
    res.status(401).json({ message: "Authentication required." });
    return;
  }
  if (!UUID_REGEX.test(id)) {
    res.status(400).json({ message: "Invalid AI diagnosis ID." });
    return;
  }

  try {
    const [existing] = await sequelize.query<{ id: string; farmer_id: string }>(
      `SELECT id, farmer_id FROM ai_requests WHERE id = :id LIMIT 1`,
      { replacements: { id }, type: QueryTypes.SELECT }
    );

    if (!existing) {
      res.status(404).json({ message: "AI diagnosis request not found." });
      return;
    }

    if (role !== "ADMIN" && existing.farmer_id !== userId) {
      res.status(403).json({ message: "Forbidden: you cannot delete this diagnosis." });
      return;
    }

    const imagesToDelete = await sequelize.query<{
      storage_bucket: string | null;
      storage_key: string | null;
    }>(
      `
      SELECT storage_bucket, storage_key
      FROM ai_request_images
      WHERE ai_request_id = :id
      `,
      { replacements: { id }, type: QueryTypes.SELECT }
    );

    await sequelize.query(`DELETE FROM ai_requests WHERE id = :id`, {
      replacements: { id },
    });

    await deleteStoredObjectsQuietly(
      imagesToDelete.map((img) => ({
        bucket: img.storage_bucket,
        key: img.storage_key,
      }))
    );

    res.status(200).json({ id, deleted: true });
  } catch (error) {
    console.error("Delete AI request error:", error);
    res.status(500).json({ message: "Failed to delete AI diagnosis." });
  }
}
