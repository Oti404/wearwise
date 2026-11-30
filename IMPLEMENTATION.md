# IMPLEMENTATION.md — Frontend Copy & Text Cleanup

## Goal
Audit and correct all user-facing text in the frontend. Three categories of issues:
1. **Language mixing** — Romanian strings mixed into an otherwise English UI
2. **Stale references** — text that references deleted features (donate, trade)
3. **Copy quality** — unprofessional, vague, or inconsistent phrasing

---

## Decisions Log

| # | Decision | Rationale |
|---|----------|-----------|
| 1 | All user-facing text must be English | Consistency with app language policy |
| 2 | Remove all donate/trade copy references | Feature was removed |
| 3 | Standardize tone: professional but warm | Target audience is fashion-conscious users |
| 4 | Remove emojis from UI labels | Emojis belong in marketing, not functional UI labels |
| 5 | Fix "Investment" as price label — use "Price" | "Investment" is misleading in a marketplace context |

---

## Changes Per File

### `frontend/components/NotificationsView.tsx`
| Before | After |
|--------|-------|
| "Activitate" (header tag) | "Activity" |
| "Notificări" (title) | "Notifications" |
| "Reîmprospătează" (button) | "Refresh" |
| "Nu ai nicio notificare momentan." | "You have no notifications yet." |
| "Apasă pentru a evalua" | "Tap to rate" |
| "Evaluare trimisă ✅" | "Review submitted" |
| "Sfârșitul actualizărilor" | "You're all caught up" |
| "Recent" | "Just now" |

### `frontend/components/AuthUI.tsx`
| Before | After |
|--------|-------|
| "Se încarcă..." | "Loading..." |

### `frontend/app/register.tsx` (RegisterScreen)
| Before | After |
|--------|-------|
| "Se încarcă..." (loading state) | "Loading..." |

### `frontend/components/ProfilePage.tsx`
| Before | After |
|--------|-------|
| "Istoric (cumpărări / vânzări)" (settings item) | "Purchase & Sales History" |
| "TRADES" (stat label) | Remove stat or rename to "RESALES" |
| "DONATIONS" (stat label) | Remove stat |
| "My Wardrobe ♻️" (section title) | "My Wardrobe" |
| "Coming soon!" (edit profile) | "Edit Profile" (disable button gracefully instead) |

### `frontend/components/CartView.tsx`
| Before | After |
|--------|-------|
| "FREE / TRADE" (item price display) | "—" |
| "Explore the wardrobe and add clothes you love by Swiping Right ❤️" | "Browse the feed and swipe right on items you want to buy." |

### `frontend/app/item/[id].tsx`
| Before | After |
|--------|-------|
| "Investment" (price label) | "Price" |
| "This item doesn't have a description, but it's certainly waiting for a fresh start!" | "No description provided." |
| "Back to Wardrobe" (error back button) | "Go Back" |

### `frontend/app/add-item.tsx`
| Before | After |
|--------|-------|
| "New in Wardrobe" (screen title) | "List an Item" |
| "Item Story (Description)" (label) | "Description" |
| "Where can we find you?" (section title) | "Location" |
| "Help the buyer know where the item is located." | "Set a pickup or reference location for buyers." |
| "Fields pre-filled by AI — feel free to edit" | "AI-suggested fields — review before saving." |
| "Uploading Item..." | "Uploading..." |

### `frontend/app/resale/[id].tsx`
| Before | After |
|--------|-------|
| "Your resale price (RON)" (label) | "Resale Price (RON)" |
| "Relisting will move the product to your buy list and make it visible to others." | "This item will be listed in your wardrobe and visible to other users." |
| "The item was relisted with new details! ✨" (alert) | "Item relisted successfully." |
| "Awesome!" (alert button) | "Done" |

### `frontend/app/(tabs)/notifications.tsx`
| Before | After |
|--------|-------|
| "Your donation request was accepted." (hardcoded example) | Remove or replace with relevant example |
| "Activity" (title) | "Notifications" |

### `frontend/components/SwipeView.tsx`
| Before | After |
|--------|-------|
| "Wardrobe explored!" (empty state title) | "You're all caught up" |
| "We checked everything within a radius of {radius}km. Check back soon for updates!" | "No new items within {radius} km. Check back soon." |
| "Nothing yet..." (community empty title) | "Nothing here yet" |
| "Follow users in the Network tab to see their items here!" | "Follow users in the Network tab to see their listings." |
| "Finalizing addition..." | "Finishing up..." |

### `frontend/app/user/[id].tsx`
| Before | After |
|--------|-------|
| "Digital Nomad" (fallback location) | "Location not set" |

### `frontend/components/RatingModal.tsx`
| Before | After |
|--------|-------|
| "Product Rating" (title) | "Rate Your Purchase" |
| "How was the purchase for {itemName}?" | "How was your experience with {itemName}?" |
| "Very poor" | "Poor" |
| "Excellent! ✨" | "Excellent" |

---

## Files NOT Changing
- `FilterModal.tsx` — copy is clean
- `SwipeCard.tsx` — minimal text, correct
- `LoginScreen.tsx` — copy is acceptable
- `RegisterScreen.tsx` — copy is acceptable (except loading state)
- `RadiusSelector.tsx` — minimal, correct

