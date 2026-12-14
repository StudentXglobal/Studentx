/* studentx-share.js
 * Client helper for dynamic Open Graph sharing.
 *
 * Drop this <script src="share.js"></script> on any page after supabaseClient
 * is defined. It exposes window.StudentXShare with three helpers:
 *
 *   StudentXShare.url(type, id)
 *     -> "https://<host>/api/share?type=<type>&id=<id>"
 *        Use this as the link people paste into WhatsApp / X / Facebook.
 *        The server returns meta tags for the crawler and redirects humans.
 *
 *   StudentXShare.open(type, id, platform?)
 *     -> Builds the URL and either opens the native share sheet (mobile) or
 *        launches the chosen platform's share dialog.
 *        platform: 'whatsapp' | 'facebook' | 'twitter' | 'telegram' | 'copy' | null
 *
 *   StudentXShare.ogImage(type, id)
 *     -> "https://<host>/api/og?type=<type>&id=<id>"
 *        Use as the src of an <img> if you want to preview the OG card in-app.
 *
 * Supported types: 'video' | 'profile' | 'studyhub' | 'course' | 'post' | 'event'
 * These match the keys in api/og-config.js on the server.
 */
(function () {
  "use strict";

  var ORIGIN = window.location.origin;
  var TYPES = ["video", "profile", "studyhub", "course", "post", "event"];

  function url(type, id) {
    if (!type || TYPES.indexOf(type) < 0) {
      console.warn("[StudentXShare] unknown type:", type);
      return ORIGIN;
    }
    if (!id) return ORIGIN;
    return ORIGIN + "/api/share?type=" + encodeURIComponent(type) + "&id=" + encodeURIComponent(id);
  }

  function ogImage(type, id) {
    if (!type || TYPES.indexOf(type) < 0 || !id) return ORIGIN + "/og-default.png";
    return ORIGIN + "/api/og?type=" + encodeURIComponent(type) + "&id=" + encodeURIComponent(id);
  }

  function platformUrl(shareUrl, platform) {
    var u = encodeURIComponent(shareUrl);
    switch (platform) {
      case "whatsapp": return "https://api.whatsapp.com/send?text=" + u;
      case "facebook": return "https://www.facebook.com/sharer/sharer.php?u=" + u;
      case "twitter":  return "https://twitter.com/intent/tweet?url=" + u;
      case "telegram": return "https://t.me/share/url?url=" + u;
      default: return null;
    }
  }

  function open(type, id, platform) {
    var shareUrl = url(type, id);

    // No platform + native share available -> use it (mobile best path).
    if (!platform && navigator.share) {
      navigator.share({
        title: "StudentX",
        text: "Check this out on StudentX",
        url: shareUrl,
      }).catch(function () { /* user cancelled — silent */ });
      return;
    }

    if (platform === "copy") {
      copyToClipboard(shareUrl);
      toast("Link copied to clipboard");
      return;
    }

    var pUrl = platformUrl(shareUrl, platform);
    if (pUrl) {
      window.open(pUrl, "_blank", "noopener,noreferrer");
      return;
    }

    // Fallback: just navigate to the share route (crawlers read meta, humans redirect).
    window.location.href = shareUrl;
  }

  function copyToClipboard(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).catch(function () { legacyCopy(text); });
    } else {
      legacyCopy(text);
    }
  }
  function legacyCopy(text) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); } catch (e) {}
    document.body.removeChild(ta);
  }

  function toast(msg) {
    var t = document.createElement("div");
    t.textContent = msg;
    t.style.cssText = [
      "position:fixed","bottom:90px","left:50%","transform:translateX(-50%)",
      "background:#16205A","color:#fff","padding:11px 18px","border-radius:12px",
      "font-size:13px","font-weight:600","z-index:9999","box-shadow:0 8px 24px rgba(0,0,0,.4)",
      "border:1px solid rgba(120,135,220,.16)","font-family:Inter,sans-serif"
    ].join(";");
    document.body.appendChild(t);
    setTimeout(function () { t.style.transition = "opacity .3s"; t.style.opacity = "0"; }, 1800);
    setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 2200);
  }

  window.StudentXShare = { url: url, open: open, ogImage: ogImage, TYPES: TYPES };
})();
