/**
 * In-page measurements for the seven-question UI polish review.
 *
 * Runs in a browser page. Playwright injects it (see polish_check.mjs) and a
 * Vite app can import it directly:  import { polishProbe } from "./polish_probe.mjs"
 *
 * polishProbe(root?, options?) -> { root, viewport, questions: [...], layout }
 * Each question has: id, title, status ("pass" | "fail" | "unverified"),
 * detail (one line) and evidence (numbers a human can check).
 * "unverified" means the thing could not be observed (for example no overlay
 * was open for the motion question). It is never counted as a pass.
 *
 * The thresholds are review heuristics taken from a design video plus our own
 * choices (marked "choice" below). They are not a standard. Eyeball the page too.
 */
export function polishProbe(root = document.body, options = {}) {
  const T = Object.assign(
    {
      grid: 4, // choice: spacing values must be multiples of this many px
      offGridShare: 0.1, // choice: fail when more than 10% of spacing values are off grid
      maxSpacingValues: 9, // choice
      maxFontSizes: 6, // choice, whole root
      maxFontSizesPerCard: 4, // video: five sizes on one card is the problem
      maxFamilies: 2, // video: one or two fonts
      maxAccentElements: 4, // choice
      maxRadii: 4, // choice
      maxBorderPx: 1, // video: one pixel borders
      maxShadowBlurPx: 40, // choice: heavy single blur
      maxShadowAlpha: 0.3, // choice
      maxMotionMs: 300, // choice: UI motion stays short
      originSlackPx: 32, // choice: open overlay origin must sit near its trigger
    },
    options,
  );
  const win = root.ownerDocument.defaultView;
  const doc = root.ownerDocument;
  const cs = (el) => win.getComputedStyle(el);

  // ---- helpers -----------------------------------------------------------
  const canvas = doc.createElement("canvas");
  canvas.width = canvas.height = 1;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const rgbaCache = new Map();
  function rgba(css) {
    if (rgbaCache.has(css)) return rgbaCache.get(css);
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = "#000";
    ctx.fillStyle = css;
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
    const out = { r, g, b, a: a / 255 };
    rgbaCache.set(css, out);
    return out;
  }
  function hsl({ r, g, b }) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    const l = (max + min) / 2;
    const d = max - min;
    if (d === 0) return { h: 0, s: 0, l };
    const s = d / (1 - Math.abs(2 * l - 1));
    let h;
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h = (h * 60 + 360) % 360;
    return { h, s, l };
  }
  // Chroma (max - min of RGB) rather than HSL saturation: very dark or very light tinted
  // neutrals have high HSL saturation but are still neutrals, and must not count as accents.
  const isSaturated = (c) => {
    const chroma = (Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b)) / 255;
    return c.a > 0.5 && chroma > 0.25;
  };
  const visible = (el) => {
    const s = cs(el);
    if (s.display === "none" || s.visibility === "hidden" || Number(s.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  const all = [root, ...root.querySelectorAll("*")].filter(
    (el) => !["SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE", "PATH", "CIRCLE", "LINE", "RECT", "POLYLINE", "POLYGON", "G"].includes(el.tagName.toUpperCase()) && visible(el),
  );
  const px = (v) => (v && v.endsWith("px") ? parseFloat(v) : NaN);
  const uniq = (arr) => [...new Set(arr)];
  const round = (n) => Math.round(n * 100) / 100;
  const label = (el) => {
    const id = el.id ? `#${el.id}` : "";
    const cls = typeof el.className === "string" && el.className ? "." + el.className.split(/\s+/).slice(0, 2).join(".") : "";
    return `${el.tagName.toLowerCase()}${id}${cls}`.slice(0, 60);
  };
  const q = (id, title, status, detail, evidence = {}) => ({ id, title, status, detail, evidence });

  // ---- 1 focal point ------------------------------------------------------
  const buttons = all.filter((el) => el.matches("button, a[role=button], [data-cta], input[type=submit], a.button"));
  const filledAccent = buttons.filter((el) => {
    const s = cs(el);
    const bg = rgba(s.backgroundColor);
    return s.backgroundImage.includes("gradient") || isSaturated(bg);
  });
  const q1 = q(
    "focal",
    "What is the one thing this screen is for, and is it the most obvious thing on it?",
    filledAccent.length <= 1 ? "pass" : "fail",
    `${filledAccent.length} filled accent button(s); a screen should have at most one.`,
    { accentButtons: filledAccent.map((el) => `${label(el)} "${(el.textContent || "").trim().slice(0, 24)}"`), buttonCount: buttons.length },
  );

  // ---- 2 spacing ----------------------------------------------------------
  const spacing = [];
  for (const el of all) {
    const s = cs(el);
    const props = ["paddingTop", "paddingRight", "paddingBottom", "paddingLeft", "rowGap", "columnGap", "marginTop", "marginBottom"];
    for (const p of props) {
      const v = px(s[p]);
      if (Number.isFinite(v) && v >= 2 && !(p.startsWith("margin") && el === root)) spacing.push(round(v));
    }
  }
  const off = spacing.filter((v) => Math.abs(v / T.grid - Math.round(v / T.grid)) > 0.01);
  const offShare = spacing.length ? off.length / spacing.length : 0;
  const distinctSpacing = uniq(spacing).sort((a, b) => a - b);
  const q2 = q(
    "spacing",
    "Is every gap on a standard scale?",
    offShare <= T.offGridShare && distinctSpacing.length <= T.maxSpacingValues ? "pass" : "fail",
    `${Math.round(offShare * 100)}% of ${spacing.length} spacing values are off the ${T.grid}px grid; ${distinctSpacing.length} distinct values.`,
    { distinctSpacing, offGrid: uniq(off).sort((a, b) => a - b) },
  );

  // ---- 3 typography -------------------------------------------------------
  const textEls = all.filter((el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()));
  const sizes = uniq(textEls.map((el) => round(parseFloat(cs(el).fontSize))));
  const families = uniq(textEls.map((el) => cs(el).fontFamily.split(",")[0].replace(/["']/g, "").trim()));
  const cards = [...root.querySelectorAll("[data-card], [data-slot=card], article")].filter(visible);
  const cardSizes = cards.map((c) => uniq([...c.querySelectorAll("*")].filter((el) => visible(el) && [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())).map((el) => round(parseFloat(cs(el).fontSize)))).length);
  const worstCard = cardSizes.length ? Math.max(...cardSizes) : 0;
  const h = root.querySelector("h1, h2");
  const body = root.querySelector("p");
  let hierarchy = "unknown";
  let hierarchyOk = true;
  if (h && body) {
    const hs = cs(h), bs = cs(body);
    const heavier = Number(hs.fontWeight) >= 600;
    // "Softer" supporting text = closer to the background than the heading is. Works in light and dark.
    let bgEl = h, bg = { r: 255, g: 255, b: 255, a: 1 };
    while (bgEl) {
      const c = rgba(cs(bgEl).backgroundColor);
      if (c.a > 0.5) { bg = c; break; }
      bgEl = bgEl.parentElement;
    }
    const lum = (c) => hsl(c).l;
    const darker = Math.abs(lum(rgba(hs.color)) - lum(bg)) > Math.abs(lum(rgba(bs.color)) - lum(bg)) + 0.05 || lum(rgba(hs.color)) === 0;
    hierarchyOk = heavier && darker;
    hierarchy = `heading weight ${hs.fontWeight}, supporting text ${darker ? "softer" : "not softer"} than heading`;
  }
  const q3 = q(
    "type",
    "Does hierarchy come from weight and color, not just size?",
    sizes.length <= T.maxFontSizes && worstCard <= T.maxFontSizesPerCard && families.length <= T.maxFamilies && hierarchyOk ? "pass" : "fail",
    `${sizes.length} font sizes, ${families.length} famil${families.length === 1 ? "y" : "ies"}, worst card uses ${worstCard} sizes; ${hierarchy}.`,
    { sizes: sizes.sort((a, b) => a - b), families, worstCard },
  );

  // ---- 4 color ------------------------------------------------------------
  const gradients = all.filter((el) => {
    const s = cs(el);
    return s.backgroundImage.includes("gradient");
  });
  const accentEls = all.filter((el) => {
    const s = cs(el);
    const ownText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    return isSaturated(rgba(s.backgroundColor)) || (ownText && isSaturated(rgba(s.color)));
  });
  const hues = uniq(accentEls.map((el) => {
    const s = cs(el);
    const c = isSaturated(rgba(s.backgroundColor)) ? rgba(s.backgroundColor) : rgba(s.color);
    return Math.round(hsl(c).h / 30) * 30 % 360;
  }));
  const q4 = q(
    "color",
    "Is the accent color used only where it matters?",
    gradients.length === 0 && accentEls.length <= T.maxAccentElements && hues.length <= 1 ? "pass" : "fail",
    `${gradients.length} gradient element(s), ${accentEls.length} saturated element(s), ${hues.length} accent hue(s).`,
    { gradients: gradients.slice(0, 6).map(label), accent: accentEls.slice(0, 8).map(label), hues },
  );

  // ---- 5 content ----------------------------------------------------------
  const placeholder = /lorem|ipsum|john doe|jane doe|your ?product|your ?company|feature \d|plan name|\$xx|\bxx\b|placeholder|sample text|consectetur/i;
  const hits = [];
  const walker = doc.createTreeWalker(root, 4);
  while (walker.nextNode()) {
    const n = walker.currentNode;
    const m = n.textContent.match(placeholder);
    if (m && n.parentElement && visible(n.parentElement)) hits.push(m[0].toLowerCase());
  }
  const emptyImages = all.filter((el) => el.tagName === "IMG" && !el.getAttribute("src"));
  const q5 = q(
    "content",
    "Is every piece of content real?",
    hits.length === 0 && emptyImages.length === 0 ? "pass" : "fail",
    `${hits.length} placeholder phrase(s), ${emptyImages.length} image(s) without a source.`,
    { phrases: uniq(hits) },
  );

  // ---- 6 details ----------------------------------------------------------
  const radii = [];
  const nestedBad = [];
  const borders = [];
  const shadows = [];
  for (const el of all) {
    const s = cs(el);
    const r = px(s.borderTopLeftRadius);
    if (r > 0 && r < 1000 && el !== root) {
      radii.push(round(r));
      const p = el.parentElement;
      if (p && p !== root) {
        const pr = px(cs(p).borderTopLeftRadius);
        const pad = px(cs(p).paddingTop);
        if (pr > 0 && r >= pr && pad > 0 && pad < 24) nestedBad.push(`${label(el)} ${r}px inside ${label(p)} ${pr}px`);
      }
    }
    for (const side of ["Top", "Right", "Bottom", "Left"]) {
      const w = px(s[`border${side}Width`]);
      if (w > 0 && s[`border${side}Style`] !== "none") borders.push(round(w));
    }
    if (s.boxShadow && s.boxShadow !== "none") {
      const layers = s.boxShadow.split(/,(?![^(]*\))/);
      for (const layer of layers) {
        const colorMatch = layer.match(/(rgba?\([^)]*\)|color\([^)]*\)|oklch\([^)]*\)|oklab\([^)]*\)|#[0-9a-f]+)/i);
        const nums = layer.replace(colorMatch ? colorMatch[0] : "", "").match(/-?\d*\.?\d+px/g) || [];
        const blur = nums[2] ? parseFloat(nums[2]) : 0;
        const alpha = colorMatch ? rgba(colorMatch[0]).a : 1;
        shadows.push({ blur, alpha, layers: layers.length, el: label(el) });
      }
    }
  }
  const heavy = shadows.filter((s) => s.blur > T.maxShadowBlurPx || s.alpha > T.maxShadowAlpha);
  const iconEls = all.filter((el) => el.tagName.toLowerCase() === "svg");
  const iconSizes = uniq(iconEls.map((el) => Math.round(el.getBoundingClientRect().width)));
  const strokeWidths = uniq(iconEls.map((el) => cs(el).strokeWidth).filter((w) => w && w !== "0px" && w !== "0"));
  const fat = borders.filter((w) => w > T.maxBorderPx);
  const radiiU = uniq(radii).sort((a, b) => a - b);
  const q6 = q(
    "details",
    "Do radius, borders and shadows match everywhere?",
    radiiU.length <= T.maxRadii && nestedBad.length === 0 && fat.length === 0 && heavy.length === 0 && iconSizes.length <= 2 ? "pass" : "fail",
    `${radiiU.length} radii, ${nestedBad.length} nested radius clash(es), ${fat.length} border(s) over ${T.maxBorderPx}px, ${heavy.length} heavy shadow layer(s), ${iconSizes.length} icon size(s).`,
    { radii: radiiU, nestedBad: nestedBad.slice(0, 4), borderWidths: uniq(borders), heavyShadows: heavy.slice(0, 3), iconSizes, strokeWidths },
  );

  // ---- 7 motion -----------------------------------------------------------
  const toMs = (v) => Math.max(...v.split(",").map((x) => (x.trim().endsWith("ms") ? parseFloat(x) : parseFloat(x) * 1000)));
  const isOverlay = (el) => el.matches("[role=menu], [role=dialog], [data-slot*=content], [data-sonner-toast], [data-vaul-drawer]") && visible(el);
  const overlays = [...doc.querySelectorAll("[role=menu], [role=dialog], [data-sonner-toast], [data-vaul-drawer]")].filter(isOverlay);
  const motionFails = [];
  // Sonner toasts animate for about 400 ms by design (stacking); the library owns that, so skip them here.
  const checked = [...all, ...overlays].filter((el) => !el.closest("[data-sonner-toast]"));
  for (const el of checked) {
    const s = cs(el);
    const dur = s.animationName !== "none" ? toMs(s.animationDuration) : 0;
    const tdur = s.transitionProperty !== "none" ? toMs(s.transitionDuration) : 0;
    const infinite = s.animationIterationCount === "infinite";
    if (infinite) continue; // ambient loops (marquee, shimmer) are not interaction motion
    const d = Math.max(dur, tdur);
    if (d > T.maxMotionMs) motionFails.push(`${label(el)} ${Math.round(d)}ms`);
    const timing = s.animationName !== "none" ? s.animationTimingFunction : s.transitionTimingFunction;
    if (d > 0 && /^(linear|ease-in)\b/.test(timing)) motionFails.push(`${label(el)} timing ${timing}`);
  }
  const originFails = [];
  let originChecked = 0;
  for (const el of overlays) {
    const id = el.getAttribute("aria-labelledby");
    const trigger = (id && doc.getElementById(id)) || doc.querySelector("[aria-expanded=true]");
    if (!trigger || el.matches("[data-sonner-toast]")) continue;
    originChecked += 1;
    const r = el.getBoundingClientRect();
    const [ox, oy] = cs(el).transformOrigin.split(" ").map(parseFloat);
    const point = { x: r.left + ox, y: r.top + oy };
    const t = trigger.getBoundingClientRect();
    const dx = Math.max(t.left - point.x, 0, point.x - t.right);
    const dy = Math.max(t.top - point.y, 0, point.y - t.bottom);
    const dist = Math.hypot(dx, dy);
    if (dist > T.originSlackPx) originFails.push(`${label(el)} origin ${Math.round(dist)}px from trigger`);
  }
  const motionStatus = motionFails.length || originFails.length ? "fail" : originChecked === 0 ? "unverified" : "pass";
  const q7 = q(
    "motion",
    "Does every animation come from where the user acted?",
    motionStatus,
    motionStatus === "unverified"
      ? `Durations are fine, but no open menu or popover was found, so origin was not checked. Open one and probe again. (${overlays.length} overlay(s) open)`
      : `${motionFails.length} slow or ease-in animation(s), ${originFails.length} overlay(s) not growing from their trigger (${originChecked} checked).`,
    { slowOrBadTiming: motionFails.slice(0, 6), originFails, overlaysChecked: originChecked },
  );

  // ---- layout (not one of the seven; covers the uncapped-width complaint) --
  const docEl = doc.documentElement;
  const rootRect = root.getBoundingClientRect();
  const layout = {
    viewportWidth: win.innerWidth,
    rootWidth: Math.round(rootRect.width),
    horizontalOverflow: docEl.scrollWidth > win.innerWidth + 1,
    overflowingElements: all.filter((el) => el.getBoundingClientRect().right > win.innerWidth + 1 && !el.closest("[data-allow-bleed]")).slice(0, 5).map(label),
  };

  return { viewport: { w: win.innerWidth, h: win.innerHeight }, root: label(root), questions: [q1, q2, q3, q4, q5, q6, q7], layout };
}