---

## Execution Order
1. `NotificationsView.tsx` — highest density of Romanian text
2. `AuthUI.tsx` — quick single fix
3. `ProfilePage.tsx` — stale feature references
4. `CartView.tsx` — stale trade reference
5. `item/[id].tsx` — copy quality fixes
6. `add-item.tsx` — copy quality fixes
7. `resale/[id].tsx` — copy quality fixes
8. `SwipeView.tsx` — empty state improvements
9. `notifications.tsx` tab — stale donation reference
10. `user/[id].tsx` — minor fix
11. `RatingModal.tsx` — tone improvements

---

# [C] Zero-Touch Redeploy — Deployment Hardening

## Goal
A full redeploy (frontend, backend, AI engine) must come up healthy with no manual intervention (no model refresh, no manual warm-up).

## Changes
| # | File | Change | Reason |
|---|------|--------|--------|
| 1 | `ai_engine/Dockerfile` | Pre-download `openai/clip-vit-base-patch32` at build time | Model was downloaded on the first `/classify` call, exceeding the backend's 30s timeout |
| 2 | `ai_engine/service.py`, `ai_engine/classifier.py` | Eager model load in `lifespan`; `/health` reports `ready` only after CLIP is loaded; `/classify/*` return 503 when not ready | Previously `/health` reported ready before any model was loaded |
| 3 | `.github/workflows/deploy-ai-hf.yml` | `lfs: true` checkout, `git lfs install --local`, `git init -b main`, `workflow_dispatch` | CI checkout shipped an LFS pointer instead of the `.pt` checkpoint; default branch could be `master`, breaking `push main` |
| 4 | `.github/workflows/deploy-render.yml` | `workflow_dispatch` forces both deploys; `curl -f` fails the job on a bad hook | Redeploy was impossible without a path change; hook failures were silent |
| 5 | `.github/workflows/keep-alive.yml` | Cron every 10 min pings backend `/ping` and AI `/health` | Render free web services sleep after ~15 min idle; HF Spaces after ~48h |

## [C] Manual prerequisites (one-time)
- Repo variables: `BACKEND_URL`, `AI_ENGINE_URL`.
- Secrets: `HF_TOKEN` (rotate if it is the leaked one), `RENDER_DEPLOY_HOOK_FRONTEND`, `RENDER_DEPLOY_HOOK_BACKEND`.
- Render env: `EXPO_PUBLIC_API_URL` (build-time), `AI_ENGINE_URL`, `ALLOWED_ORIGINS`.

## [C] Edge cases
- Scheduled workflows only run from the default branch (`main`) and GitHub disables them after 60 days of repo inactivity.
- Cron runs can be delayed by several minutes under GitHub load — keep-alive reduces, not eliminates, cold starts.
- AI container startup is now slower (model load before serving), but no request ever hits an unloaded model.

---

# [C] Final Stage — Repo Cleanup & Single-VPS Docker Deployment

## Step 1 — Repo cleanup (approved: groups A–D) — DONE
| Group | Files | Reason |
|---|---|---|
| A | `git`, `scripts/dev/localhost)`, `check_db.js`, `test_api.js`, `test_pagination.js`, `test_hf_classify.py`, `backend/fix-cors.js`, `backend/debug_*.js`, `ai_engine/debug.log`, `ai_engine/dummy2.jpg`, `backend/render.yaml`, `frontend/render.yaml`, `frontend/vercel.json`, `*.git_remote`, `ai_engine/.git/` | Dead, broken (Firebase/GCS era), leaked token, or duplicate config |
| B | `sync.bat`, `backend/sync.bat`, `ai_engine/sync.bat`, `scripts/git/`, `.github/workflows/sync_modules.yml`, `ai_engine/.github/` | Multi-repo mirroring no longer used |
| C | `run.bat`, `run_tests.bat`, `setup_project.bat`, `bootstrap_wearwise.bat`, `scripts/dev/` | Replaced by `docker compose` |
| D | `PROMPT.md`; fix `ARCHITECTURE.md` directory map | Non-English doc; map lists non-existent dirs |
| — | `.gitignore`: `.expo/`, `.idea/`, `.pytest_cache/`, `__pycache__/`, `dist/` | DONE |

Follow-up docs that reference deleted tooling are rewritten in Step 5.

Also removed in Step 1 (2026-11-08): the Render/HF deploy path (`render.yaml`, `deploy-render.yml`, `deploy-ai-hf.yml`, `keep-alive.yml`). Rows 3–5 of the Zero-Touch Redeploy section above are obsolete; rows 1–2 still apply. Dead Firebase code: `frontend/components/ImageUploader.tsx`, `backend/middlewares/syncUserMiddleware.js`.

