-- CreateEnum
CREATE TYPE "BillingMode" AS ENUM ('fixed', 'metered');

-- AlterTable
ALTER TABLE "AiUsageLog" ADD COLUMN     "costUsd" DOUBLE PRECISION NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "ModelPrice" (
    "model" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "inputUsdPerM" DOUBLE PRECISION NOT NULL,
    "outputUsdPerM" DOUBLE PRECISION NOT NULL,
    "note" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ModelPrice_pkey" PRIMARY KEY ("model")
);

-- CreateTable
CREATE TABLE "PricingSettings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "mode" "BillingMode" NOT NULL DEFAULT 'metered',
    "usdToNgn" DOUBLE PRECISION NOT NULL DEFAULT 1500,
    "nairaPerCredit" DOUBLE PRECISION NOT NULL DEFAULT 8,
    "markup" DOUBLE PRECISION NOT NULL DEFAULT 2,
    "minCredits" INTEGER NOT NULL DEFAULT 1,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PricingSettings_pkey" PRIMARY KEY ("id")
);


-- Defaults: Gemini paid-tier list prices (ai.google.dev/gemini-api/docs/pricing, standard tier, Dec 2026).
INSERT INTO "PricingSettings" ("id", "updatedAt") VALUES (1, CURRENT_TIMESTAMP);
INSERT INTO "ModelPrice" ("model", "label", "inputUsdPerM", "outputUsdPerM", "note", "updatedAt") VALUES
  ('gemini-3.5-flash-lite', 'Gemini 3.5 Flash-Lite', 0.30, 2.50, NULL, CURRENT_TIMESTAMP),
  ('gemini-3.1-flash-lite', 'Gemini 3.1 Flash-Lite', 0.25, 1.50, NULL, CURRENT_TIMESTAMP),
  ('gemini-2.5-flash-lite', 'Gemini 2.5 Flash-Lite', 0.10, 0.40, NULL, CURRENT_TIMESTAMP),
  ('gemini-3-flash-preview', 'Gemini 3 Flash (preview)', 0.50, 3.00, NULL, CURRENT_TIMESTAMP),
  ('gemini-3.6-flash', 'Gemini 3.6 Flash', 0.75, 3.75, 'Introductory price until 31 Dec 2026; Google lists $1.50 in / $7.50 out from 1 Jan 2027.', CURRENT_TIMESTAMP),
  ('gemini-3.8-flash', 'Gemini 3.8 Flash', 0.75, 3.75, 'Introductory price until 31 Dec 2026; Google lists $1.50 in / $7.50 out from 1 Jan 2027.', CURRENT_TIMESTAMP),
  ('gemini-3.1-pro-preview', 'Gemini 3.1 Pro (preview)', 2.00, 12.00, 'Price for prompts up to 200k tokens.', CURRENT_TIMESTAMP);
