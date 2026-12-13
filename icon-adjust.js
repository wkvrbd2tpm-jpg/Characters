(() => {
  const BASE = { x: 0, y: -6, zoom: 92, brightness: 102, saturation: 88, warmth: 18, hue: 0 };

  // 2026-12-13に図鑑カードを目視確認して決めた初期値。
  // x/yは枠に対する％、zoom/brightness/saturationは％、warmthはセピア量％。
  const DEFAULTS = {
    char8:      { x: 0, y: -1,  zoom: 110, brightness: 98,  saturation: 105, warmth: 28, hue: 0 },
    char7:      { x: 0, y: 0,   zoom: 100, brightness: 100, saturation: 92,  warmth: 12, hue: 0 },
    char4:      { x: 0, y: -9,  zoom: 120, brightness: 98,  saturation: 105, warmth: 28, hue: 0 },
    char5:      { x: 0, y: -2,  zoom: 108, brightness: 100, saturation: 78,  warmth: 32, hue: -4 },
    cmwch2vvj:  { x: 0, y: 0,   zoom: 96,  brightness: 100, saturation: 100, warmth: 10, hue: 0 },
    cmwch4b6s:  { x: 0, y: 0,   zoom: 96,  brightness: 98,  saturation: 105, warmth: 28, hue: 0 },
    cmwcnclq2:  { x: 0, y: 0,   zoom: 82,  brightness: 98,  saturation: 105, warmth: 28, hue: 0 },
    cmwcke9yt:  { x: 0, y: 0,   zoom: 98,  brightness: 104, saturation: 92,  warmth: 30, hue: 0 },
    cmwcib08a:  { x: 0, y: -12, zoom: 88,  brightness: 110, saturation: 55,  warmth: 8,  hue: 0 },
    cmwcits3x:  { x: 0, y: -6,  zoom: 80,  brightness: 110, saturation: 55,  warmth: 8,  hue: 0 },
    cmwco8zrv:  { x: 0, y: -11, zoom: 90,  brightness: 98,  saturation: 105, warmth: 28, hue: 0 },
    cmwcnjsfp:  { x: 0, y: -13, zoom: 90,  brightness: 110, saturation: 50,  warmth: 4,  hue: -4 },
    cmwcnkol4:  { x: 0, y: -13, zoom: 88,  brightness: 110, saturation: 55,  warmth: 8,  hue: 0 },
    cmwco43vi:  { x: 0, y: -18, zoom: 104, brightness: 110, saturation: 50,  warmth: 4,  hue: -4 },
    cmwcpg2cq:  { x: 0, y: -13, zoom: 88,  brightness: 100, saturation: 92,  warmth: 10, hue: 0 },
    cmwcpiegc:  { x: 0, y: -14, zoom: 85,  brightness: 104, saturation: 72,  warmth: 30, hue: -10 },
    cmwcplaw1:  { x: 0, y: -13, zoom: 92,  brightness: 110, saturation: 50,  warmth: 38, hue: -16 },
    cmwcpr45q:  { x: 0, y: -15, zoom: 88,  brightness: 100, saturation: 92,  warmth: 4,  hue: 0 },
    cmwnhry0v:  { x: 0, y: -10, zoom: 85,  brightness: 110, saturation: 50,  warmth: 4,  hue: -4 },
  };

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