## Decisions (2026-11-08)
| # | Decision | Rationale |
|---|----------|-----------|
| 1 | Drop Supabase and Firebase entirely; self-host Postgres in the Docker stack | Single self-contained deployment, no external services |
| 2 | Frontend becomes **web-only**; existing Expo code is kept and Expo is used only as the web build tool. No EAS, no native builds | Avoids a 12.5k-line rewrite |
| 3 | Start with an **empty database** + demo seed; no data migration from Supabase | No production data worth keeping |
| 4 | Uploaded images stored on a **Docker volume**, served by the backend at `/uploads` | Simplest option; backed up together with the DB |

## Step 2 — Backend: own database, auth and storage
| # | File | Change |
|---|------|--------|
| 1 | `backend/drizzle/schema.ts` / `schema.js` | **DONE.** [C] Changed during implementation: password hash lives in a separate `user_credentials` table (1:1 with `users`) instead of a `users.password_hash` column — services return whole `users` rows in API responses, so a column there would leak the hash. Also added `unique_follow` + follower/followed indexes to `follows` (were only in the old hand-run SQL). Keep `auth_uid` and set it equal to `users.id` on register; avoids touching ~59 `authUid` references in 10 files; a rename can be a later refactor |
| 2 | `backend/drizzle/migrations/` | **DONE** (`0000_extensions`, `0001_baseline`, `0002_triggers_and_vector_search`). Replace the Supabase-era migration set with one fresh baseline (`drizzle-kit generate`) + one hand-written SQL migration: `CREATE EXTENSION vector`, `updated_at` triggers, HNSW index, match function. **Drop all RLS policies** (they call `auth.uid()`, which only exists in Supabase; ownership is already enforced in the backend) |
| 3 | `backend/drizzle/migrate.js` (new) | **DONE** (placed in `drizzle/` next to `db.js`; wired into `npm start` / `npm run dev`; `db.js` now reads `DATABASE_URL` with SSL opt-in via `DB_SSL=require`). Run migrations with `drizzle-orm/postgres-js/migrator` on container start, before `server.js` |
| 4 | `backend/routes/authRoutes.js`, `controllers/authController.js`, `services/authService.js`, `validators/authSchemas.js`, `config/auth.js` (new) | **DONE.** [C] Also: legacy `POST /register` removed (it created password-less accounts for any caller-supplied `uid`); `PATCH /user/:uid` now returns 403 unless the token owns that profile (the old comment claimed `verifyToken` checked this — it did not); server refuses to start without a ≥32-char `JWT_SECRET`; login is timing-safe for unknown emails. Integration tests: `npm run test:integration` (node:test, no new deps). `POST /auth/register`, `POST /auth/login`, `GET /auth/me`. Passwords hashed with `bcryptjs` (cost 12); JWT (`jsonwebtoken`, HS256, `JWT_SECRET`, 7-day expiry). Rate-limited with the existing limiter |
| 5 | `backend/middlewares/verifyToken.js` | **DONE.** Verify our JWT instead of `supabase.auth.getUser()`; keep the `req.user = { uid, id, email }` shape so downstream code is unchanged |
| 6 | `backend/services/storageService.js` | **DONE.** [C] File type detected from magic bytes, not the client MIME header. Write files to `UPLOAD_DIR` (volume) with random names, validate MIME (jpeg/png/webp) and size (5 MB); return `${PUBLIC_API_URL}/uploads/<file>` |
| 7 | `backend/routes/uploadRoutes.js` (new) + `app.js` | **DONE.** [C] `/uploads` static is mounted before the rate limiter (a feed page loads many images) and sends `Cross-Origin-Resource-Policy: cross-origin` (helmet blocks other origins by default). Own `uploadLimiter` (60/15 min). Dead base64 branch removed from `createClothesItem`. `POST /uploads` (auth, `multer` memory storage) → storageService; `express.static(UPLOAD_DIR)` at `/uploads` with long cache headers |
| 8 | `services/clothesSqlService.js`, `services/userService.js` | **DONE.** Remove `supabase.auth.admin.getUserById` fallbacks — users always exist in SQL after register |
| 9 | Delete `config/supabase.js`, `services/supabaseService.ts`, `types/supabase.ts`, `supabase/`, `scripts/test_add_product.js`, `database/seeds/sql_seed.js`, `sql_seed_manual.js` | **DONE** (also `drizzle/db.ts`, `setup_storage_policy.js`, `test_seed.js`). Supabase/Firebase-only code |
| 10 | `database/seeds/seed.js` (new) | **DONE.** [C] Demo catalog moved from `frontend/assets/wardrobe` (never imported by the app) to `backend/database/seeds/wardrobe` so the seed can run inside the backend container. Creates `demo@wearwise.app` (password from `SEED_PASSWORD`) + 21 listings; idempotent. Demo users + listings against the new schema (replaces the broken seeds) |
| 11 | `package.json` | **DONE.** Remove `@supabase/supabase-js`, `googleapis`, `@opentelemetry/api`; add `bcryptjs`, `jsonwebtoken`; scripts `migrate`, `seed`, `db:generate` |
| 12 | `.env.example` | **DONE.** Replace Firebase/Supabase vars with `DATABASE_URL`, `JWT_SECRET`, `UPLOAD_DIR`, `PUBLIC_API_URL`, `AI_ENGINE_URL`, `ALLOWED_ORIGINS` |

