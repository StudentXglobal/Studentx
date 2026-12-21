// api/og-card.js
// Pure element-tree builder for the OG card. Has no runtime deps, so it can be
// imported by api/og.js (Vercel) and by local test scripts alike.
//
// Exports:
//   buildCard({ data, typeMeta, isError, cover })  -> content card (video, post, …)
//   buildLogoCard()                                -> big branded share card

import { BRAND } from "./og-config.js";

const REACT_ELEMENT = (typeof Symbol !== "undefined" && Symbol.for)
  ? Symbol.for("react.element")
  : 0xeac7;

function h(type, props, ...children) {
  const flat = [];
  for (const c of children) {
    if (c == null || c === false || c === true) continue;
    if (Array.isArray(c)) c.forEach((x) => { if (x != null && x !== false && x !== true) flat.push(x); });
    else flat.push(c);
  }
  const p = { ...(props || {}) };
  // Satori requires every <div> to declare display:flex/contents/none, even
  // empty container divs used purely for decoration (overlays, blobs). Default
  // any div with a style but no display to flex.
  if (type === "div" && p.style && !p.style.display) {
    p.style.display = "flex";
  }
  if (flat.length === 1) {
    p.children = flat[0];
  } else {
    p.children = flat;
  }
  // Satori's reconciler requires the React element $$typeof marker.
  return { $$typeof: REACT_ELEMENT, type, props: p };
}

function buildCard({ data, typeMeta, isError, cover }) {
  const accent1 = typeMeta.accent[0];
  const accent2 = typeMeta.accent[1];

  const authorAvatarEl = (data && data.authorAvatar)
    ? h("img", { src: data.authorAvatar, width: 40, height: 40, style: { borderRadius: "50%", objectFit: "cover" } })
    : h("div", {
        style: {
          width: "40px", height: "40px", borderRadius: "50%",
          background: `linear-gradient(135deg, ${accent1}, ${accent2})`,
          display: "flex", alignItems: "center", justifyContent: "center",
          fontSize: "16px", fontWeight: 800, color: "#fff",
        },
      }, (data && data.author ? data.author : "S").charAt(0).toUpperCase());

  const authorName = (data && data.author) || "StudentX";
  const extraEl = data && data.extra
    ? h("div", { style: { fontSize: "13px", color: BRAND.textMuted } }, data.extra)
    : null;

  const left = h("div", {
    style: {
      width: "660px", height: "100%",
      display: "flex", flexDirection: "column", justifyContent: "space-between",
      padding: "56px 48px", position: "relative",
    },
  },
    h("div", { style: { display: "flex", alignItems: "center", gap: "16px" } },
      h("div", {
        style: {
          width: "48px", height: "48px", borderRadius: "12px",
          display: "flex", alignItems: "center", justifyContent: "center",
          background: `linear-gradient(135deg, ${BRAND.gradA}, ${BRAND.gradB})`,
          fontSize: "24px", fontWeight: 800, color: "#fff",
        },
      }, "X"),
      h("div", { style: { display: "flex", flexDirection: "column" } },
        h("div", { style: { fontSize: "22px", fontWeight: 800, letterSpacing: "-0.5px" } }, "StudentX"),
        h("div", { style: { fontSize: "14px", color: BRAND.textMuted, marginTop: "2px" } }, BRAND.tagline)
      )
    ),
    h("div", {
      style: {
        display: "flex", alignItems: "center", gap: "8px", alignSelf: "flex-start",
        padding: "8px 16px", borderRadius: "999px",
        background: `linear-gradient(135deg, ${hexA(accent1, 0.9)}, ${hexA(accent2, 0.9)})`,
        fontSize: "14px", fontWeight: 700, color: "#fff", marginTop: "8px",
      },
    },
      h("span", { style: { fontSize: "14px" } }, typeMeta.icon),
      h("span", null, typeMeta.label)
    ),
    h("div", { style: { display: "flex", flexDirection: "column", gap: "14px" } },
      h("div", {
        style: {
          fontSize: isError ? "44px" : "38px", fontWeight: 800, lineHeight: 1.1,
          letterSpacing: "-1px",
        },
      }, isError ? "Content no longer available" : (data && data.title) || "StudentX"),
      (data && data.description)
        ? h("div", { style: { fontSize: "20px", color: BRAND.textMuted, lineHeight: 1.35 } }, data.description)
        : null
    ),
    h("div", {
      style: {
        display: "flex", alignItems: "center", justifyContent: "space-between",
        paddingTop: "20px", borderTop: `1px solid ${hexA("#ffffff", 0.08)}`,
      },
    },
      h("div", { style: { display: "flex", alignItems: "center", gap: "12px" } },
        authorAvatarEl,
        h("div", { style: { display: "flex", flexDirection: "column" } },
          h("div", { style: { fontSize: "16px", fontWeight: 700 } }, authorName),
          extraEl
        )
      ),
      h("div", { style: { fontSize: "15px", color: BRAND.textMuted, fontWeight: 600 } }, BRAND.domain)
    )
  );

  const right = h("div", { style: { width: "540px", height: "100%", position: "relative", display: "flex" } },
    h("img", { src: cover, width: 540, height: 630, style: { width: "100%", height: "100%", objectFit: "cover" } }),
    h("div", {
      style: {
        position: "absolute", inset: 0,
        background: `linear-gradient(90deg, ${BRAND.bg} 0%, ${hexA(BRAND.bg, 0.55)} 18%, transparent 45%)`,
      },
    }),
    h("div", {
      style: {
        position: "absolute", inset: 0,
        background: "linear-gradient(0deg, rgba(2,5,26,0.7) 0%, transparent 35%)",
      },
    })
  );

  return h("div", {
    style: {
      width: "100%", height: "100%",
      display: "flex", flexDirection: "row",
      background: BRAND.bg, fontFamily: "sans-serif", color: BRAND.text,
      position: "relative", overflow: "hidden",
    },
  },
    h("div", {
      style: {
        position: "absolute", top: "-180px", left: "-160px",
        width: "520px", height: "520px", borderRadius: "50%",
        background: `radial-gradient(circle, ${hexA(accent1, 0.55)}, transparent 70%)`,
        filter: "blur(10px)",
      },
    }),
    h("div", {
      style: {
        position: "absolute", bottom: "-220px", right: "-120px",
        width: "560px", height: "560px", borderRadius: "50%",
        background: `radial-gradient(circle, ${hexA(accent2, 0.45)}, transparent 70%)`,
        filter: "blur(10px)",
      },
    }),
    left,
    right
  );
}

