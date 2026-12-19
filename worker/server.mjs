import express from "express";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawn, execFileSync } from "node:child_process";

const PORT = Number(process.env.PORT || 8787);
const HOST = process.env.HOST || "0.0.0.0";
const WORKER_API_KEY = (process.env.WORKER_API_KEY || "").trim();
const PUBLIC_BASE_URL = (process.env.PUBLIC_BASE_URL || "").replace(/\/+$/, "");
const YT_PROXY_URL = (process.env.YT_PROXY_URL || "").trim();
const YT_COOKIES_PATH = (process.env.YT_COOKIES_PATH || "").trim();
const POT_PROVIDER_URL = (process.env.POT_PROVIDER_URL || "").trim();
const CACHE_DIR = path.resolve(process.env.CACHE_DIR || path.join(process.cwd(), "cache"));
const CACHE_TTL_MS = Math.max(5, Number(process.env.CACHE_TTL_MINUTES || 120)) * 60 * 1000;

const ALLOWED_YT_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "music.youtube.com",
  "youtu.be"
]);

const VIDEO_ID_RE = /^[a-zA-Z0-9_-]{11}$/;
const SAFE_FILE_RE = /^[a-zA-Z0-9_-]{11}\.mp4$/;

fs.mkdirSync(CACHE_DIR, { recursive: true });

function safeCompareSecret(provided, expected) {
  if (!expected) return true;
  if (!provided) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function readBearerOrKey(req) {
  const auth = String(req.headers.authorization || "");
  if (auth.startsWith("Bearer ")) return auth.slice(7).trim();
  if (auth.startsWith("Api-Key ")) return auth.slice(8).trim();
  return String(req.headers["x-api-key"] || "").trim();
}

function requireApiKey(req, res, next) {
  if (!WORKER_API_KEY) return next();
  const provided = readBearerOrKey(req);
  if (!safeCompareSecret(provided, WORKER_API_KEY)) {
    return res.status(401).json({ error: "Unauthorized: invalid or missing API key" });
  }
  return next();
}

function extractVideoId(inputUrl, explicitId) {
  if (explicitId && VIDEO_ID_RE.test(explicitId)) return explicitId;
  if (!inputUrl || typeof inputUrl !== "string") return null;
  let parsed;
  try {
    parsed = new URL(inputUrl.trim());
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_YT_HOSTS.has(host)) return null;

  if (host === "youtu.be") {
    const seg = parsed.pathname.split("/").filter(Boolean)[0] || "";
    return VIDEO_ID_RE.test(seg) ? seg : null;
  }

  const v = parsed.searchParams.get("v") || "";
  if (VIDEO_ID_RE.test(v)) return v;

  const parts = parsed.pathname.split("/").filter(Boolean);
  if (parts.length >= 2 && ["shorts", "embed", "live", "v"].includes(parts[0]) && VIDEO_ID_RE.test(parts[1])) {
    return parts[1];
  }
  return null;
}

function detectBinary(cmd) {
  try {
    return execFileSync("which", [cmd], { encoding: "utf8" }).trim() || null;
  } catch {
    return null;
  }
}

const YT_DLP_BIN = process.env.YT_DLP_BIN || detectBinary("yt-dlp") || "yt-dlp";
const FFMPEG_BIN = process.env.FFMPEG_BIN || detectBinary("ffmpeg") || "ffmpeg";

function getToolVersion(bin, flag = "--version") {
  try {
    return execFileSync(bin, [flag], { encoding: "utf8", timeout: 4000 }).split("\n")[0].trim();
  } catch {
    return null;
  }
}

function cleanupExpiredCache() {
  const now = Date.now();
  try {
    for (const entry of fs.readdirSync(CACHE_DIR)) {
      const fullPath = path.resolve(CACHE_DIR, entry);
      if (!fullPath.startsWith(CACHE_DIR + path.sep)) continue;
      const stat = fs.statSync(fullPath);
      if (stat.isFile() && now - stat.mtimeMs > CACHE_TTL_MS) {
        fs.unlinkSync(fullPath);
      }
    }
  } catch {
    // ignore cleanup errors
  }
}

setInterval(cleanupExpiredCache, 15 * 60 * 1000).unref();

const inflight = new Map();

function buildBaseArgs() {
  const args = ["--no-playlist", "--no-warnings", "--js-runtimes", "node"];
  if (YT_PROXY_URL) {
    args.push("--proxy", YT_PROXY_URL);
  }
  if (YT_COOKIES_PATH && fs.existsSync(YT_COOKIES_PATH)) {
    args.push("--cookies", YT_COOKIES_PATH);
  }
  if (POT_PROVIDER_URL) {
    args.push("--extractor-args", `youtubepot-bgutilhttp:base_url=${POT_PROVIDER_URL}`);
  }
  return args;
}

function runYtDlp(args, timeoutMs = 180000) {
  return new Promise((resolve, reject) => {
    const proc = spawn(YT_DLP_BIN, args, { shell: false });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      proc.kill("SIGKILL");
      reject(new Error("yt-dlp timed out"));
    }, timeoutMs);

    proc.stdout.on("data", (chunk) => {
      if (stdout.length < 20000) stdout += chunk.toString();
    });
    proc.stderr.on("data", (chunk) => {
      if (stderr.length < 20000) stderr += chunk.toString();
    });
    proc.on("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
    proc.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0) {
        resolve({ stdout: stdout.trim(), stderr: stderr.trim() });
      } else {
        const line = stderr.split("\n").find((l) => l.includes("ERROR:")) || stderr.slice(0, 260);
        reject(new Error(line || `yt-dlp exited with code ${code}`));
      }
    });
  });
}