## Step 3 — Frontend: web-only, backend auth and uploads
| # | File | Change |
|---|------|--------|
| 1 | `frontend/config/apiClient.ts` (new) replaces `config/supabaseClient.ts` | **DONE.** `fetch` wrapper adding `Authorization: Bearer <token>`; token stored in `AsyncStorage` (localStorage on web) |
| 2 | `hooks/useAuth.ts`, `app/_layout.tsx` | **DONE.** Register/login/logout call `/auth/*`; session restored from the stored token via `GET /auth/me` instead of `supabase.auth.getSession/onAuthStateChange`. Register becomes one request (the current two-step Supabase signUp + `/register` goes away) |
| 3 | `hooks/useClothes.ts`, `hooks/useUser.ts`, `hooks/useFollow.ts` | **DONE.** [C] checkout, re-list, ratings and profile PATCH now send the token — they never did, so those calls always got 401. Image uploads → `POST /uploads` (multipart); token from apiClient |
| 4 | Delete `components/LocationPicker.tsx` (native, `react-native-maps`), `components/haptic-tab.tsx` (unused), `eas.json` | **DONE.** [C] `LocationPicker.web.tsx` renamed to `LocationPicker.tsx` (TypeScript does not resolve platform suffixes). Native-only; `LocationPicker.web.tsx` becomes the only implementation |
| 5 | `package.json` | **DONE.** Remove `@supabase/supabase-js`, `react-native-maps`, `expo-haptics`, `react-native-image-picker`, `react-native-image-resizer`, `expo-symbols`. Keep `expo-image-picker`, deck-swiper and slider (they work on web) |
| 6 | `app.json` | **DONE** (`platforms: ["web"]`; Render origin and EAS project id removed; domain added in Step 4). Remove `ios`/`android` blocks (Vercel deep links), set `web.output`, update origin to the new domain |

## Step 3b — AI engine hardening (2026-11-08)
| # | File | Change |
|---|------|--------|
| 1 | `ai_engine/Dockerfile` | **DONE.** Python 3.12 (3.10 reached end-of-life in Oct 2026); CPU-only torch; no `git` in the image; build fails if the checkpoint is a Git LFS pointer; `HF_HUB_OFFLINE=1` at runtime; `HEALTHCHECK` on `/health` `ready` |
| 2 | `ai_engine/requirements.txt`, `requirements-dev.txt` (new) | **DONE.** Pinned to the versions verified locally; removed the unused `openai/CLIP` git package plus `accelerate`, `ftfy`, `regex`; training-only `tqdm` moved to dev requirements |
| 3 | `ai_engine/service.py` | **DONE.** Removed `/classify/path` (unused; it could probe arbitrary server paths); 5 MB limit on `/classify/file` (413); one CLIP encoding shared by type and safety prediction; readiness requires both models |
| 4 | `ai_engine/binary_clothing_model.py`, `hybrid_classifier.py`, `classifier.py` | **DONE.** [C] Inference built MobileNet with `weights=DEFAULT`, downloading ImageNet weights on the first request only to overwrite them with the checkpoint; now `pretrained=False`. Exposed module-level `build_binary_model` (the training script imported it but it did not exist). Binary model is loaded eagerly at startup |
| 5 | `backend/routes/aiRoutes.js`, `services/aiService.js` | **DONE.** `/ai/analyze` now requires a token, uses `uploadLimiter` and a 5 MB limit; `HF_TOKEN` header dropped; engine 400/413 passed through instead of masked as 503. Frontend `add-item.tsx` sends the token. Tests: `tests/integration/ai.test.js` |
| 6 | Cleanup | **DONE.** Deleted dead `config.py`, `utils/logger.py`, `backend/scripts/test_ai_connection.js` (Hugging Face Spaces probe); `.dockerignore` excludes training tools, datasets and venvs; README rewritten in English |
| 7 | `.github/workflows/ci.yml` | **DONE.** AI job checks out LFS, builds the image and waits for `/health` → `ready: true` (old job used Python 3.9, which cannot run this code) |
- [C] Not done: image embeddings are never stored, so `clothing_images.ai_embedding` and `get_similar_clothes` are unused. Wiring "similar items" is a post-launch feature.
- [C] Deploy note: the VPS needs `git-lfs` installed before cloning.
- [C] Verified: image builds; container with `--network none` becomes healthy in 11 s and classifies correctly (no runtime downloads). Image trimmed by ~600 MB by fetching only the CLIP files the service loads.

## Step 4 — Production Docker stack
Target: one Linux VPS (2 vCPU / 4 GB RAM recommended; [C] measured AI engine: ~350 MB RAM, ready in ~11 s, ~0.6 s per image on CPU), Docker + Compose plugin.