function hexA(hex, a) {
  let h = hex.replace("#", "");
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

/* ------------------------------------------------------------------
   buildLogoCard() — the big branded "share card" shown when a plain
   StudentX link (no ?type/&id) is unfurled on WhatsApp / X / Facebook.

   Design: dark navy canvas, soft radial glows, a large rounded tile
   with the gradient StudentX "X" mark in the centre, wordmark and
   tagline underneath, and the domain at the bottom. Mirrors the style
   of premium link previews (big gradient mark on deep navy).
------------------------------------------------------------------- */
function buildLogoCard() {
  const grad = "linear-gradient(135deg, #ff2d78 0%, #8b3ff0 45%, #2f7bff 78%, #00c8ff 100%)";

  const tile = h("div", {
    style: {
      width: "300px", height: "300px", borderRadius: "72px",
      display: "flex", alignItems: "center", justifyContent: "center",
      backgroundImage: grad,
      boxShadow: `0 40px 90px ${hexA("#8b3ff0", 0.45)}`,
    },
  },
    h("div", {
      style: {
        display: "flex", fontSize: "170px", fontWeight: 800,
        color: "#FFFFFF", lineHeight: 1,
        textShadow: "0 18px 50px rgba(2,5,26,0.45)",
      },
    }, "X")
  );

  return h("div", {
    style: {
      width: "100%", height: "100%",
      display: "flex", flexDirection: "column",
      alignItems: "center", justifyContent: "center",
      background: `linear-gradient(160deg, #0A1230 0%, ${BRAND.bg} 55%, #04122E 100%)`,
      fontFamily: "sans-serif", color: BRAND.text,
      position: "relative", overflow: "hidden",
    },
  },
    /* soft glows — pink top-left, blue bottom-right */
    h("div", {
      style: {
        position: "absolute", top: "-260px", left: "-220px",
        width: "620px", height: "620px", borderRadius: "50%",
        background: `radial-gradient(circle, ${hexA("#ff2d78", 0.5)}, transparent 68%)`,
        filter: "blur(6px)", display: "flex",
      },
    }),
    h("div", {
      style: {
        position: "absolute", bottom: "-280px", right: "-200px",
        width: "660px", height: "660px", borderRadius: "50%",
        background: `radial-gradient(circle, ${hexA("#00c8ff", 0.45)}, transparent 68%)`,
        filter: "blur(6px)", display: "flex",
      },
    }),
    h("div", {
      style: {
        position: "absolute", top: "-160px", right: "120px",
        width: "420px", height: "420px", borderRadius: "50%",
        background: `radial-gradient(circle, ${hexA("#8b3ff0", 0.4)}, transparent 70%)`,
        filter: "blur(8px)", display: "flex",
      },
    }),

    tile,

    h("div", {
      style: {
        display: "flex", flexDirection: "column", alignItems: "center",
        marginTop: "44px",
      },
    },
      h("div", {
        style: {
          display: "flex", fontSize: "64px", fontWeight: 800,
          letterSpacing: "-2px", color: "#FFFFFF",
        },
      }, "StudentX"),
      h("div", {
        style: {
          display: "flex", fontSize: "26px", fontWeight: 600,
          color: BRAND.textMuted, marginTop: "12px", letterSpacing: "0.5px",
        },
      }, BRAND.tagline)
    ),

    h("div", {
      style: {
        position: "absolute", bottom: "44px", left: "0", right: "0",
        display: "flex", justifyContent: "center",
      },
    },
      h("div", {
        style: {
          display: "flex", alignItems: "center", gap: "14px",
          padding: "14px 34px", borderRadius: "999px",
          background: hexA("#FFFFFF", 0.06),
          border: `1px solid ${hexA("#FFFFFF", 0.12)}`,
        },
      },
        h("div", { style: { display: "flex", fontSize: "24px", fontWeight: 700, color: "#FFFFFF" } }, BRAND.domain)
      )
    )
  );
}

export { buildCard, buildLogoCard, h, hexA };