async function fetchMetadata(watchUrl) {
  try {
    const res = await runYtDlp([...buildBaseArgs(), "--dump-single-json", "--skip-download", watchUrl], 45000);
    const data = JSON.parse(res.stdout);
    return {
      title: typeof data.title === "string" ? data.title : undefined,
      duration: typeof data.duration === "number" ? data.duration : undefined
    };
  } catch {
    return {};
  }
}

async function downloadVideo(videoId, maxHeight) {
  const safeFile = `${videoId}.mp4`;
  const finalPath = path.resolve(CACHE_DIR, safeFile);
  if (!finalPath.startsWith(CACHE_DIR + path.sep)) {
    throw new Error("Invalid output path");
  }

  if (fs.existsSync(finalPath) && fs.statSync(finalPath).size > 50 * 1024) {
    return { filePath: finalPath, cached: true };
  }

  if (inflight.has(videoId)) {
    return inflight.get(videoId);
  }

  const job = (async () => {
    const watchUrl = `https://www.youtube.com/watch?v=${videoId}`;
    const height = Math.min(1080, Math.max(360, Number(maxHeight) || 1080));
    const tmpPath = path.resolve(CACHE_DIR, `${videoId}.${Date.now()}.tmp.mp4`);

    const formatSelector = `bestvideo[height<=${height}][ext=mp4]+bestaudio[ext=m4a]/bestvideo[height<=${height}]+bestaudio/best[height<=${height}][ext=mp4]/best`;

    try {
      await runYtDlp([
        ...buildBaseArgs(),
        "-f",
        formatSelector,
        "--merge-output-format",
        "mp4",
        "-o",
        tmpPath,
        watchUrl
      ]);

      if (!fs.existsSync(tmpPath) || fs.statSync(tmpPath).size <= 50 * 1024) {
        throw new Error("Downloaded file was empty or incomplete");
      }

      fs.renameSync(tmpPath, finalPath);
      const meta = await fetchMetadata(watchUrl);
      return { filePath: finalPath, cached: false, ...meta };
    } finally {
      try {
        if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
      } catch {
        // ignore
      }
      inflight.delete(videoId);
    }
  })();

  inflight.set(videoId, job);
  return job;
}

const app = express();
app.use(express.json({ limit: "64kb" }));

app.get("/health", (_req, res) => {
  res.json({
    ok: true,
    ytDlpVersion: getToolVersion(YT_DLP_BIN, "--version"),
    ffmpegAvailable: Boolean(getToolVersion(FFMPEG_BIN, "-version")),
    authRequired: Boolean(WORKER_API_KEY),
    proxyConfigured: Boolean(YT_PROXY_URL),
    potProviderConfigured: Boolean(POT_PROVIDER_URL)
  });
});

async function handleExtract(req, res) {
  const rawUrl = req.method === "GET" ? String(req.query.url || "") : String(req.body?.url || "");
  const rawId = req.method === "GET" ? String(req.query.videoId || "") : String(req.body?.videoId || "");
  const rawQuality = req.method === "GET" ? req.query.quality : req.body?.quality;

  const videoId = extractVideoId(rawUrl, rawId);
  if (!videoId) {
    return res.status(400).json({ error: "Provide a valid YouTube URL or 11-character videoId" });
  }

  try {
    const result = await downloadVideo(videoId, rawQuality);
    const relativePath = `/files/${videoId}.mp4`;
    const fileUrl = PUBLIC_BASE_URL ? `${PUBLIC_BASE_URL}${relativePath}` : relativePath;

    res.json({
      success: true,
      videoId,
      title: result.title || `YouTube Video ${videoId}`,
      duration: result.duration || null,
      cached: result.cached,
      mimeType: "video/mp4",
      videoUrl: fileUrl,
      streamUrl: fileUrl,
      downloadUrl: fileUrl
    });
  } catch (err) {
    res.status(502).json({
      success: false,
      error: err?.message || "Extraction failed"
    });
  }
}

app.get("/extract", requireApiKey, handleExtract);
app.post("/extract", requireApiKey, handleExtract);

app.get("/files/:filename", requireApiKey, (req, res) => {
  const filename = path.basename(req.params.filename);
  if (!SAFE_FILE_RE.test(filename)) {
    return res.status(400).json({ error: "Invalid filename" });
  }
  const resolved = path.resolve(CACHE_DIR, filename);
  if (!resolved.startsWith(CACHE_DIR + path.sep) || !fs.existsSync(resolved)) {
    return res.status(404).json({ error: "File not found or expired" });
  }

  const stat = fs.statSync(resolved);
  const total = stat.size;
  const range = req.headers.range;

  res.setHeader("Content-Type", "video/mp4");
  res.setHeader("Accept-Ranges", "bytes");

  if (range) {
    const match = /bytes=(\d*)-(\d*)/.exec(range);
    const start = match && match[1] ? Number(match[1]) : 0;
    const end = match && match[2] ? Math.min(Number(match[2]), total - 1) : total - 1;
    if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= total) {
      return res.status(416).setHeader("Content-Range", `bytes */${total}`).end();
    }
    res.status(206);
    res.setHeader("Content-Range", `bytes ${start}-${end}/${total}`);
    res.setHeader("Content-Length", end - start + 1);
    return fs.createReadStream(resolved, { start, end }).pipe(res);
  }

  res.setHeader("Content-Length", total);
  return fs.createReadStream(resolved).pipe(res);
});

app.listen(PORT, HOST, () => {
  console.log(`SocialClipper Worker listening on http://${HOST}:${PORT}`);
  if (!WORKER_API_KEY) {
    console.warn("WARNING: WORKER_API_KEY is unset. Set a strong secret before exposing publicly.");
  }
});