| # | File | Change |
|---|------|--------|
| 1 | `docker-compose.yml` — `db` service | **DONE.** `pgvector/pgvector:pg16`, named volume `pgdata`, healthcheck `pg_isready`, not exposed publicly |
| 2 | `backend/Dockerfile` | **DONE.** [C] `node:24-alpine` (Node 20 reached end-of-life in April 2026); un-ignore and commit `backend/package-lock.json` (currently in `backend/.gitignore`) so `npm ci` works;, `npm ci --omit=dev`, non-root user, runs `migrate` then `server.js`, `HEALTHCHECK` on `/ping`, `uploads` volume mounted at `UPLOAD_DIR` |
| 3 | `ai_engine/Dockerfile` | **DONE in Step 3b.** |
| 4 | `frontend/Dockerfile` (new) | **DONE.** [C] nginx also proxies `/api/` → backend, so the site is single-origin (`EXPO_PUBLIC_API_URL=/api`): no CORS, no `api.` subdomain, and the same build works locally and online. Multi-stage: `npx expo export --platform web` with `EXPO_PUBLIC_API_URL` build arg → `nginx:alpine` with SPA fallback |
| 5 | `docker-compose.yml` | **DONE** (only nginx publishes a port, bound to 127.0.0.1 by default; backend `TRUST_PROXY` so rate limits see real client IPs). Rewrite for production: no bind mounts, `restart: unless-stopped`, `env_file`, internal network; only Caddy publishes ports; backend `depends_on` db + ai-engine with `condition: service_healthy` |
| 6 | `deploy/Caddyfile` (new) + `caddy` service | PENDING (needs domain). Caddy now only terminates TLS for `<domain>` → nginx. Automatic HTTPS: `<domain>` → frontend, `api.<domain>` → backend |
| 7 | `.dockerignore` per module (new) | **DONE.** Exclude `node_modules`, `.venv`, `.env`, `.expo`, `dist`, logs |
| 8 | `.env.example` (root, new) | **DONE** (one file for local and server; root `/.env` git-ignored). Single documented env template (`POSTGRES_PASSWORD`, `JWT_SECRET`, domain, …) |
| 9 | `deploy/backup.sh` (new) | Nightly `pg_dump` + tar of the `uploads` volume |

- [C] Verified locally (2026-11-08): `docker compose up -d --build` → all 4 services healthy; seed loads 21 listings; 23/23 end-to-end checks through nginx on :8080 (register, login, session restore, demo login, real AI analysis, upload + serve, create listing, feed images, closet, follow, profile ownership, checkout). `/ai/analyze` now detects the image type from file bytes instead of trusting the client header.

## Step 5 — Docs & CI — DONE (2026-11-08)
- Rewritten in English around Docker: `README.md`, `DEVELOPER_GUIDE.md` (config, dev workflow, database, tests, deployment, git workflow, troubleshooting), `ARCHITECTURE.md` (topology, module contracts, access rules, infrastructure), `backend/README.md` (API reference), `backend/docs/DATA_FLOW.md`, `frontend/README.md`, `docs/tasks/README.md`. Deleted `docs/GIT_WORKFLOW.md` and `docs/TESTING.md` (described removed `.bat` tooling; content moved to the developer guide).
- [C] New `docker-compose.dev.yml` overlay publishes db (`127.0.0.1:55432`, since 5432 is reserved on Windows here) and AI engine (`:7860`) for hot-reload development; `frontend/.env.example` added.
- `ci.yml`: backend integration tests on Node 24 against a pgvector service container (35 tests); frontend web export; `docker compose config` validation for both compose files; AI image build + readiness (from Step 3b). Concurrency group cancels superseded runs. Backend job verified locally with a clean `npm ci` (35/35).
- [C] DONE: deleted unused `frontend/components/ui/` (45 template files importing uninstalled packages); `npm run typecheck` passes with 0 errors and runs in CI. `expo lint` still reports 5 pre-existing errors, so it is not in CI yet.
- [C] DONE: `CODING_STANDARDS.md` updated with the user's approval: web-only platform, apiClient rule, a new Security Rules section, forward-only migrations, soft delete via `status`/`deleted_at`, node:test integration testing, runtime versions, and a Definition of Done based on typecheck + tests + healthy compose stack.
- [C] Public-repo hardening: CI `permissions: contents: read`; Dependabot (npm, pip, docker, actions); `SECURITY.md`; `npm audit fix` (backend 10 → 2 vulnerabilities, frontend 51 → 29, no criticals left); zod arrays bounded (cart ≤ 50, images ≤ 10, URLs only) to mitigate the zod 3 memory advisory. Remaining: zod 4 and Express 5 majors (backend), Expo SDK major (frontend).

## Public release preparation (2026-11-08)
- [C] Seed catalog removed (user decision): the product data and 78 photos appeared to come from a retailer's online store (copyright risk in a public repo). `seed.js` now creates 14 generic listings with placeholder PNGs generated in code. Catalog paths (`frontend/assets/wardrobe/`, `backend/database/seeds/wardrobe/`, `dummy.jpg`) purged from all history.
- [C] Commit author emails rewritten to the GitHub noreply address (user decision); repo-local `user.email` set to it.
- [C] License: none, all rights reserved (user decision); stated in README.

## Step 6 — Hosting on Google Cloud e2-micro (Always Free) (2026-11-08)
User decision: Oracle signup failed (existing account); chose Google Cloud's always-free **e2-micro** (1 GB RAM, 30 GB disk, US region) with `wearwise.otnielcodes.com` (DNS at Spaceship).

