(() => {
  const $ = (s) => document.querySelector(s);
  const PASS_HASH = "5d05de7ba54bc032b06a0152742d22e2c42a80c287dabc45e301d688418cbef8";
  const SESSION_KEY = "suzuki-r18-unlocked-v1";
  let items = [];
  let visibleItems = [];
  let selectedTag = "";
  let current = 0;

  const el = (tag, props = {}, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k === "class") n.className = v;
      else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v);
    }
    for (const k of kids.flat()) if (k != null) n.append(k.nodeType ? k : document.createTextNode(k));
    return n;
  };

  async function sha256(text) {
    const bytes = new TextEncoder().encode(text);
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
  }

  function showPassGate() {
    $("#age-gate").hidden = true;
    $("#pass-gate").hidden = false;
    $("#r18-gallery").hidden = true;
    setTimeout(() => $("#passphrase").focus(), 50);
  }

  function itemTags(item) {
    const raw = Array.isArray(item?.tags) ? item.tags : String(item?.tags || "").split(/[,、\s]+/);
    return [...new Set(raw.map((tag) => String(tag).trim().replace(/^#/, "")).filter(Boolean))];
  }

  function renderTagFilter() {
    const counts = new Map();
    items.forEach((item) => itemTags(item).forEach((tag) => counts.set(tag, (counts.get(tag) || 0) + 1)));
    if (selectedTag && !counts.has(selectedTag)) selectedTag = "";
    const box = $("#r18-tag-filter");
    const buttons = [el("button", {
      class: "r18-tag-btn", type: "button", "aria-pressed": String(!selectedTag),
      onclick: () => { selectedTag = ""; renderGallery(); },
    }, "すべて " + items.length)];
    [...counts.entries()].sort((a, b) => a[0].localeCompare(b[0], "ja")).forEach(([tag, count]) => {
      buttons.push(el("button", {
        class: "r18-tag-btn", type: "button", "aria-pressed": String(selectedTag === tag),
        onclick: () => { selectedTag = selectedTag === tag ? "" : tag; renderGallery(); },
      }, "#" + tag + " " + count));
    });
    box.replaceChildren(...buttons);
    box.hidden = counts.size === 0;
  }

  async function loadGallery() {
    $("#age-gate").hidden = true;
    $("#pass-gate").hidden = true;
    $("#r18-gallery").hidden = false;
    $("#r18-count").textContent = "読み込み中…";
    try {
      const res = await fetch("data/characters.json?t=" + Date.now(), { cache: "no-store" });
      if (!res.ok) throw new Error("load failed");
      const data = await res.json();
      items = Array.isArray(data.r18Gallery) ? data.r18Gallery.filter((x) => x && x.image) : [];
      renderGallery();
    } catch {
      items = [];
      visibleItems = [];
      $("#r18-tag-filter").replaceChildren();
      $("#r18-grid").replaceChildren();
      $("#r18-empty").hidden = false;
      $("#r18-empty").textContent = "ギャラリーを読み込めませんでした。少し待って再読み込みしてください。";
      $("#r18-count").textContent = "";
    }
  }

  function renderGallery() {
    renderTagFilter();
    visibleItems = selectedTag ? items.filter((item) => itemTags(item).includes(selectedTag)) : items;
    const grid = $("#r18-grid");
    $("#r18-count").textContent = visibleItems.length
      ? (selectedTag ? "#" + selectedTag + "：" : "") + visibleItems.length + "枚"
      : "";
    $("#r18-empty").hidden = visibleItems.length > 0;
    $("#r18-empty").textContent = items.length ? "このタグの画像はありません。" : "まだ画像が登録されていません。";
    grid.replaceChildren(...visibleItems.map((item, index) => {
      const title = item.title || "無題";
      const tags = itemTags(item);
      return el("button", { class: "r18-card", type: "button", onclick: () => openViewer(index) },
        el("span", { class: "r18-card-img" }, el("img", { src: item.image, alt: title, loading: "lazy" })),
        el("span", { class: "r18-card-title" }, title),
        item.caption ? el("span", { class: "r18-card-caption" }, item.caption) : null,
        tags.length ? el("span", { class: "r18-card-tags" }, tags.map((tag) => "#" + tag).join(" ")) : null
      );
    }));
  }

  function updateViewer() {
    const item = visibleItems[current];
    if (!item) return;
    $("#r18-viewer-img").src = item.image;
    $("#r18-viewer-img").alt = item.title || "R18ギャラリー画像";
    $("#r18-viewer-title").textContent = item.title || "無題";
    $("#r18-viewer-caption").textContent = item.caption || "";
    $("#r18-viewer-tags").replaceChildren(...itemTags(item).map((tag) => el("button", {
      class: "r18-tag-btn", type: "button",
      onclick: () => { selectedTag = tag; renderGallery(); $("#r18-dialog").close(); scrollTo({ top: 0, behavior: "smooth" }); },
    }, "#" + tag)));
    $("#r18-viewer-count").textContent = (current + 1) + " / " + visibleItems.length;
    $("#r18-prev").disabled = visibleItems.length < 2;
    $("#r18-next").disabled = visibleItems.length < 2;
  }

  function openViewer(index) {
    current = index;
    updateViewer();
    const dialog = $("#r18-dialog");
    if (!dialog.open) dialog.showModal();
  }

  function move(dir) {
    if (!visibleItems.length) return;
    current = (current + dir + visibleItems.length) % visibleItems.length;
    updateViewer();
  }

  $("#age-yes").addEventListener("click", showPassGate);
  $("#pass-form").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const input = $("#passphrase");
    const status = $("#pass-status");
    status.textContent = "確認中…";
    status.className = "status";
    try {
      const hash = await sha256(input.value.trim());
      if (hash !== PASS_HASH) {
        status.textContent = "合言葉が違うみたい。もう一度入れてね。";
        status.className = "status err";
        input.select();
        return;
      }
      sessionStorage.setItem(SESSION_KEY, "1");
      input.value = "";
      status.textContent = "";
      loadGallery();
    } catch {
      status.textContent = "確認できませんでした。ブラウザを再読み込みしてね。";
      status.className = "status err";
    }
  });

  $("#r18-lock").addEventListener("click", () => {
    sessionStorage.removeItem(SESSION_KEY);
    items = [];
    visibleItems = [];
    selectedTag = "";
    $("#r18-tag-filter").replaceChildren();
    $("#r18-grid").replaceChildren();
    $("#r18-gallery").hidden = true;
    $("#pass-gate").hidden = true;
    $("#age-gate").hidden = false;
    scrollTo({ top: 0, behavior: "smooth" });
  });

  $("#r18-close").addEventListener("click", () => $("#r18-dialog").close());
  $("#r18-prev").addEventListener("click", () => move(-1));
  $("#r18-next").addEventListener("click", () => move(1));
  $("#r18-dialog").addEventListener("click", (ev) => {
    if (ev.target === ev.currentTarget) ev.currentTarget.close();
  });
  addEventListener("keydown", (ev) => {
    if (!$("#r18-dialog").open) return;
    if (ev.key === "ArrowLeft") move(-1);
    if (ev.key === "ArrowRight") move(1);
  });

  let touchX = null;
  $("#r18-dialog").addEventListener("touchstart", (ev) => {
    touchX = ev.touches.length === 1 ? ev.touches[0].clientX : null;
  }, { passive: true });
  $("#r18-dialog").addEventListener("touchend", (ev) => {
    if (touchX == null) return;
    const dx = ev.changedTouches[0].clientX - touchX;
    touchX = null;
    if (Math.abs(dx) > 60) move(dx < 0 ? 1 : -1);
  }, { passive: true });

  if (sessionStorage.getItem(SESSION_KEY) === "1") loadGallery();
})();
