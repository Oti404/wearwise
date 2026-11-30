# Deploying WearWise (wearwise.otnielcodes.com)

WearWise runs on a shared **ARM64** server (Oracle A1: 1 vCPU, 6 GB RAM) together with other projects. A central
Caddy terminates HTTPS for every site. The server itself (users, firewall, Docker, Caddy, the deploy scripts) is
managed from the private `otnielcodes-infra` repository; this repository only provides the images and
[`compose.server.yml`](./compose.server.yml).

```
Browser ──HTTPS──► Caddy (central, shared) ──► wearwise-frontend:8080 (nginx, static app)
                                                   │ /api  (project's internal network only)
                                                   ▼
                                      wearwise-backend:3000 ──► db (Postgres 16 + pgvector)
                                                   └──────────► ai-engine:7860 (CLIP + clothing classifier)
```

## How a deploy works
1. A push to `main` runs [`.github/workflows/deploy.yml`](../.github/workflows/deploy.yml). It builds the three images
   for `linux/arm64` on a native ARM runner (with the LFS model checkpoint) and pushes them to GHCR as `:<sha>`.
2. The workflow sends the commit SHA and `compose.server.yml` to the server over SSH. The SSH key can only run this
   project's deploy command; the server chooses the project from the key, not from the request.
3. The server validates the compose file (no published ports, no builds, no host mounts, only allowed images),
   pulls the images, and starts them with `up --wait`. A failed deploy turns the workflow red and leaves the
   previous good version recorded for a manual rollback.

Repository secrets: `DEPLOY_HOST`, `DEPLOY_KNOWN_HOSTS`, `DEPLOY_SSH_KEY`.

## Secrets
On the server only, in `/srv/projects/wearwise/app.env` (chmod 600, owned by the `deploy` user), following
[`app.env.example`](./app.env.example). They are generated on the server and never committed.

## Day-to-day (on the server, as the admin user)
| Task | Command |
|---|---|
| Status | `sudo docker compose -p wearwise ps` |
| Logs | `sudo docker compose -p wearwise logs -f backend` (or `ai-engine`, `frontend`, `db`) |
| Resource usage | `sudo docker stats` |
| Roll back to the last good version | `sudo /srv/infra/deploy/rollback.sh wearwise` |
| Roll back to a specific commit | `sudo /srv/infra/deploy/rollback.sh wearwise <sha>` |
| Show the maintenance page | set `MAINTENANCE=on` in `otnielcodes-infra/projects/wearwise.conf` and push |
| Load demo data | `sudo docker compose -p wearwise exec backend npm run seed`; password: `sudo grep SEED_PASSWORD /srv/projects/wearwise/app.env` (user `demo@wearwise.app`) |

The folder `/srv/projects/wearwise` belongs to the `deploy` user, so use `-p wearwise` instead of `cd`-ing into it.

## Notes
- **One vCPU:** the AI engine runs single-threaded (`OMP_NUM_THREADS=1`) and the backend runs one analysis at a time
  (`AI_MAX_CONCURRENCY=1`); other requests wait in the backend's queue.
- **Startup:** db → ai-engine (loads both models) → backend (runs migrations) → frontend. The first start can take a
  few minutes; the server waits up to 5 minutes for every service to become healthy.
- **Backups:** not set up yet for this server (see D4 in `IMPLEMENTATION.md`). Data lives in the volumes
  `wearwise_pgdata` and `wearwise_uploads`.

## Troubleshooting
| Symptom | Cause / fix |
|---|---|
| Deploy fails at *Host key verification* | `DEPLOY_KNOWN_HOSTS` is wrong; the step prints the fingerprint it found |
| Deploy fails at *pull* | The GHCR package `wearwise-*` is private: GitHub → Packages → package settings → make it public |
| `ai-engine` stays *starting* | The first model load is slow on one vCPU; check `logs ai-engine` |
| 502 from Caddy | The frontend isn't healthy: `ps`, then `logs frontend` |
| Uploads return 503 | The AI engine is down; uploads fail closed by design |
