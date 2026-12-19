(() => {
  const DEFAULT_APP_URL = "https://ais-dev-cbhnpemk4hrodkop54pjxa-23354852179.us-west2.run.app";
  const BUTTON_ID = "socialclipper-quick-open-btn";

  function normalizeOrigin(raw) {
    try {
      const u = new URL(String(raw || "").trim());
      if (u.protocol !== "https:" && u.protocol !== "http:") return null;
      return u.origin;
    } catch {
      return null;
    }
  }

  function injectButton() {
    if (document.getElementById(BUTTON_ID)) return;
    if (!location.search.includes("v=")) return;

    const btn = document.createElement("button");
    btn.id = BUTTON_ID;
    btn.type = "button";
    btn.textContent = "Clip in SocialClipper";
    Object.assign(btn.style, {
      position: "fixed",
      right: "20px",
      bottom: "20px",
      zIndex: "9999",
      padding: "10px 14px",
      borderRadius: "9999px",
      border: "1px solid rgba(255,255,255,0.22)",
      background: "linear-gradient(135deg, #0f172a 0%, #6d28d9 100%)",
      color: "#ffffff",
      fontSize: "12px",
      fontWeight: "700",
      fontFamily: "-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, sans-serif",
      cursor: "pointer",
      boxShadow: "0 8px 24px rgba(15, 23, 42, 0.28)"
    });

    btn.addEventListener("click", () => {
      chrome.storage.sync.get(["socialClipperAppUrl"], (data) => {
        const origin = normalizeOrigin(data.socialClipperAppUrl) || DEFAULT_APP_URL;
        const target = `${origin}/?view=studio&youtube=${encodeURIComponent(location.href)}`;
        window.open(target, "_blank", "noopener,noreferrer");
      });
    });

    document.body.appendChild(btn);
  }

  injectButton();
  let lastUrl = location.href;
  const observer = new MutationObserver(() => {
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      const existing = document.getElementById(BUTTON_ID);
      if (!location.search.includes("v=") && existing) existing.remove();
      else injectButton();
    }
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });
})();
