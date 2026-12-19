# SocialClipper Self-Hosted Worker

Run this tiny standalone `yt-dlp` + `ffmpeg` server on your **home PC, Raspberry Pi, or a clean VPS** (outside heavily flagged cloud datacenter IPs). End users never need to link a YouTube account or export cookies.

## 1. Run with Docker (recommended)

```bash
cd worker
cp .env.example .env
# Set a strong WORKER_API_KEY before exposing publicly!
docker compose up -d --build
```

Verify it is live:

```bash
curl http://127.0.0.1:8787/health
```

*(Or run without Docker using Node 20+, `yt-dlp`, and `ffmpeg` installed: `npm install && npm start`.)*

## 2. Expose Securely (HTTPS)

If hosting from a home PC or private VPS, expose port `8787` with a free **Cloudflare Tunnel** (`cloudflared tunnel --url http://127.0.0.1:8787`) or your reverse proxy, and set `PUBLIC_BASE_URL` in `.env` to that HTTPS URL.

## 3. Connect to SocialClipper

1. Open SocialClipper → **Admin Panel** → **YouTube Cloud Engine** tab.
2. Under **External Extraction API**:
   - **Provider Type:** `Custom JSON Extractor API`
   - **Endpoint URL:** `https://your-worker-url/extract`
   - **API Key:** same value as `WORKER_API_KEY`
3. Click **Save** → **Test Extractor**.

## Optional: PO Token Sidecar / Proxy

- Uncomment `bgutil-provider` in `docker-compose.yml` and set `POT_PROVIDER_URL=http://bgutil-provider:4416` for anonymous PO token generation (no account required).
- If your VPS IP ever gets throttled, set `YT_PROXY_URL=socks5://127.0.0.1:1080` pointing to a local Cloudflare WARP `wireproxy` or residential proxy.
