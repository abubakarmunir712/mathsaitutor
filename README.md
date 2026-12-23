# Maths AI Tutor

A mobile-first web app that helps Nigerian secondary school students understand maths, find *why* they struggle, fix the root cause, and prepare for JAMB.

> Solve mathematics the way you normally do — on paper. Take a picture. Maths AI Tutor helps you understand every step, identify your mistakes and make sure you can solve the next problem yourself.

**Features:** registration with free credits · diagnostic test with per-topic strengths/weaknesses · AI maths tutor that *teaches* (concept → similar example → your turn → checks your attempt), with typed or photographed questions · handwritten-solution checker that finds the first incorrect step · rule-based learning path that fixes weak foundations first · lessons with worked examples · adaptive practice that gets harder as you improve, with photo checking of your working · retests with unseen questions · **JAMB UTME prep**: timed 40-question mocks, readiness by syllabus topic, personalised practice on weak topics · progress dashboard · Paystack credit top-ups.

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
        ├── practice/ exams/         # adaptive practice, JAMB mock exams
        └── seed/                    # topics.json, lessons/, questions/, exam-questions/jamb/, seed + admin scripts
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

- **Topics** — `server/src/seed/topics.json`, authored from `docs/cirriculum.pdf`: 78 topics, 13 for each class from JSS1 to SS3, each with a lesson and practice questions (the topics on the JAMB UTME syllabus also have a JAMB-style bank). New topics added in a later version are loaded automatically when the server starts, with the prerequisite graph (e.g. Quadratic equations → Factorisation → Factors/HCF → Whole-number operations). `diagnostic: true` marks topics in the diagnostic test; `exams: ["jamb"]` marks topics on the JAMB syllabus.
- **Lessons** — one static lesson per topic in `seed/lessons/<slug>.json` (Markdown + LaTeX + worked examples). Generated once with Gemini, human-reviewable, then imported. They are **not** generated per request.
- **Question bank** — `seed/questions/<slug>.json`, 20–26 per topic, mixed MCQ / numeric short-answer, difficulty 1–3. Every generated question is independently re-solved by the model and kept only if both answers agree. Marking is deterministic (no AI at runtime).
- **JAMB bank** — `seed/exam-questions/jamb/<slug>.json`: original four-option questions in UTME style, written to match the syllabus, style and difficulty of past papers but never copied from them (past papers belong to the exam body). Same verification as above; each has a worked solution. Tagged `exams = {jamb}` in the DB.

To review or edit content, change the JSON files and run `npm run seed` (idempotent; question IDs are stable).

To (re)generate content:

```bash
npm run seed:lessons                         # only topics without a lesson file
npm run seed:lessons -- --force --only=fractions
npm run seed:questions -- --target=24        # top every topic up to 24 questions
npm run seed:questions -- --exam=jamb --target=16   # JAMB-style bank for every JAMB syllabus topic
```

Adding WAEC/NECO later is the same pipeline: add the exam to `EXAMS`/`EXAM_INFO` in `server/src/common/exams.ts`, tag the topics in `topics.json`, write its style rules next to `JAMB_STYLE` in `questions/generate.ts`, and run `seed:questions -- --exam=waec`. Mocks, practice, readiness and the UI work off those tags.

The seed scripts pace calls (4.5 s apart) and wait out rate limits, because a **free-tier Gemini key allows only ~15 requests/minute**. On a paid key set `AI_SEED_INTERVAL_MS=0`.

When a student runs out of unseen questions for a retest, the API generates a small verified batch on the fly and caches it in the bank (`source = ai`) for everyone.

## Admin panel

A separate console at `/admin`, with its own sign-in (`/admin/login`), dark sidebar and navigation. Admins never see the student app: signing in at the student page sends an admin to the console, and student accounts are refused by the admin sign-in and by every `/api/admin` route (the role is checked in the database on each request). Make an account an admin with `npm run admin -- make-admin <email>` or from **Admins** in the console.

