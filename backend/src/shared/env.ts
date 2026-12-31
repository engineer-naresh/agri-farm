import dotenv from "dotenv";

const nodeEnv = process.env.NODE_ENV ?? "development";

dotenv.config({
  path: nodeEnv === "production" ? ".env.production" : ".env",
});

function requireEnv(key: string): string {
  const value = process.env[key];
  if (!value) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
}

function optionalEnv(key: string): string | undefined {
  const value = process.env[key]?.trim();
  return value ? value : undefined;
}

function parsePort(value: string | undefined, fallback: number): number {
  if (!value) return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0 || parsed > 65535) {
    throw new Error(`Invalid PORT environment variable: "${value}"`);
  }
  return parsed;
}

export const env = Object.freeze({
  NODE_ENV: nodeEnv,
  IS_PRODUCTION: nodeEnv === "production",
  PORT: parsePort(process.env.PORT, 4000),
  DATABASE_PASSWORD: requireEnv("DATABASE_PASSWORD"),
  DATABASE_URL: requireEnv("DATABASE_URL"),
  CLIENT_URL: requireEnv("CLIENT_URL"),
  GEMINI_API_KEY: requireEnv("GEMINI_API_KEY"),
  SUPABASE_URL: optionalEnv("SUPABASE_URL"),
  SUPABASE_SERVICE_ROLE_KEY: optionalEnv("SUPABASE_SERVICE_ROLE_KEY"),
  SUPABASE_BUCKET_URL: optionalEnv("SUPABASE_BUCKET_URL"),
  JWT_SECRET: requireEnv("JWT_SECRET"),
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN ?? "7d",
  COOKIE_NAME: process.env.COOKIE_NAME ?? "agrifarm_session",
  SEED_ADMIN_NAME: optionalEnv("SEED_ADMIN_NAME"),
  SEED_ADMIN_EMAIL: optionalEnv("SEED_ADMIN_EMAIL"),
  SEED_ADMIN_PASSWORD: optionalEnv("SEED_ADMIN_PASSWORD"),
  GOOGLE_CLIENT_ID: requireEnv("GOOGLE_CLIENT_ID"),
  GOOGLE_CLIENT_SECRET: requireEnv("GOOGLE_CLIENT_SECRET")
});

export type Env = typeof env;