[C] Measured footprint (local, under 3 parallel AI analyses): ai-engine 395 MB, backend 43 MB, Postgres 25 MB, nginx 13 MB → ~505 MB incl. Caddy. Fits 1 GB with a 2 GB swap file. Building the AI image on the VM would not fit, so images are **built by GitHub Actions and published to GHCR**; the VM only pulls.

| # | File | Change |
|---|------|--------|
| 1 | `.github/workflows/publish-images.yml` (new) | On push to `main` (and manual): build `backend`, `frontend`, `ai-engine` (LFS checkout) for linux/amd64, push to `ghcr.io/oti404/wearwise-<service>:latest` and `:<sha>` |
| 2 | `docker-compose.prod.yml` (new overlay) | Use GHCR images (`--no-build`), add `caddy` on 80/443 with automatic HTTPS, remove nginx's host port, low-memory Postgres settings, smaller DB pool |
| 3 | `deploy/Caddyfile` (new) | `{$DOMAIN}` → `frontend:80`, gzip/zstd, HSTS |
| 4 | `deploy/setup.sh` (new) | One command on a fresh Ubuntu VM: swap, Docker, clone, generate `.env` with random secrets, pull + start, daily backup cron. Idempotent |
| 5 | `deploy/update.sh`, `deploy/backup.sh` (new) | Pull new images and restart; nightly `pg_dump` + uploads archive, 7-day retention |
| 6 | `deploy/README.md` (new) + `DEVELOPER_GUIDE.md` | Step-by-step: Google Cloud VM creation, firewall, Spaceship DNS record, first deploy, updates, backups |

[C] DONE and verified locally: production overlay with Caddy (`DOMAIN=localhost`) → all services healthy, Postgres low-memory settings applied, nginx no longer published, HTTP→HTTPS redirect, HSTS; end-to-end 32/32 through HTTPS; backup produced a full dump (8 tables) and an uploads archive (30/30 files); shellcheck clean. The publish workflow and the GCP VM itself can only be verified on GitHub and Google Cloud.

[C] Constraints to document: free egress is 1 GB/month (≈ 1,000 first visits), US regions only (~120 ms from Romania), and GHCR packages must be public (or the VM logs in) for anonymous pulls.

## Execution order & commits
Each item is at least one commit. The app runs locally after Step 3 (`docker compose up db` + local backend/frontend).
1. Step 2 rows 1–3 (schema, migrations, migrator) → 2. rows 4–5 (auth) → 3. rows 6–7 (uploads) → 4. rows 8–12 (Supabase removal, seed) → 5. Step 3 → 6. Step 4 → 7. Step 5.

## [C] Open questions / edge cases
- **Domain + VPS provider still undecided** — needed for the Caddyfile, `PUBLIC_API_URL`, CORS and `app.json`. Not blocking until Step 4.
- `EXPO_PUBLIC_*` vars are baked in at build time — changing the API URL requires rebuilding the frontend image.
- No password reset / email verification in this scope (Supabase used to provide it). Adding it needs an SMTP provider — proposed as a follow-up.
- JWT is stateless: logout only deletes the token client-side, and a stolen token stays valid until expiry (7 days). Acceptable for launch; refresh tokens can come later.
- Uploads on a volume are lost if the VPS disk is lost — `deploy/backup.sh` must copy off-server to be a real backup.
- [C] Demo catalog product names/codes look like a real retailer's catalog; if the photos are theirs, use the seed only for local/demo environments, not the public site.
- [C] FIXED 2026-11-08 (`abaa8e3`): `GET /user/:uid` looks up by uid only and returns email/phone to the owner only; phone sign-in moved into `POST /auth/login` (`identifier` = email or phone, phones unique); `GET /notifications/:userId` requires the owner's token; `POST /ratings` requires a token and must answer the rater's own pending `rating_request` (seller/item taken from it, no double rating); user search no longer matches or leaks email. 14 access-control integration tests (`tests/integration/security.test.js`).
- [C] DONE: all backend messages, stored notification texts, frontend UI strings and code comments translated to English; rate-limit errors use the standard `{ status, message }` shape.
- [C] Still open: `middlewares/security.js` is unused and requires packages that are not installed; `CODING_STANDARDS.md` requires `deleted_at` on all tables, none has it.
- [C] FIXED: checkout claimed items with read-then-update, so simultaneous buyers could all succeed (reproduced: one item sold 6–9 times out of 10 parallel checkouts). Now a single conditional `UPDATE … WHERE status = 'active' AND user_id <> buyer` per item; buying your own item is rejected; duplicate cart ids are de-duplicated; malformed ids return 400. Tests: `tests/integration/checkout.test.js`.
- The live Render/HF/Supabase deployment will drift from the code and should be shut down once the VPS is live.

---

# [C] Pre-Launch Audit — Responsive UI, AI and Database Security (2026-11-30)
Status: **DONE for steps 1–4 (2026-11-30); step 5 (off-site backups) and D3 (least-privileged DB role) open.** Findings came from reading the code; UI findings were confirmed with screenshots.

