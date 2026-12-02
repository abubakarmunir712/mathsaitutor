# Maths AI Bridge

A mobile-first web app that helps Nigerian SS2 students understand maths, find *why* they struggle, and fix the root cause.

> Solve mathematics the way you normally do — on paper. Take a picture. Maths AI Bridge helps you understand every step, identify your mistakes and make sure you can solve the next problem yourself.

**Features:** registration with free credits · diagnostic test with per-topic strengths/weaknesses · AI maths tutor (Gemini) · handwritten-solution checker that finds the first incorrect step · rule-based learning path that fixes weak foundations first · lessons with worked examples · retests with unseen questions · progress dashboard · Paystack credit top-ups.

## Stack

| Layer | Choice |
|---|---|
| Frontend | React 19 + TypeScript, Vite, Tailwind CSS 4, React Router, TanStack Query, KaTeX, Recharts (lazy) |
| Backend | NestJS 12 (ESM) + TypeScript, REST under `/api` |
| Database | PostgreSQL + Prisma 7 (pg driver adapter) |
| AI | Google Gemini via `@google/genai`, model from `GEMINI_MODEL` (default `gemini-3.5-flash-lite`) |
| Payments | Paystack (NGN) |
| Hosting | One VPS, Docker Compose: `postgres`, `api`, `web` (Caddy: static app + HTTPS + reverse proxy) |

```
maths-ai-bridge/
├── PRD.md, docs/cirriculum.pdf      # requirements + curriculum source
├── .env.example                     # every setting, documented
├── docker-compose.yml, deploy/      # Caddyfile, backup script
├── client/                          # React app (src/pages, src/components, src/lib/strings.ts for copy)
└── server/
    ├── prisma/                      # schema + migrations
    └── src/
        ├── auth/ users/ credits/ payments/
        ├── topics/ diagnostics/ learning/ retests/ mastery/ progress/
        ├── tutor/ checker/ ai/ questions/
        └── seed/                    # topics.json, lessons/*.json, questions/*.json, seed + admin scripts
```

## Local development

Requirements: Node 24+, PostgreSQL 15+.

```bash
cp .env.example .env            # then fill in GEMINI_API_KEY, DATABASE_URL, JWT_SECRET (openssl rand -hex 32)

cd server
npm install                     # also generates the Prisma client
npx prisma migrate dev          # create tables
npm run seed                    # topics, prerequisite graph, credit packages, lessons, question bank (no AI calls)
npm run start:dev               # API on http://localhost:4000

cd ../client
npm install
npm run dev                     # app on http://localhost:5180 (proxies /api to :4000)
```

The single `.env` lives in the repo root; the server also accepts `server/.env`. The client has no secrets.

Tests: `cd server && npm test` (marking, mastery scoring, learning path, checker normalisation, webhook signatures).

## Content: topics, lessons, question bank

- **Topics** — `server/src/seed/topics.json`, authored from `docs/cirriculum.pdf`: the 13 SS2 core topics plus the 21 JSS1–SS1 foundations they depend on, with the prerequisite graph (e.g. Quadratic equations → Factorisation → Factors/HCF → Whole-number operations). `diagnostic: true` marks topics included in the diagnostic test.
- **Lessons** — one static lesson per topic in `seed/lessons/<slug>.json` (Markdown + LaTeX + worked examples). Generated once with Gemini, human-reviewable, then imported. They are **not** generated per request.
- **Question bank** — `seed/questions/<slug>.json`, 22–26 per topic (845 total), mixed MCQ / numeric short-answer, difficulty 1–3. Every generated question is independently re-solved by the model and kept only if both answers agree. Marking is deterministic (no AI at runtime).

To review or edit content, change the JSON files and run `npm run seed` (idempotent; question IDs are stable).

To (re)generate content:

```bash
npm run seed:lessons                         # only topics without a lesson file
npm run seed:lessons -- --force --only=fractions
npm run seed:questions -- --target=24        # top every topic up to 24 questions
```

The seed scripts pace calls (4.5 s apart) and wait out rate limits, because a **free-tier Gemini key allows only ~15 requests/minute**. On a paid key set `AI_SEED_INTERVAL_MS=0`.

When a student runs out of unseen questions for a retest, the API generates a small verified batch on the fly and caches it in the bank (`source = ai`) for everyone.

## Admin tasks

```bash
cd server   # or: docker compose exec api <command>
npm run admin -- credits student@email.com 50 "Scholarship"   # grant (negative to remove)
npm run admin -- reset-password student@email.com NewPass123
npm run admin -- make-admin teacher@email.com
```

Password reset is admin-only in the MVP (no email sending yet).

## How the key rules work

