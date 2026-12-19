const DEFAULT_APP_URL = "https://ais-dev-cbhnpemk4hrodkop54pjxa-23354852179.us-west2.run.app";

const tabStatus = document.getElementById("tabStatus");
const openStudioBtn = document.getElementById("openStudioBtn");
const videoFileInput = document.getElementById("videoFileInput");
const fileLabel = document.getElementById("fileLabel");
const uploadBtn = document.getElementById("uploadBtn");
const uploadMsg = document.getElementById("uploadMsg");
const appUrlInput = document.getElementById("appUrlInput");
const saveSettingsBtn = document.getElementById("saveSettingsBtn");
const settingsMsg = document.getElementById("settingsMsg");

let currentAppUrl = DEFAULT_APP_URL;
let activeYoutubeUrl = null;
let selectedFile = null;

function normalizeHttpUrl(raw) {
  try {
    const u = new URL(String(raw || "").trim());
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    return u.origin;
  } catch {
    return null;
  }
}

function isYoutubeWatchUrl(raw) {
  try {
    const u = new URL(raw);
    const host = u.hostname.toLowerCase();
    if (host === "youtu.be" && u.pathname.length > 1) return true;
    if (
      ["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com"].includes(host)
    ) {
      return Boolean(u.searchParams.get("v")) || u.pathname.startsWith("/shorts/");
    }
    return false;
  } catch {
    return false;
  }
}

async function loadSettings() {
  return new Promise((resolve) => {
    chrome.storage.sync.get(["socialClipperAppUrl"], (data) => {
      const saved = normalizeHttpUrl(data.socialClipperAppUrl);
      currentAppUrl = saved || DEFAULT_APP_URL;
      appUrlInput.value = currentAppUrl;
      resolve(currentAppUrl);
    });
  });
}

async function inspectCurrentTab() {
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  const tab = tabs[0];
  if (tab?.url && isYoutubeWatchUrl(tab.url)) {
    activeYoutubeUrl = tab.url;
    tabStatus.textContent = tab.title
      ? tab.title.replace(/ - YouTube$/i, "")
      : tab.url;
    openStudioBtn.disabled = false;
  } else {
    activeYoutubeUrl = null;
    tabStatus.textContent = "Open any YouTube video tab to send its link directly, or pick a local file below.";
    openStudioBtn.disabled = true;
  }
}

openStudioBtn.addEventListener("click", () => {
  if (!activeYoutubeUrl) return;
  const target = `${currentAppUrl}/?view=studio&youtube=${encodeURIComponent(activeYoutubeUrl)}`;
  chrome.tabs.create({ url: target });
  window.close();
});

videoFileInput.addEventListener("change", () => {
  const file = videoFileInput.files && videoFileInput.files[0];
  selectedFile = file || null;
  if (selectedFile) {
    const mb = (selectedFile.size / (1024 * 1024)).toFixed(1);
    fileLabel.textContent = `${selectedFile.name} (${mb} MB)`;
    uploadBtn.disabled = false;
    uploadMsg.textContent = "";
    uploadMsg.className = "hint";
  } else {
    fileLabel.textContent = "Choose MP4, MOV, or WebM";
    uploadBtn.disabled = true;
  }
});

uploadBtn.addEventListener("click", async () => {
  if (!selectedFile) return;
  uploadBtn.disabled = true;
  uploadMsg.className = "hint";
  uploadMsg.textContent = "Uploading to SocialClipper...";

  const videoId = `ext_${Date.now()}`;
  const cleanTitle = selectedFile.name.replace(/\.[^/.]+$/, "");
  try {
    const resp = await fetch(
      `${currentAppUrl}/api/upload-video?videoId=${encodeURIComponent(videoId)}`,
      {
        method: "POST",
        headers: { "Content-Type": selectedFile.type || "video/mp4" },
        body: selectedFile
      }
    );
    const data = await resp.json();
    if (!resp.ok || !data.success) {
      throw new Error(data.error || `HTTP ${resp.status}`);
    }
    const target = `${currentAppUrl}/?view=studio&uploadedVideoId=${encodeURIComponent(
      data.videoId
    )}&title=${encodeURIComponent(cleanTitle)}`;
    chrome.tabs.create({ url: target });
    window.close();
  } catch (err) {
    uploadMsg.className = "hint error";
    uploadMsg.textContent = `Upload failed: ${err.message || "Check App URL in settings."}`;
    uploadBtn.disabled = false;
  }
});

saveSettingsBtn.addEventListener("click", () => {
  const normalized = normalizeHttpUrl(appUrlInput.value);
  if (!normalized) {
    settingsMsg.className = "hint error";
    settingsMsg.textContent = "Enter a valid http:// or https:// URL.";
    return;
  }
  chrome.storage.sync.set({ socialClipperAppUrl: normalized }, () => {
    currentAppUrl = normalized;
    appUrlInput.value = normalized;
    settingsMsg.className = "hint ok";
    settingsMsg.textContent = "Saved!";
  });
});

(async () => {
  await loadSettings();
  await inspectCurrentTab();
})();
