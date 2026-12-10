const crypto = require("crypto");

// 1x1 transparent GIF (43 bytes)
const TRANSPARENT_PIXEL_BUFFER = Buffer.from(
  "R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7",
  "base64"
);

const UNSAFE_PROTOCOLS = new Set(["javascript:", "data:", "vbscript:", "mailto:", "tel:", "file:"]);

function generateTrackingToken(byteLength = 24) {
  return crypto.randomBytes(byteLength).toString("base64url");
}

function isValidTrackingToken(token) {
  return typeof token === "string" && /^[A-Za-z0-9_-]{16,128}$/.test(token);
}

function getBackendBaseUrl(req = null) {
  const configured =
    process.env.EMAIL_TRACKING_BASE_URL ||
    process.env.BACKEND_PUBLIC_URL ||
    process.env.RENDER_EXTERNAL_URL ||
    "";

  if (configured.trim()) {
    return configured.trim().replace(/\/+$/, "");
  }

  if (req) {
    const proto = (req.headers["x-forwarded-proto"] || req.protocol || "http").split(",")[0].trim();
    const host = (req.headers["x-forwarded-host"] || req.get("host") || "localhost:5000").split(",")[0].trim();
    return `${proto}://${host}`.replace(/\/+$/, "");
  }

  const port = process.env.PORT || 5000;
  return `http://localhost:${port}`;
}