- **Credits** — `CreditTransaction` is the ledger; `User.creditBalance` is updated in the same DB transaction with a conditional decrement, so a balance can never go negative or be double-spent. Tutor = `CREDIT_COST_TUTOR`, checker = `CREDIT_COST_CHECKER`; charged **only after a successful AI response** (unreadable photos are free). Diagnostic, lessons, retests and the dashboard are free.
- **Mastery** — per topic, `score = Σ(weight × correct) / Σ(weight)` over diagnostic answers, retest answers and checker results (checker root-cause topics count as evidence against); weights halve every 30 days. `weak < WEAK_BELOW (0.5) ≤ developing < STRONG_FROM (0.75) ≤ strong`.
- **Learning path** (`server/src/learning/path.ts`) — weak topics in curriculum order with weak prerequisites first (deepest first); a weak topic that another weak topic needs is labelled "Fix this first" with a plain-language reason; untested prerequisites of weak topics are suggested as quick checks; developing topics last. Results based on fewer than `MIN_ATTEMPTS` answers say so.
- **Retests** — `RETEST_QUESTIONS` unseen questions, easiest first; pass mark `RETEST_PASS_MARK`; stores before/after topic scores.
- **Checker** — image checked by magic bytes, kept **in memory only** (never written to disk/DB), sent to Gemini with a strict JSON schema, validated with zod (one retry), then normalised (first incorrect step is recomputed from the step flags; unknown topic slugs dropped).
- **AI cost controls** — Flash-Lite only; static lessons/questions; capped output tokens; last 6 messages of tutor context; 6-hour cache for identical first questions; per-user rate limit (`AI_RATE_LIMIT_PER_MIN`) and daily cap (`AI_DAILY_CAP`); every call logged to `AiUsageLog` with token counts. Useful query:

  ```sql
  SELECT date_trunc('day', "createdAt") AS day, feature, count(*), sum("inputTokens") AS input, sum("outputTokens") AS output
  FROM "AiUsageLog" GROUP BY 1, 2 ORDER BY 1 DESC, 2;
  ```

## Paystack

1. In the Paystack dashboard copy the **test** keys into `.env` (`PAYSTACK_SECRET_KEY=sk_test_…`, `PAYSTACK_PUBLIC_KEY=pk_test_…`).
2. Set the webhook URL to `https://<your-domain>/api/payments/webhook`. Paystack signs webhooks with the secret key; leave `PAYSTACK_WEBHOOK_SECRET` empty unless yours differs.
3. Packages (50 / 150 / 400 credits for ₦500 / ₦1,200 / ₦2,800) live in the `CreditPackage` table — edit `CREDIT_PACKAGES` in `server/src/seed/data.ts` and re-run `npm run seed`, or update the table directly.

Credits are added only after server-side confirmation (verify API on redirect, or the signed `charge.success` webhook), with amount and currency checked. Fulfilment is idempotent per reference. Until keys are set, the top-up buttons show "not available yet".

## Deploying to a VPS

Minimum 4 GB RAM (8 GB recommended), Ubuntu 24.04 or similar. **Do not deploy the API to serverless** — AI calls can take 10–30 s.

1. Point a DNS A record (e.g. `mathsaibridge.com.ng`) at the server. Open ports 80 and 443.
2. Install Docker + the Compose plugin (<https://docs.docker.com/engine/install/>).
3. Copy the repo to `/opt/maths-ai-bridge` and create `.env` from `.env.example`:
   - `DOMAIN` — your domain (Caddy gets HTTPS certificates for it automatically)
   - `POSTGRES_PASSWORD` — a long random password
   - `JWT_SECRET` — `openssl rand -hex 32`
   - `GEMINI_API_KEY`, `GEMINI_MODEL`, Paystack keys
   (`DATABASE_URL`, `CLIENT_URL` and `NODE_ENV` are set by `docker-compose.yml`.)
4. Start everything — migrations run automatically on API start:
   ```bash
   docker compose up -d --build
   docker compose exec api npm run seed      # first deploy only (safe to re-run)
   curl https://$DOMAIN/health
   ```
5. Backups — install the cron entry from `deploy/backup.sh` (daily `pg_dump`, 14 days kept in `/var/backups/maths-ai-bridge`). Copy them off the server too (e.g. `rclone` to object storage). Restore:
   ```bash
   gunzip -c /var/backups/maths-ai-bridge/<file>.sql.gz | docker compose exec -T postgres psql -U mab -d mathsaibridge
   ```
6. Updates: `git pull && docker compose up -d --build`.
7. Logs: `docker compose logs -f api` (one JSON object per line in production). Health: `GET /health`.

## Privacy

Students are minors, so the app stores only name, email/username, class, hashed password, answers/scores, tutor messages and checker transcriptions. Photos are deleted immediately after checking. No ads or third-party trackers. A privacy notice is at `/privacy`. Analytics (Plausible/PostHog) are not wired in yet — add the snippet to `client/index.html` if wanted.

## Known limitations / next steps

- Gemini key is on the free tier (15 requests/min): enable billing before launch or students will see "busy" messages at peak times.
- Password reset by email (currently admin CLI).
- Only SS2 is enabled; the data model supports JSS1–SS3 (`ClassLevel`).
- PWA/offline mode, analytics, Sentry — not yet added.