- **Dashboard:** revenue, AI cost, revenue less AI cost, new and active students and AI requests for the last 7, 30 or 90 days, each compared with the previous period. Charts: revenue and AI cost per day, sign-ups per day, AI requests per day, AI cost by feature and the students using the most AI. Every chart has a hover readout and a table view.
- **Students:** search, filter (paid, out of credits, suspended) and sort. A profile shows payment history, credit history, tokens and AI cost per feature, a 30-day AI cost chart, activity, topic mastery and the admin actions taken on the account. Controls: add or remove credits, reset the password, suspend or reinstate (a suspended student is signed out of everything).
- **Payments:** every Paystack attempt; a pending one can be re-checked with Paystack, which credits it if it was in fact paid.
- **Credit bundles:** edit names, credits and prices, hide or add bundles.
- **Give credits:** give credits to a group at once (out of credits, running low, new, active, paying, everyone), with a live count and a confirmation step.
- **AI pricing:** model prices (USD per million tokens, from Google's Gemini pricing page), how usage turns into credits, and the sign-up bonus.
- **Activity log:** who changed what, to whom, and when. Every control above writes to it.
- **Admins:** add or remove admin access.

**How credits are charged.** Every Gemini call records its input and output tokens (thinking tokens count as output) and its cost at the model's price. In *metered* mode a tutor question or work check costs `ceil(AI cost in ₦ × markup ÷ ₦ per credit)` credits, never below the minimum and never more than the student holds. In *fixed* mode it costs `CREDIT_COST_TUTOR` / `CREDIT_COST_CHECKER` as before. Defaults: ₦1,500 per $, ₦8 per credit (the Standard bundle), ×2 markup, minimum 1 credit. **Check the exchange rate and ₦ per credit before launch.** The model in use is still `GEMINI_MODEL`; add its price on the AI pricing page when you switch models.

## Admin tasks

```bash
cd server   # or: docker compose exec api <command>
npm run admin -- credits student@email.com 50 "Scholarship"   # grant (negative to remove)
npm run admin -- reset-password student@email.com NewPass123
npm run admin -- make-admin teacher@email.com
```

Sign-up needs an email address (admins can limit which email providers may sign up under Sign-ups in the console). Students confirm it by an emailed link before their first sign-in and can reset a forgotten password by email (links come from `MAIL_FROM` via Resend; the admin reset above still works, and is the only route for older accounts made with a username instead of an email).

## How the key rules work

- **Credits** — `CreditTransaction` is the ledger; `User.creditBalance` is updated in the same DB transaction with a conditional decrement, so a balance can never go negative or be double-spent. Tutor = `CREDIT_COST_TUTOR`, checker = `CREDIT_COST_CHECKER`; charged **only after a successful AI response** (unreadable photos are free). Diagnostic, lessons, retests and the dashboard are free.
- **Mastery** — per topic, `score = Σ(weight × correct) / Σ(weight)` over diagnostic answers, retest answers and checker results (checker root-cause topics count as evidence against); weights halve every 30 days. `weak < WEAK_BELOW (0.5) ≤ developing < STRONG_FROM (0.75) ≤ strong`.
- **Learning path** (`server/src/learning/path.ts`) — weak topics in curriculum order with weak prerequisites first (deepest first); a weak topic that another weak topic needs is labelled "Fix this first" with a plain-language reason; untested prerequisites of weak topics are suggested as quick checks; developing topics last. Results based on fewer than `MIN_ATTEMPTS` answers say so.
- **Retests** — `RETEST_QUESTIONS` unseen questions, easiest first, with the difficulty mix chosen from the student's current level; pass mark `RETEST_PASS_MARK`; stores before/after topic scores.
- **Adaptive practice** (`server/src/practice/difficulty.ts`) — three levels (Warm-up, Standard, Challenge). The start level comes from topic mastery; two right in a row moves up a level, a wrong answer moves down one. Unseen questions first. Answers are marked instantly (free) with the worked solution; students can instead upload a photo of their working, which goes to the checker *with the question's verified answer key*.
- **Tutor teaching flow** — for a new problem the tutor explains the idea, solves a *similar* example, gives only the first step of the student's problem and asks them to try. It checks typed or photographed attempts step by step and gives hints at the first mistake; it shows the full solution only when asked ("Show me the full solution") or after the student has tried. Quick-reply buttons send "Give me a hint" / "Show me the next step" / "Show me the full solution".
- **JAMB mocks** (`server/src/exams/`) — 40 MCQs covering every syllabus section (round-robin over topics, unseen JAMB-style questions first), grouped by section like the real paper, 30 minutes. Timing is server-side (`endsAt`); answers autosave; the paper is auto-submitted when time runs out (answers after the deadline + 30 s grace are ignored). Results: score, section and topic breakdown, strengths, weak topics → personalised practice, and a review with worked solutions and an "ask the tutor" link. Mock answers feed topic mastery, so the learning path and readiness update too.
- **Checker** — image checked by magic bytes, kept **in memory only** (never written to disk/DB), sent to Gemini with a strict JSON schema, validated with zod (one retry), then normalised (first incorrect step is recomputed from the step flags; unknown topic slugs dropped).
- **AI cost controls** — what keeps photos and AI help affordable:
  - Flash-Lite only. Lessons, questions, worked solutions and JAMB content are generated once in batches and stored, so practice, retests, mocks, diagnostics and explanations of wrong answers make **no AI calls**; marking is deterministic.
  - Photos are shrunk on the phone before upload (≤1280 px JPEG, typically 100–200 KB — this also saves the student's data) and sent to Gemini at `AI_IMAGE_RESOLUTION=medium`, which reads handwriting well for far fewer image tokens than "high". In local testing a photo question used ~1.3–1.9k input tokens in total, only a few hundred more than a typed one.
  - A tutor photo is read **once**: the transcription is stored and later turns send text only. Photos are never stored.
  - Unclear photos are rejected with a request for a clearer one (no guessing), and **are not charged**.
  - Checking practice work passes the verified answer key, so the checker runs with low thinking.
  - Last 6 messages of tutor context; capped output tokens; 6-hour cache for identical first questions; one quick retry on Gemini overload; per-user rate limit (`AI_RATE_LIMIT_PER_MIN`) and daily cap (`AI_DAILY_CAP`).
  - Every call is logged to `AiUsageLog` with token counts. Useful query:

  ```sql
  SELECT date_trunc('day', "createdAt") AS day, feature, count(*), sum("inputTokens") AS input, sum("outputTokens") AS output
  FROM "AiUsageLog" GROUP BY 1, 2 ORDER BY 1 DESC, 2;
  ```

## Paystack

1. In the Paystack dashboard copy the **test** keys into `.env` (`PAYSTACK_SECRET_KEY=sk_test_…`, `PAYSTACK_PUBLIC_KEY=pk_test_…`).
2. Set the webhook URL to `https://<your-domain>/api/payments/webhook`. Paystack signs webhooks with the secret key; leave `PAYSTACK_WEBHOOK_SECRET` empty unless yours differs.
3. Packages (50 / 150 / 400 credits for ₦500 / ₦1,200 / ₦2,800) are created on first start and are edited afterwards in the admin console (**Credit bundles**). Re-seeding never overwrites them.

Credits are added only after server-side confirmation (verify API on redirect, or the signed `charge.success` webhook), with amount and currency checked. Fulfilment is idempotent per reference. Until keys are set, the top-up buttons show "not available yet".

## Deploying to a VPS (mathsaitutor.com)

One server runs three containers with Docker Compose: **Caddy** (the only thing exposed, on ports 80 and 443: it gets and renews the Let's Encrypt certificate, redirects `www` to the bare domain, compresses and caps request size, and serves the web app), the **API** (NestJS, runs as the unprivileged `node` user, internal only) and **Postgres** (internal only). The database and certificates live in `./data` on the server, so they survive rebuilds. Don't deploy the API to serverless: AI calls can take 10–30 s.

**Server:** Ubuntu 24.04, at least 4 GB RAM (8 GB is comfortable), ports 80 and 443 open.

### 1. DNS (at your domain registrar)

Create two `A` records pointing at the server's public IP address:

| Name | Type | Value |
|---|---|---|
| `@` (mathsaitutor.com) | A | server IP |
| `www` | A | server IP |

Wait until `ping mathsaitutor.com` shows the server IP. Caddy can only get the certificate once DNS points at the server and port 80 is reachable.

### 2. Prepare the server (once)

```bash
ssh root@SERVER_IP
apt update && apt install -y git ufw
curl -fsSL https://get.docker.com | sh          # installs Docker + the Compose plugin
ufw allow OpenSSH && ufw allow 80,443/tcp && ufw allow 443/udp && ufw --force enable
```

### 3. First deploy

```bash
git clone git@github.com:abubakarmunir712/mathsaitutor.git /opt/app
cd /opt/app
cp .env.example .env
nano .env
docker compose up -d --build
```

If the repository is private, the server needs access to it: run `ssh-keygen -t ed25519` on the server and add the contents of `~/.ssh/id_ed25519.pub` as a read-only **deploy key** in GitHub (repository → Settings → Deploy keys).

Fill in these lines in `.env` (the rest can stay as they are):

| Variable | What to put |
|---|---|
| `NODE_ENV` | `production` |
| `DOMAIN` | `mathsaitutor.com` (no `https://`, no `www`) |
| `ACME_EMAIL` | your email; Let's Encrypt sends certificate warnings here |
| `POSTGRES_PASSWORD` | `openssl rand -hex 24` |
| `JWT_SECRET` | `openssl rand -hex 32` (the API refuses to start with a short one) |
| `GEMINI_API_KEY` | your key, ideally on a billing-enabled project |
| `PAYSTACK_SECRET_KEY`, `PAYSTACK_PUBLIC_KEY` | the **live** keys at launch (test keys until then) |
| `RESEND_API_KEY`, `MAIL_FROM` | email for confirmation and password-reset links (required in production). `MAIL_FROM` must be on a domain you have verified in Resend, e.g. `no-reply@mathsaitutor.com` |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | optional "Continue with Google". In Google Cloud: Authorised JavaScript origin `https://mathsaitutor.com`, Authorised redirect URI `https://mathsaitutor.com/api/auth/google/callback` |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | your first admin account (password at least 10 characters) |

The first start takes a few minutes: it builds the images, applies the database migrations, loads the lessons and about 1,800 questions, and creates the admin account. Watch it with `docker compose logs -f api`. It is ready when the log shows `API listening`.

Then check it:

```bash
curl https://mathsaitutor.com/api/health      # {"status":"ok",...}
```

Open <https://mathsaitutor.com> and sign in to the console at <https://mathsaitutor.com/admin/login>. After the first start, delete the `ADMIN_PASSWORD` line from `.env`. A bad `.env` makes the API refuse to start and print which variable to fix (`docker compose logs api`).

### 4. Paystack

In the Paystack dashboard (Settings → API Keys & Webhooks) set the **webhook URL** to `https://mathsaitutor.com/api/payments/webhook`. Test with the test keys first; switch to live keys (and edit `.env`, then `docker compose up -d`) when the business account is approved.

### 5. Backups

```bash
chmod +x /opt/app/deploy/backup.sh
( crontab -l 2>/dev/null; echo "15 2 * * * /opt/app/deploy/backup.sh >> /var/log/mab-backup.log 2>&1" ) | crontab -
/opt/app/deploy/backup.sh                       # run once now to check it works
```

This writes a compressed, verified database dump daily to `/var/backups/maths-ai-bridge` and keeps 14 days. **Copy those files off the server too** (rclone to object storage, or your host's snapshots); a backup on the same disk does not protect against losing the server. Keep a copy of `.env` somewhere safe as well. Restore:

```bash
gunzip -c /var/backups/maths-ai-bridge/<file>.sql.gz | docker compose exec -T postgres psql -U mab -d mathsaibridge
```

### 6. Updating

```bash
cd /opt/app && git pull && docker compose up -d --build
```

Migrations run automatically on start. Content, bundles and accounts already in the database are never overwritten.

### Everyday commands

```bash
docker compose ps                               # what is running and healthy
docker compose logs -f api                      # API logs (one JSON object per line)
docker compose logs -f web                      # Caddy: certificates and requests
docker compose exec api npm run admin -- make-admin someone@example.com
docker compose exec api npm run admin -- reset-password student@example.com NewPass123
```

### If something goes wrong

- **No certificate / browser shows a certificate error:** DNS isn't pointing at the server yet, or ports 80/443 are blocked (firewall, or your hosting provider's security group). Check `docker compose logs web`.
- **API keeps restarting:** `docker compose logs api` names the `.env` variable that is missing or invalid.
- **"Busy" messages from the tutor:** the Gemini key is on the free tier (15 requests/min); enable billing.

## Privacy

Students are minors, so the app stores only name, email/username, class, hashed password, answers/scores, tutor messages and checker transcriptions. Photos are deleted immediately after checking. No ads or third-party trackers. A privacy notice is at `/privacy`. Analytics (Plausible/PostHog) are not wired in yet — add the snippet to `client/index.html` if wanted.

## Known limitations / next steps

- Gemini key is on the free tier (15 requests/min): enable billing before launch or students will see "busy" messages at peak times.
- The Docker images were written and checked (compose file, both production builds, the server booting in production mode, migrations and first-run from an empty database) but not built on a machine with a Docker daemon yet. Watch the first `docker compose up --build`.
- Students pick any class from JSS1 to SS3 when they sign up, and the diagnostic test covers their own class. Each class has 13 topics. At the start of each school year (1 September) they are offered a move up to the next class. JAMB prep is open to every student. WAEC and NECO show as "coming soon".
- PWA/offline mode, analytics, Sentry — not yet added.