function decodeBasicHtmlEntities(str) {
  return String(str || "")
    .replace(/&amp;/gi, "&")
    .replace(/&#38;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">");
}

function stripHtmlTags(str) {
  return decodeBasicHtmlEntities(String(str || "").replace(/<[^>]*>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

function escapeHtmlAttr(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function isSafeHttpUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") return false;
  const trimmed = decodeBasicHtmlEntities(rawUrl).trim();
  if (!trimmed || trimmed.startsWith("#") || trimmed.startsWith("//") || trimmed.startsWith("/")) {
    return false;
  }

  const lower = trimmed.toLowerCase();
  for (const unsafe of UNSAFE_PROTOCOLS) {
    if (lower.startsWith(unsafe)) return false;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return false;
    }
    if (!parsed.hostname) return false;
    return true;
  } catch {
    return false;
  }
}

function isAlreadyTrackedUrl(rawUrl, trackingBaseUrl = "") {
  const lower = String(rawUrl || "").toLowerCase();
  if (lower.includes("/api/email/track/") || lower.includes("/api/email/click/")) {
    return true;
  }
  if (trackingBaseUrl) {
    const base = trackingBaseUrl.toLowerCase().replace(/\/+$/, "");
    if (lower.startsWith(`${base}/api/email/track/`) || lower.startsWith(`${base}/api/email/click/`)) {
      return true;
    }
  }
  return false;
}

/**
 * Converts plain text emails into clean HTML while preserving existing HTML emails.
 * Bare http/https URLs in plain text are wrapped in <a> tags so they can be tracked.
 */
function ensureHtmlBody(rawBody) {
  const text = String(rawBody || "");
  const looksLikeHtml = /<(p|div|br|table|a|html|body|span|ul|ol|li|h[1-6])\b[^>]*>/i.test(text);

  if (looksLikeHtml) {
    return text;
  }

  const urlRegex = /(https?:\/\/[^\s<>"')]+)/gi;
  return text
    .split(/\n{2,}/)
    .map((paragraph) => {
      const escaped = paragraph
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(urlRegex, (url) => {
          const cleanUrl = decodeBasicHtmlEntities(url);
          if (!isSafeHttpUrl(cleanUrl)) return url;
          return `<a href="${escapeHtmlAttr(cleanUrl)}">${escapeHtmlAttr(cleanUrl)}</a>`;
        })
        .replace(/\n/g, "<br>");
      return `<p>${escaped}</p>`;
    })
    .join("");
}

/**
 * Extracts and rewrites safe HTTP/HTTPS <a href="..."> links in HTML.
 * Preserves styling, attributes, inner markup, and skips unsafe or already-tracked links.
 */
function rewriteLinksInHtml(html, baseUrl, createLinkTokenFn) {
  const trackedLinks = [];
  const anchorRegex = /<a\b([^>]*?)href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))([^>]*)>([\s\S]*?)<\/a>/gi;

  const rewrittenHtml = String(html || "").replace(
    anchorRegex,
    (fullMatch, beforeHref, dblQuoted, sglQuoted, unquoted, afterHref, innerHtml) => {
      const rawHref = dblQuoted ?? sglQuoted ?? unquoted ?? "";
      const decodedHref = decodeBasicHtmlEntities(rawHref).trim();

      if (!isSafeHttpUrl(decodedHref) || isAlreadyTrackedUrl(decodedHref, baseUrl)) {
        return fullMatch;
      }

      const cleanText = stripHtmlTags(innerHtml) || decodedHref;
      const linkToken = createLinkTokenFn();
      const trackingUrl = `${baseUrl}/api/email/click/${linkToken}`;

      trackedLinks.push({
        linkToken,
        originalUrl: decodedHref,
        linkText: cleanText.slice(0, 500),
      });

      return `<a${beforeHref}href="${escapeHtmlAttr(trackingUrl)}"${afterHref}>${innerHtml}</a>`;
    }
  );

  return { rewrittenHtml, trackedLinks };
}

function appendTrackingPixel(html, trackingPixelUrl) {
  if (!html || isAlreadyTrackedUrl(html) && html.includes(trackingPixelUrl)) {
    return html;
  }

  const pixelTag = `<img src="${escapeHtmlAttr(
    trackingPixelUrl
  )}" alt="" width="1" height="1" style="display:block;width:1px;height:1px;border:0;margin:0;padding:0;opacity:0;" />`;

  if (/<\/body>/i.test(html)) {
    return html.replace(/<\/body>/i, `${pixelTag}</body>`);
  }

  return `${html}${pixelTag}`;
}

function hashClientIp(req) {
  const forwarded = req.headers["x-forwarded-for"];
  const rawIp =
    (typeof forwarded === "string" ? forwarded.split(",")[0].trim() : null) ||
    req.ip ||
    req.socket?.remoteAddress ||
    "";

  if (!rawIp) return null;
  const salt = process.env.TRACKING_IP_SALT || process.env.JWT_SECRET || "crm360-tracking-salt";
  return crypto.createHmac("sha256", salt).update(rawIp).digest("hex").slice(0, 32);
}

function detectOpenProxy(userAgent = "") {
  const ua = String(userAgent || "").toLowerCase();
  if (!ua) return { isLikelyProxy: false, proxyProvider: null };
  if (ua.includes("googleimageproxy")) {
    return { isLikelyProxy: true, proxyProvider: "Gmail Image Proxy" };
  }
  if (ua.includes("applewebkit") && !ua.includes("chrome") && !ua.includes("firefox") && !ua.includes("safari")) {
    return { isLikelyProxy: true, proxyProvider: "Apple Mail Privacy Protection" };
  }
  if (ua.includes("outlook") || ua.includes("microsoft office") || ua.includes("ms-office")) {
    return { isLikelyProxy: true, proxyProvider: "Microsoft Outlook Proxy" };
  }
  if (ua.includes("yahoomailproxy")) {
    return { isLikelyProxy: true, proxyProvider: "Yahoo Mail Proxy" };
  }
  return { isLikelyProxy: false, proxyProvider: null };
}

function detectClickScanner(userAgent = "") {
  const ua = String(userAgent || "").toLowerCase();
  if (!ua) return false;
  const scannerPatterns = [
    "safelinks",
    "proofpoint",
    "mimecast",
    "barracuda",
    "urlscan",
    "virustotal",
    "headless",
    "python-requests",
    "curl/",
    "wget/",
    "bot",
    "crawler",
    "spider",
    "facebookexternalhit",
    "slackbot",
    "whatsapp",
  ];
  return scannerPatterns.some((pattern) => ua.includes(pattern));
}

function parseRecipientList(input) {
  if (!input) return [];
  if (Array.isArray(input)) {
    return input.map((v) => String(v || "").trim()).filter(Boolean);
  }
  return String(input)
    .split(/[,;]+/)
    .map((v) => v.trim())
    .filter(Boolean);
}

module.exports = {
  TRANSPARENT_PIXEL_BUFFER,
  generateTrackingToken,
  isValidTrackingToken,
  getBackendBaseUrl,
  isSafeHttpUrl,
  isAlreadyTrackedUrl,
  ensureHtmlBody,
  rewriteLinksInHtml,
  appendTrackingPixel,
  hashClientIp,
  detectOpenProxy,
  detectClickScanner,
  parseRecipientList,
};