## Findings
| # | Area | Finding | Severity |
|---|------|---------|----------|
| S1 | UI | `Dimensions.get('window')` is read once at module load in 7 files (`SwipeView`, `SwipeCard`, `ProfilePage`, `FilterModal`, `LocationPicker`, `item/[id]`, `user/[id]`). On desktop the swipe card and profile grid scale to the full browser width; nothing reacts to window resize or rotation | High (UX) |
| S2 | UI | `BottomNav` is capped at 448 px while the content is full width, so the desktop layout looks inconsistent | Medium |
| A1 | AI | The `is_safe` / `is_clothing` check is enforced only in `add-item.tsx`. `POST /uploads` + `POST /clothes` accept any image, so the content filter can be bypassed with direct API calls | High |
| A2 | AI | No concurrency limit on AI inference. On a 1 GB e2-micro, a few parallel `/ai/analyze` calls saturate the CPU and time out for everyone | High |
| A3 | AI | Decompression bomb: a 5 MB PNG can declare ~90 M pixels (~270 MB RGB once decoded). Pillow only raises above ~179 M pixels, so 2–3 such requests can OOM the AI engine | High |
| A4 | AI | AI rate limit is per IP only (shares the upload limiter); per-account limit missing | Low |
| A5 | AI | FastAPI `/docs` enabled (internal network only) | Low |
| D1 | DB | `limit` query parameter is uncapped on `GET /clothes`, notifications, following feed, suggestions and user search: `?limit=1000000` returns the whole table with images (DoS on 1 GB RAM). Invalid `cursor` produces a 500 | High |
| D2 | DB | `getUserCloset` and `getUserRatings` are unbounded | Low |
| D3 | DB | The backend connects as the Postgres superuser. No SQL injection was found (all queries are parameterised), but a least-privileged role would limit the blast radius | Medium (post-launch) |
| D4 | DB | Backups stay on the same VM disk; losing the disk loses the backups | Medium |
| P1 | Privacy | Uploaded photos keep EXIF metadata, including GPS coordinates of where the photo was taken (often the seller's home) | High |
| I1 | Infra | No `frame-ancestors` / `X-Frame-Options` (clickjacking); the JWT lives in localStorage, so XSS hardening matters | Medium |
| I2 | Infra | CORS falls back to `*` when `ALLOWED_ORIGINS` is unset (single-origin setup, so default should be "no cross-origin") | Low |

Already sound: JWT secret enforced (≥32 chars), bcrypt 12, timing-safe login, password hashes isolated, ownership checks with tests, upload type from magic bytes, DB/AI not exposed publicly, `TRUST_PROXY=2` set by `setup.sh`.

## Proposed changes (one commit each, in order)
1. **Security — backend** (`config/`, `validators/`, `routes/`, `services/`): zod query schemas capping `limit` at 50 and validating `cursor`; AI concurrency gate (max 2 in flight, otherwise 503 "busy"); per-user AI limiter; CORS default `false`; strip EXIF from JPEG/WebP/PNG in `storageService` (byte-level, no new dependency); server-side AI check of uploaded listing images (see open question Q2). Integration tests for each.
2. **Security — AI engine** (`service.py`): reject images above 40 M pixels before decoding, `Image.draft` for JPEG, disable `/docs`/`/redoc`/`openapi.json`.
3. **Security — edge** (`deploy/Caddyfile`): `X-Frame-Options DENY`, `Content-Security-Policy: frame-ancestors 'none'`, `Permissions-Policy` (camera/mic/geolocation only as needed).
4. **Responsive UI** (frontend): replace module-level `Dimensions` with `useWindowDimensions`; shared `useLayout()` hook (breakpoints 600 / 1024); see Q1 for the desktop layout. Verified with screenshots at 375, 768 and 1440 px.
5. **Backups** (optional): off-site copy of the nightly backup.

## Open questions
- **Q1 — desktop layout:** (a) centred app column (~480 px feed, wider grids on profile/closet) or (b) full desktop layout (side navigation, multi-column feed)?
- **Q2 — server-side AI check:** run classification inside `POST /uploads` (simplest, every image checked, +~1–2 s per image on e2-micro) or only on the first/primary image of a listing?

## Decisions (2026-11-30)
- Q1: **(a)** centred column — 480 px for most screens, 960 px for profile, other users' closets and network.
- Q2: **every uploaded image** is checked server-side; listing photos must be clothing, every image (avatars too) must be safe.

## [C] Implementation notes
| Commit | Change |
|---|---|
| `436452c` | Query schemas (`validators/querySchemas.js`, `validate(schema, 'query')`): `limit` 1–50, ISO `cursor`, search `q` ≤ 100 chars; services also clamp to 50; LIKE wildcards escaped; closet capped at 200, ratings at 100 |
| `754800a` | AI gate in `aiService` (2 running, 4 queued, else 503; `AI_MAX_CONCURRENCY`, `AI_MAX_QUEUE`); `aiUserLimiter` 40/15 min per account on `/ai/analyze`; CORS denies other origins unless listed |
| `7462675` | `POST /uploads` fails closed through the AI check (`kind=avatar` skips only the clothing rule); results cached by SHA-256 for 15 min so the add-item analysis is reused (one inference per photo). Metadata stripped without re-encoding or new dependencies (`services/imageMetadata.js`): JPEG keeps only the Orientation tag, PNG drops text/eXIf chunks, WebP drops EXIF/XMP. Verified on a real JPEG with GPS: GPS and camera data gone, orientation kept |
| `bb9bf79` | AI engine: > 40 MP rejected with 413 before decoding, JPEG `draft` decoding, docs/OpenAPI disabled; `ai_engine/tests/test_image_loading.py` (run locally: CI does not install torch) |
| `fe34e8d` | Map iframe `sandbox="allow-scripts"` + SRI on Leaflet (unpkg script could previously read the JWT from localStorage) + `postMessage` source check; Caddy: `frame-ancestors 'none'`, `X-Frame-Options`, `Permissions-Policy`, COOP |
| `509d93f` | `hooks/useLayout.ts` + `ColumnWidthContext`; root layout renders a centred column; all module-level `Dimensions.get` removed; swipe cards sized from column and available height (library card style and thresholds overridden); profile/user grids 2–4 columns; sheets capped at 560 px; compact header under 400 px |

Tests: backend 54/54 integration tests; AI engine 5/5; frontend typecheck clean; screenshots at 375 / 768 / 1440 px.

## [C] Still open
- **Full CSP** (`script-src`) not added: the map iframe uses `srcdoc`, which inherits the page CSP and needs an inline script; needs a nonce/hash approach or moving the map page to a static file.
- **D3** least-privileged DB role, **D4** off-site backups.
- WebP uploads lose EXIF orientation (rare: phone cameras produce JPEG).
- Uploads now depend on the AI engine being up (fail closed by design).
- Suggested `CODING_STANDARDS.md` rule (needs approval): use `useLayout()`, never `Dimensions.get` at module level.


## Step 7 — Move hosting to the otnielcodes server (2026-11-30) [C]
Context: all projects now run on one shared server (Oracle A1, **ARM64**, 1 OCPU, 6 GB RAM) with a central
Caddy and a server-side deploy flow (private repo `otnielcodes-infra`). DNS `*.otnielcodes.com` already points
there, so `wearwise.otnielcodes.com` reaches the new server. **No data transfer**: the database starts empty.

### Proposed changes (branch `chore/oracle-hosting`, squash-merged to `main`)
| # | File(s) | Change |
|---|---|---|
| 1 | `deploy/compose.server.yml` (new), `deploy/app.env.example` (new) | Server-only stack: GHCR images tagged with the commit SHA, secrets from `app.env`, **no published ports**. `db`, `ai-engine` and `backend` only on the internal network; `frontend` also joins the shared `caddy_default` network (alias `wearwise-frontend`). Tuned for 1 vCPU: `OMP_NUM_THREADS=1`, `AI_MAX_CONCURRENCY=1`, `DB_POOL_MAX=5`, `TRUST_PROXY=2`; the low-memory Postgres settings are kept. |
| 2 | `frontend/Dockerfile`, `frontend/deploy/nginx.conf`, `docker-compose.yml` | nginx runs **non-root on 8080**; it proxies `/api` to the alias `wearwise-backend` instead of `backend` (on the shared network another project also has a service named `backend`, and Docker DNS could resolve to it); `charset utf-8`. Local compose: port mapping to 8080 and the same alias. |
| 3 | `.github/workflows/deploy.yml` (new) replaces `publish-images.yml` | Build the three images for **linux/arm64** on a native ARM runner (LFS checkout for the model), push `:<sha>` and `:latest`, then deploy over SSH with a key that can only run this project's deploy command. |
| 4 | remove `docker-compose.prod.yml`, `deploy/Caddyfile`, `deploy/setup.sh`, `deploy/update.sh`, `deploy/backup.sh`; rewrite `deploy/README.md`; update `README.md`, `DEVELOPER_GUIDE.md` | The Google Cloud single-VM setup is replaced. Its security headers move unchanged to the central Caddy site. |
| 5 | `otnielcodes-infra` (other repo) | `pgvector/pgvector` allow-listed for this project only; Caddy site with the same headers and an 8 MB body limit; deploy health wait raised to 300 s. |

### Edge cases / risks
- **ARM64**: torch 2.10 has CPU wheels for aarch64. The first image build is slow (~10–15 min).
- **1 vCPU** (e2-micro had 2 shared): AI inference is slower; estimate ~1–1.5 s per image, concurrency limited to 1.
- Startup chain db → ai-engine (models load) → backend → frontend can exceed 3 min, hence the 300 s wait.
- Nightly backups from `deploy/backup.sh` go away with the VM setup; off-site backups (**D4**) stay open and will be done centrally.
- An existing Google Cloud VM, if still running, no longer receives traffic and can be stopped.

### Verification (Definition of Done)
No application code changes, so typecheck and integration tests are unaffected (CI runs them). Locally:
`docker compose up -d --build` → all services healthy; the server compose passes the server's validator.
On the server: first deploy behind the maintenance page, check from inside, then go live.
