(() => {
  const BASE = { x: 0, y: 0, zoom: 100, brightness: 100, saturation: 100, warmth: 0, hue: 0 };

  // 画像そのものを揃えたため、表示側の初期調整は標準値にする。
  // x/yは枠に対する％、zoom/brightness/saturationは％、warmthはセピア量％。
  const DEFAULTS = {};

  const clamp = (v, min, max, fallback) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
  };

  function normalize(characterOrAdjust, id) {
    const saved = characterOrAdjust && characterOrAdjust.iconAdjust ? characterOrAdjust.iconAdjust : characterOrAdjust;
    const base = { ...BASE, ...(DEFAULTS[id || characterOrAdjust?.id] || {}) };
    const src = saved && typeof saved === "object" ? saved : {};
    return {
      x: clamp(src.x, -35, 35, base.x),
      y: clamp(src.y, -60, 25, base.y),
      zoom: clamp(src.zoom, 65, 150, base.zoom),
      brightness: clamp(src.brightness, 75, 125, base.brightness),
      saturation: clamp(src.saturation, 35, 140, base.saturation),
      warmth: clamp(src.warmth, 0, 65, base.warmth),
      hue: clamp(src.hue, -30, 30, base.hue),
    };
  }

  function apply(img, characterOrAdjust, id) {
    if (!img) return null;
    const a = normalize(characterOrAdjust, id);
    img.classList.add("icon-img");
    img.style.setProperty("--icon-x", a.x + "%");
    img.style.setProperty("--icon-y", a.y + "%");
    img.style.setProperty("--icon-zoom", String(a.zoom / 100));
    img.style.setProperty("--icon-brightness", String(a.brightness / 100));
    img.style.setProperty("--icon-saturation", String(a.saturation / 100));
    img.style.setProperty("--icon-warmth", String(a.warmth / 100));
    img.style.setProperty("--icon-hue", a.hue + "deg");
    const frame = img.parentElement;
    if (frame) frame.classList.add("icon-frame");
    return a;
  }

  function clear(img) {
    if (!img) return;
    img.classList.remove("icon-img");
    ["--icon-x", "--icon-y", "--icon-zoom", "--icon-brightness", "--icon-saturation", "--icon-warmth", "--icon-hue"]
      .forEach((name) => img.style.removeProperty(name));
    if (img.parentElement) img.parentElement.classList.remove("icon-frame");
  }

  window.IconAdjust = { BASE, DEFAULTS, normalize, apply, clear };
})();
