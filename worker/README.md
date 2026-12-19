# SocialClipper Worker + Rotating Residential Proxy

Deploy this standalone `yt-dlp` + `ffmpeg` extraction worker outside AI Studio's blocked cloud IP and attach a **rotating residential proxy pool**. End users never link a YouTube account.

## Option A — Test Immediately Inside SocialClipper (Fastest, 0 Extra Servers)

Before deploying a separate worker, you can paste a rotating residential proxy URL (or multi-line pool) right into **SocialClipper → Admin Panel → Optional Residential Proxy Pool**. Both the main app and this worker support:

- **Single proxy:** `http://user:pass@proxy-host:8000`
- **Session-rotating gateway (recommended):** `http://user-session-{session}:pass@gate.provider.com:8080` *(auto-generates a fresh `{session}` ID on every retry)*
- **Multi-proxy pool:** One proxy per line or comma-separated *(round-robin with automatic cooldown on 403/429/bot blocks)*

---

## Option B — Deploy This Dedicated Worker (Production)

### 1. Choose a Deployment Host

**Fly.io (2 commands):**
```bash
cd worker
fly launch --no-deploy --copy-config
fly volumes create worker_cache --size 2
fly secrets set WORKER_API_KEY="$(openssl rand -hex 24)" \
  YT_PROXY_URL="http://user-session-{session}:pass@gate.provider.com:8080"
fly deploy
```

**Railway:**
1. Push `worker/` to a GitHub repo and click **New Project → Deploy from GitHub**.
2. Railway auto-detects `Dockerfile` and `railway.json`.
3. Add env vars: `WORKER_API_KEY`, `YT_PROXY_URL` (or `YT_PROXY_POOL`), and optionally `PUBLIC_BASE_URL`.

**Render:**
Use the included `render.yaml` Blueprint (auto-generates `WORKER_API_KEY` and prompts for `YT_PROXY_URL` / `YT_PROXY_POOL`).

**Docker VPS / Home PC:**
```bash
cd worker
cp .env.example .env   # set WORKER_API_KEY and YT_PROXY_URL / YT_PROXY_POOL
docker compose up -d --build
```
*(Optional: Uncomment `bgutil-provider` in `docker-compose.yml` and set `POT_PROVIDER_URL=http://bgutil-provider:4416` for anonymous PO tokens.)*

### 2. Verify Health

```bash
curl https://your-worker-url/health
```
Confirm `"proxyConfigured": true`, `"ffmpegAvailable": true`, and `"ytDlpVersion"` is present (credentials are never returned by `/health`).

### 3. Connect to SocialClipper

1. Open **SocialClipper → Admin Panel → YouTube Cloud Engine**.
2. Under **External Extraction API**:
   - **Provider Type:** `Custom JSON Extractor API`
   - **Endpoint URL:** `https://your-worker-url/extract`
   - **API Key:** exact value of `WORKER_API_KEY`
3. Click **Save** → **Test Extractor**.
