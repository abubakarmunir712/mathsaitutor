-- Price AI calls logged before cost tracking existed, at the list prices in ModelPrice.
UPDATE "AiUsageLog" l
SET "costUsd" = (l."inputTokens" * p."inputUsdPerM" + l."outputTokens" * p."outputUsdPerM") / 1000000.0
FROM "ModelPrice" p
WHERE p."model" = l."model" AND l."costUsd" = 0 AND (l."inputTokens" > 0 OR l."outputTokens" > 0);
