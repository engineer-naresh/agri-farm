# ai-diagnosis Specification

## Purpose
Handles crop and animal problem submissions with validated image uploads, AI-assisted preliminary analysis behind a swappable provider interface, critical-case escalation guidance, and farmer-approved AI answer caching for faster repeat lookups.

## Requirements

### Requirement: Crop and Animal Diagnosis Intake
A farmer SHALL be able to create a `Diagnosis` record specifying `subjectType` (`CROP` or `ANIMAL`), the matching `cropType` or `animalType`, and a problem `description`. The system MUST validate that crop cases supply `cropType` and animal cases supply `animalType`.

#### Scenario: Submit valid crop diagnosis
- **WHEN** a farmer submits `subjectType = CROP`, a `cropType`, and a non-empty description
- **THEN** the system persists a `Diagnosis` with `status = SUBMITTED` owned by that farmer

#### Scenario: Reject mismatched subject fields
- **WHEN** a farmer submits `subjectType = ANIMAL` without `animalType`
- **THEN** the system rejects the request with a validation error

### Requirement: Validated Multi-Image Upload
Each diagnosis SHALL accept up to 5 images stored in a private Supabase Storage bucket and referenced in `DiagnosisImage` (`storageProvider`, `storageKey`, `url`, `mimeType`, `sizeBytes`). Only PNG and JPEG/JPG files validated by both MIME type and actual file signature SHALL be accepted, subject to server-side upload size limits.

#### Scenario: Upload up to five valid PNG/JPEG images
- **WHEN** a farmer uploads 3 valid JPEG/PNG images to their diagnosis
- **THEN** the server validates MIME type, file signature, and size, uploads them to private Supabase Storage, and persists 3 `DiagnosisImage` records

#### Scenario: Reject sixth image or invalid file type
- **WHEN** a farmer attempts to attach a 6th image or a non-PNG/JPEG file (or spoofed extension)
- **THEN** the system rejects the upload without persisting the invalid file

### Requirement: Provider-Agnostic AI Analysis and Persistence
The system SHALL execute AI analysis through an abstract provider interface (supporting `GEMINI`, `OPENROUTER`, `GROQ`, or `OTHER`). Each run MUST persist an append-only `AIAnalysis` record capturing `provider`, `model`, `promptVersion`, `answerText`, `severity` (`LOW`/`MEDIUM`/`HIGH`/`CRITICAL`/`UNKNOWN`), `recommendTechnician`, optional `confidence`, `status` (`PENDING`/`SUCCESS`/`FAILED`), `cacheHit`, optional `rawResponse` (free of unnecessary PII), and timestamps.

#### Scenario: AI analysis succeeds
- **WHEN** the AI provider returns a valid structured assessment
- **THEN** the system stores the `AIAnalysis` row with `status = SUCCESS` and updates `Diagnosis.status` to `AI_COMPLETED` (or `TECHNICIAN_RECOMMENDED` when severity is `CRITICAL` or `recommendTechnician = true`)

#### Scenario: AI provider fails
- **WHEN** the AI provider times out or returns an error
- **THEN** the system records `AIAnalysis` with `status = FAILED`, preserves the `Diagnosis` and its images, updates `Diagnosis.status = FAILED`, and lets the farmer retry or book a technician

### Requirement: Informational Guidance and Critical Case Recommendation
AI responses MUST be presented as informational preliminary guidance, not confirmed diagnoses. When `severity = CRITICAL` or `recommendTechnician = true`, the UI/API response MUST prominently recommend booking an approved technician and show appropriate urgent-care guidance.

#### Scenario: Critical case recommends technician
- **WHEN** an `AIAnalysis` result has `severity = CRITICAL` or `recommendTechnician = true`
- **THEN** the diagnosis is flagged `TECHNICIAN_RECOMMENDED` and exposes a direct path to browse approved technicians

### Requirement: Farmer-Approved AI Answer Caching
After receiving an AI response, the farmer SHALL be able to either approve the answer or proceed to book a technician. When the farmer approves the answer, the system SHALL save the normalized prompt and approved answer in `AIApprovedCache` (keyed by `subjectType`, `categoryType`, and `promptHash`) and timestamp `AIAnalysis.farmerApprovedAt`. Subsequent matching requests MAY return the cached approved answer and record `cacheHit = true` and `cachedEntryId`.

#### Scenario: Farmer approves AI answer
- **WHEN** the owning farmer clicks approve on a successful `AIAnalysis`
- **THEN** the system sets `farmerApprovedAt`, persists or updates an active `AIApprovedCache` entry (without storing personal farmer identifiers), and preserves the diagnosis in history

#### Scenario: Cache hit on matching future query
- **WHEN** a farmer submits a diagnosis whose `subjectType`, `categoryType`, and normalized prompt match an active `AIApprovedCache` entry (and no image requires fresh analysis or policy permits cache reuse)
- **THEN** the system creates an `AIAnalysis` record linked via `cachedEntryId` with `cacheHit = true`, increments `AIApprovedCache.hitCount`, and returns the guidance faster without calling the external AI provider
