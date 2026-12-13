(() => {
  const $ = (s) => document.querySelector(s);
  const KEY = "char-site-admin";
  const DATA_PATH = "data/characters.json";
  let data = { site: {}, characters: [], plots: [], r18Gallery: [] };
  let editingId = null;
  let keepImages = [];
  let roleValue = "";
  let selectedFiles = [];
  let formBaseline = "";
  const DRAFT_KEY = "char-site-admin-edit-draft-v1";
  let draftTimer = null;
  let suppressDraftSave = false;
  let draftSaved = true;
  let lastFieldId = "";
  let lastSelection = null;
  const RECENT_KEY = "char-site-admin-recent";
  const getRecent = () => { try { const v = JSON.parse(localStorage.getItem(RECENT_KEY) || "[]"); return Array.isArray(v) ? v : []; } catch { return []; } };
  function markRecent(id) {
    if (!id) return;
    const next = [id, ...getRecent().filter((x) => x !== id)].slice(0, 12);
    try { localStorage.setItem(RECENT_KEY, JSON.stringify(next)); } catch {}
  }

  const ADMIN_PAGES = { list: "#list-panel", edit: "#form-panel", plots: "#plots-panel", r18: "#r18-panel", site: "#site-panel" };
  let adminConnected = false;
  let adminPage = "list";
  function pageFromHash() {
    const page = location.hash.replace(/^#/, "");
    return ADMIN_PAGES[page] ? page : "list";
  }
  function showAdminPage(page, push = true) {
    if (!ADMIN_PAGES[page]) page = "list";
    if (adminConnected && adminPage === "edit" && page !== "edit") saveDraftNow();
    adminPage = page;
    document.body.dataset.adminPage = page;
    Object.entries(ADMIN_PAGES).forEach(([name, selector]) => {
      const panel = $(selector);
      if (panel) panel.hidden = !adminConnected || name !== page;
    });
    document.querySelectorAll("[data-page]").forEach((button) => {
      button.setAttribute("aria-current", button.dataset.page === page ? "page" : "false");
    });
    if (push && location.hash !== "#" + page) history.pushState(null, "", "#" + page);
    if (adminConnected) scrollTo({ top: 0, behavior: "auto" });
    if (adminConnected && page === "r18") refreshR18List();
  }
  addEventListener("hashchange", () => { if (adminConnected) showAdminPage(pageFromHash(), false); });
  let toastTimer = null;
  function showToast(msg) {
    const t = $("#toast"); if (!t) return;
    t.textContent = msg; t.hidden = false;
    requestAnimationFrame(() => t.classList.add("show"));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.classList.remove("show"); setTimeout(() => { t.hidden = true; }, 220); }, 3400);
  }
  const FORM_IDS = ["f-name","f-age","f-height","f-cv","f-birthday","f-reading","f-summary","f-notes","f-intro","f-plot-zeta","f-ptitle-zeta","f-plot-chacha","f-ptitle-chacha","f-plot-moox","f-ptitle-moox","f-show-index","f-main-prompt","f-outfit-prompt","f-body-prompt","f-tags","f-icon-x","f-icon-y","f-icon-zoom","f-icon-brightness","f-icon-saturation","f-icon-warmth"];
  let iconHue = 0;
  const ICON_FIELDS = [["x", "f-icon-x", "o-icon-x"], ["y", "f-icon-y", "o-icon-y"], ["zoom", "f-icon-zoom", "o-icon-zoom"], ["brightness", "f-icon-brightness", "o-icon-brightness"], ["saturation", "f-icon-saturation", "o-icon-saturation"], ["warmth", "f-icon-warmth", "o-icon-warmth"]];
  function readIconAdjust() {
    const values = { hue: iconHue };
    ICON_FIELDS.forEach(([key, id]) => { values[key] = Number(document.getElementById(id)?.value); });
    return window.IconAdjust ? window.IconAdjust.normalize(values, editingId) : values;
  }
  function setIconAdjustForm(adjust) {
    const a = window.IconAdjust ? window.IconAdjust.normalize(adjust, editingId) : adjust;
    iconHue = a.hue || 0;
    ICON_FIELDS.forEach(([key, id, outputId]) => {
      const input = document.getElementById(id);
      const output = document.getElementById(outputId);
      if (input) input.value = a[key];
      if (output) output.textContent = a[key];
    });
    updateIconPreview();
  }
  function updateIconPreview() {
    const box = document.getElementById("icon-preview");
    if (!box) return;
    const kept = keepImages.find((x) => x.keep);
    const src = kept?.path || selectedFiles[0]?.url || "";
    if (!src) {
      box.replaceChildren(el("span", { class: "icon-preview-empty" }, "画像を選ぶと", el("br"), "ここで確認できます"));
      return;
    }
    let img = box.querySelector("img");
    if (!img || img.dataset.src !== src) {
      img = el("img", { src, alt: "" });
      img.dataset.src = src;
      box.replaceChildren(img);
    }
    if (window.IconAdjust) window.IconAdjust.apply(img, readIconAdjust(), editingId);
    ICON_FIELDS.forEach(([key, id, outputId]) => {
      const input = document.getElementById(id);
      const output = document.getElementById(outputId);
      if (input && output) output.textContent = input.value;
    });
  }
  function currentFormValues() {
    const values = {};
    FORM_IDS.forEach((id) => { const n = document.getElementById(id); values[id] = n ? (n.type === "checkbox" ? n.checked : n.value) : ""; });
    return values;
  }
  function formSnapshot() {
    return JSON.stringify({ values: currentFormValues(), role: roleValue, keepImages, selected: selectedFiles.map((x) => [x.file.name, x.file.size, x.file.lastModified]) });
  }
  function rememberField(node) {
    if (!node || !FORM_IDS.includes(node.id)) return;
    lastFieldId = node.id;
    lastSelection = typeof node.selectionStart === "number" ? [node.selectionStart, node.selectionEnd] : null;
  }
  function saveDraftNow() {
    if (suppressDraftSave) return false;
    const panel = $("#form-panel");
    if (!panel || panel.hidden) return false;
    rememberField(document.activeElement);
    const rect = panel.getBoundingClientRect();
    const inEditor = rect.top <= innerHeight * 0.65 && rect.bottom >= innerHeight * 0.35;
    const draft = {
      version: 1,
      savedAt: Date.now(),
      editingId,
      values: currentFormValues(),
      role: roleValue,
      keepImages,
      baseline: formBaseline,
      lastFieldId,
      lastSelection,
      scrollY: window.scrollY,
      inEditor,
      hadSelectedFiles: selectedFiles.length > 0,
    };
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
      draftSaved = true;
      return true;
    } catch {
      draftSaved = false;
      return false;
    }
  }
  function scheduleDraftSave() {
    clearTimeout(draftTimer);
    draftTimer = setTimeout(saveDraftNow, 250);
  }
  function clearDraft() {
    clearTimeout(draftTimer);
    lastFieldId = "";
    lastSelection = null;
    try { localStorage.removeItem(DRAFT_KEY); } catch {}
  }
  function readDraft() {
    try {
      const d = JSON.parse(localStorage.getItem(DRAFT_KEY) || "null");
      if (!d || d.version !== 1 || !d.values) return null;
      if (Date.now() - (d.savedAt || 0) > 30 * 24 * 60 * 60 * 1000) { clearDraft(); return null; }
      return d;
    } catch { return null; }
  }
  function restoreDraft() {
    const d = readDraft();
    if (!d) return false;
    const character = d.editingId ? data.characters.find((c) => c.id === d.editingId) : null;
    if (d.editingId && !character) { clearDraft(); return false; }
    const hasContent = !!d.editingId || !!d.role || Object.values(d.values).some((v) => v === true || String(v || "").trim());
    if (!hasContent) return false;
    suppressDraftSave = true;
    editingId = d.editingId || null;
    keepImages = Array.isArray(d.keepImages) ? d.keepImages.filter((x) => x && typeof x.path === "string").map((x) => ({ path: x.path, keep: x.keep !== false })) : [];
    FORM_IDS.forEach((id) => {
      const n = document.getElementById(id);
      if (!n) return;
      if (n.type === "checkbox") n.checked = !!d.values[id];
      else n.value = d.values[id] || "";
    });
    setRole(d.role || "");
    syncTagChips();
    iconHue = window.IconAdjust ? window.IconAdjust.normalize(character || {}, editingId).hue : 0;
    $("#f-files").value = "";
    clearSelectedFiles();
    $("#form-title").textContent = character ? "③ 「" + character.name + "」を編集" : "③ キャラクターを追加";
    renderCurImgs();
    if (d.values["f-icon-x"] == null) setIconAdjustForm(character || (window.IconAdjust ? window.IconAdjust.BASE : {}));
    else updateIconPreview();
    formBaseline = d.baseline || "";
    lastFieldId = d.lastFieldId || "";
    lastSelection = Array.isArray(d.lastSelection) ? d.lastSelection : null;
    suppressDraftSave = false;
    updateDirtyState();
    renderList();
    const dirty = isFormDirty();
    setStatus("#status", dirty
      ? "前回の編集の続きを復元しました。まだ保存されていません。" + (d.hadSelectedFiles ? "選んでいた新しい画像だけ、もう一度選んでください。" : "")
      : "前回の編集場所に戻りました。");
    showToast(dirty ? "前回の編集の続きを開いたよ！" : "前回の編集場所に戻ったよ！");
    requestAnimationFrame(() => {
      const field = lastFieldId ? document.getElementById(lastFieldId) : null;
      if (field && field.offsetParent !== null) {
        field.scrollIntoView({ block: "center" });
        field.focus({ preventScroll: true });
        if (lastSelection && typeof field.setSelectionRange === "function") {
          try { field.setSelectionRange(lastSelection[0], lastSelection[1]); } catch {}
        }
      } else if (d.inEditor && Number.isFinite(d.scrollY)) {
        scrollTo(0, d.scrollY);
      } else {
        $("#form-panel").scrollIntoView();
      }
      saveDraftNow();
    });
    return true;
  }
  function isFormDirty() { return !!formBaseline && formSnapshot() !== formBaseline; }
  function updateDirtyState() {
    const dirty = isFormDirty();
    const state = $("#dirty-state");
    if (state) {
      state.textContent = dirty ? "未保存の変更あり" : (editingId ? "保存済み" : "新規追加");
      state.classList.toggle("dirty", dirty);
    }
    if (!suppressDraftSave) scheduleDraftSave();
    return dirty;
  }
  function setFormBaseline() { formBaseline = formSnapshot(); updateDirtyState(); }
  function confirmDiscard() { return !isFormDirty() || confirm("まだ保存していない変更があります。保存せずに移動しますか？"); }
  const roleBtns = [...document.querySelectorAll(".role-btn")];
  function setRole(v) {
    roleValue = v || "";
    roleBtns.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.role === roleValue)));
  }
  roleBtns.forEach((b) => b.addEventListener("click", () => { setRole(roleValue === b.dataset.role ? "" : b.dataset.role); updateDirtyState(); }));

  /* ---------- tag suggestions ---------- */
  const FIXED_TAGS = ["プロット", "代理", "うちよそ"];
  const DEFAULT_TAGS = ["おじさん", "獣人", "メガネ", "無精ひげ", "長髪", "短髪", "スーツ", "タバコ", "獣耳", "強面", "優しい", "年上", "年下"];
  let tagBtns = [];
  function buildTagChips() {
    const counts = new Map();
    (data.characters || []).forEach((c) => (c.tags || []).forEach((t) => counts.set(t, (counts.get(t) || 0) + 1)));
    const rest = [...counts.keys()].filter((t) => !FIXED_TAGS.includes(t));
    rest.sort((a, b) => counts.get(b) - counts.get(a));
    DEFAULT_TAGS.forEach((t) => { if (!rest.includes(t)) rest.push(t); });
    const box = $("#tag-suggest");
    box.replaceChildren();
    tagBtns = [...FIXED_TAGS, ...rest].map((t) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "chip tag-suggest-btn" + (t === "プロット" ? " plot" : "") + (t === "うちよそ" ? " uchiyoso" : "");
      b.dataset.tag = t;
      b.setAttribute("aria-pressed", "false");
      b.textContent = t;
      b.addEventListener("click", () => {
        const cur = tagList();
        const i = cur.indexOf(t);
        if (i >= 0) cur.splice(i, 1); else cur.push(t);
        $("#f-tags").value = cur.join(", ");
        syncTagChips();
        updateDirtyState();
      });
      box.append(b);
      return b;
    });
    syncTagChips();
  }
  const tagList = () => $("#f-tags").value.split(/[,、]/).map((t) => t.trim()).filter(Boolean);
  function syncTagChips() {
    const cur = tagList();
    tagBtns.forEach((b) => b.setAttribute("aria-pressed", String(cur.includes(b.dataset.tag))));
    $("#intro-field").hidden = !cur.includes("プロット");
    $("#plot-url-field").hidden = !cur.includes("プロット");
    $("#index-flag-field").hidden = !cur.includes("プロット");
    $("#prompt-fields").hidden = !(cur.includes("代理") || cur.includes("うちよそ"));
  }
  buildTagChips();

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

  /* ---------- settings ---------- */
  const store = {
    get() { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { return {}; } },
    set(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch {} },
    clear() { try { localStorage.removeItem(KEY); } catch {} },
  };
  const cfg = () => ({
    owner: $("#owner").value.trim(), repo: $("#repo").value.trim(),
    branch: $("#branch").value.trim() || "main", token: $("#token").value.trim(),
  });

  function prefill() {
    const s = store.get();
    let owner = s.owner, repo = s.repo;
    if (!owner && /\.github\.io$/.test(location.hostname)) {
      owner = location.hostname.split(".")[0];
      repo = location.pathname.split("/")[1] && !location.pathname.split("/")[1].endsWith(".html")
        ? location.pathname.split("/")[1] : location.hostname;
    }
    $("#owner").value = owner || ""; $("#repo").value = repo || "";
    $("#branch").value = s.branch || "main"; $("#token").value = s.token || "";
    if (s.token) { $("#conn").open = false; connect(true); } else { $("#conn").open = true; }
  }

  /* ---------- GitHub API ---------- */
  const enc = (p) => p.split("/").map(encodeURIComponent).join("/");
  async function gh(path, opts = {}) {
    const c = cfg();
    const url = `https://api.github.com/repos/${encodeURIComponent(c.owner)}/${encodeURIComponent(c.repo)}/contents/${enc(path)}`
      + (opts.method && opts.method !== "GET" ? "" : `?ref=${encodeURIComponent(c.branch)}&t=${Date.now()}`);
    let res;
    for (let attempt = 0; ; attempt++) {
      try {
        res = await fetch(url, {
      ...opts,
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: "Bearer " + c.token,
        "X-GitHub-Api-Version": "2022-11-28",
        ...(opts.body ? { "Content-Type": "application/json" } : {}),
      },
        });
        break;
      } catch (e) {
        if (attempt >= 2) throw e;
        await new Promise((resolve) => setTimeout(resolve, 900 * (attempt + 1)));
      }
    }
    if (!res.ok) {
      let msg = res.status + "";
      try { msg = (await res.json()).message || msg; } catch {}
      const err = new Error(msg); err.status = res.status; throw err;
    }
    return res.json();
  }
  const b64ToText = (b64) => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\n/g, "")), (ch) => ch.charCodeAt(0)));
  const textToB64 = (t) => {
    const bytes = new TextEncoder().encode(t); let s = "";
    bytes.forEach((b) => (s += String.fromCharCode(b)));
    return btoa(s);
  };

  async function fetchData() {
    const f = await gh(DATA_PATH);
    const d = JSON.parse(b64ToText(f.content));
    d.site = d.site || {}; d.characters = d.characters || []; d.plots = d.plots || []; d.r18Gallery = d.r18Gallery || [];
    return { data: d, sha: f.sha };
  }
  async function putData(next, message) {
    const cur = await gh(DATA_PATH); // 最新の sha を取り直す
    await gh(DATA_PATH, {
      method: "PUT",
      body: JSON.stringify({
        message, branch: cfg().branch, sha: cur.sha,
        content: textToB64(JSON.stringify(next, null, 2) + "\n"),
      }),
    });
    data = next;
  }
  async function putImage(path, base64) {
    try {
      await gh(path, { method: "PUT", body: JSON.stringify({ message: "画像を追加: " + path, branch: cfg().branch, content: base64 }) });
    } catch (e) {
      // 通信が切れて応答だけ届かなかった場合、実は保存済みのことがある
      if (e.status === 422) {
        try { await gh(path); return; } catch {}
      }
      throw e;
    }
  }
  async function deleteFile(path) {
    try {
      const f = await gh(path);
      await gh(path, { method: "DELETE", body: JSON.stringify({ message: "画像を削除: " + path, branch: cfg().branch, sha: f.sha }) });
    } catch {}
  }

  /* ---------- image resize ---------- */
  function toWebp(file, max = 1400, quality = 0.84) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        const r = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = Math.round(img.width * r); c.height = Math.round(img.height * r);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        c.toBlob((blob) => {
          if (!blob) return reject(new Error("画像を変換できませんでした"));
          const fr = new FileReader();
          fr.onload = () => resolve(fr.result.split(",")[1]);
          fr.readAsDataURL(blob);
        }, "image/webp", quality);
      };
      img.onerror = () => reject(new Error("画像を読み込めませんでした: " + file.name));
      img.src = url;
    });
  }

  /* ---------- UI ---------- */
  const setStatus = (id, msg, err) => { const s = $(id); s.textContent = msg; s.className = "status" + (err ? " err" : ""); };

  function explain(e) {
    if (e.status === 401) return "トークンが正しくないか、期限切れです。GitHubで再発行して、新しいトークンをこの欄に直接貼ってください。";
    if (e.status === 403) return "このトークンには書き込み権限がありません(Contents を Read and write にしてください)。";
    if (e.status === 404) return "リポジトリまたはファイルが見つかりません。ユーザー名・リポジトリ名・ブランチと、トークンの対象リポジトリを確認してください。";
    if (/load failed|failed to fetch|network/i.test(e.message || "")) return "GitHubとの通信が途中で切れました。ページを再読み込みして接続し直し、画像を1枚だけ選んで、もう一度保存してみてください。";
    return "エラー: " + e.message;
  }

  async function connect(silent) {
    const c = cfg();
    if (!c.owner || !c.repo || !c.token) { setStatus("#conn-status", "すべて入力してください。", true); return; }
    setStatus("#conn-status", "読み込み中…");
    try {
      const r = await fetchData();
      data = r.data;
      store.set(c);
      setStatus("#conn-status", "接続しました。");
      $("#conn").open = false;
      adminConnected = true;
      $("#admin-nav").hidden = false;
      $("#s-title").value = data.site.title || ""; $("#s-lead").value = data.site.lead || "";
      renderList(); const restoredDraft = restoreDraft(); if (!restoredDraft) resetForm(); renderPlots(); resetPlotForm(); renderR18(); resetR18Form();
      showAdminPage(restoredDraft ? "edit" : pageFromHash(), false);
      if (!silent) showToast("接続したよ！キャラ一覧を読み込んだよ");
    } catch (e) {
      $("#conn").open = true;
      setStatus("#conn-status", explain(e), true);
    }
  }

  let listQuery = "";
  let listGroup = "all";
  const isMineChar = (c) => { const t = c.tags || []; return t.includes("プロット") && !t.includes("代理") && !c.showInIndex; };
  function renderList() {
    buildTagChips();
    const list = $("#list");
    const recent = getRecent();
    const recentSet = new Set(recent);
    document.querySelectorAll(".gbtn").forEach((b) => {
      const g = b.dataset.group;
      const n = g === "all" ? data.characters.length
        : g === "recent" ? data.characters.filter((c) => recentSet.has(c.id)).length
        : data.characters.filter((c) => (g === "mine") === isMineChar(c)).length;
      const label = g === "all" ? "すべて" : g === "recent" ? "最近開いた" : g === "index" ? "図鑑のキャラ" : "自プロットのキャラ";
      b.textContent = label + "（" + n + "）";
      b.setAttribute("aria-pressed", String(listGroup === g));
    });
    $("#list-clear").hidden = !listQuery;
    if (!data.characters.length) {
      $("#list-count").textContent = "";
      list.replaceChildren(el("p", { class: "note" }, "まだキャラクターがいません。"));
      return;
    }
    let items = data.characters
      .filter((c) => listGroup === "all" || (listGroup === "recent" ? recentSet.has(c.id) : (listGroup === "mine") === isMineChar(c)))
      .filter((c) => {
        if (!listQuery) return true;
        const haystack = [c.name || "", c.reading || "", c.summary || "", ...(c.tags || [])].join(" ").toLowerCase();
        return haystack.includes(listQuery);
      });
    if (listGroup === "recent") items = [...items].sort((a, b) => recent.indexOf(a.id) - recent.indexOf(b.id));
    $("#list-count").textContent = items.length + "人を表示中（全部で" + data.characters.length + "人）";
    if (!items.length) {
      const msg = listQuery ? "その言葉に合うキャラクターはいません。" : listGroup === "recent" ? "最近開いたキャラクターはまだいません。" : "このグループのキャラクターはいません。";
      list.replaceChildren(el("p", { class: "note" }, msg));
      return;
    }
    list.replaceChildren(...items.map((c) => {
      const badge = editingId === c.id ? "編集中" : recentSet.has(c.id) ? "最近開いた" : "";
      const card = el("div", { class: "acard" + (editingId === c.id ? " editing" : "") },
        c.images?.[0] ? el("div", { class: "acard-thumb" }, el("img", { src: c.images[0], alt: "", loading: "lazy", draggable: "false" })) : el("div", { class: "aimg-empty" }),
        badge ? el("div", { class: "abadge" }, badge) : null,
        el("div", { class: "aname" }, c.name || "（名前なし）"),
        el("div", { class: "atags" }, (c.tags || []).slice(0, 3).join(" / ")),
        el("div", { class: "afoot" },
          (c.tags || []).includes("プロット") ? el("button", { class: "btn ghost plot-btn", type: "button", onclick: () => editIntro(c.id) }, "プロット") : null,
          el("button", { class: "btn ghost edit-btn", type: "button", onclick: () => edit(c.id) }, "編集"),
          el("button", { class: "btn danger delete-btn", type: "button", onclick: () => remove(c.id) }, "削除")
        )
      );
      const iconImg = card.querySelector(".acard-thumb img");
      if (iconImg && window.IconAdjust) window.IconAdjust.apply(iconImg, c);
      card.dataset.id = c.id;
      card.addEventListener("click", (e) => {
        if (card.dataset.suppress) { delete card.dataset.suppress; return; }
        if (!e.target.closest("button")) edit(c.id);
      });
      if (!listQuery && listGroup !== "recent") attachDrag(card, list);
      return card;
    }));
  }

  let dragActive = false;
  document.addEventListener("touchmove", (e) => { if (dragActive) e.preventDefault(); }, { passive: false });

  function attachDrag(card, list) {
    let timer = null, dragging = false, sx = 0, sy = 0, ph = null, grabDX = 0, grabDY = 0;
    const clearTimer = () => { if (timer) { clearTimeout(timer); timer = null; } };
    const move = (e) => {
      if (!dragging) {
        if (Math.hypot(e.clientX - sx, e.clientY - sy) > 10) clearTimer();
        return;
      }
      e.preventDefault();
      card.style.left = `${e.clientX - grabDX}px`;
      card.style.top = `${e.clientY - grabDY}px`;
      const below = document.elementFromPoint(e.clientX, e.clientY);
      const t = below ? below.closest(".acard") : null;
      if (!t || t === card || !list.contains(t)) return;
      const r = t.getBoundingClientRect();
      const after = (e.clientY - r.top) / r.height + (e.clientX - r.left) / r.width > 1;
      list.insertBefore(ph, after ? t.nextSibling : t);
    };
    const end = () => {
      clearTimer();
      card.removeEventListener("pointermove", move);
      card.removeEventListener("pointerup", end);
      card.removeEventListener("pointercancel", end);
      if (!dragging) return;
      dragging = false;
      dragActive = false;
      if (ph && ph.parentNode) ph.parentNode.replaceChild(card, ph);
      ph = null;
      card.classList.remove("dragging");
      card.style.cssText = "";
      const ids = [...list.querySelectorAll(".acard")].map((n) => n.dataset.id);
      // 表示中のキャラ（グループ）だけを、その枠の中で並び替える
      const visible = new Set(ids);
      const beforeIds = data.characters.map((c) => c.id);
      const byId = new Map(data.characters.map((c) => [c.id, c]));
      let k = 0;
      const next = data.characters.map((c) => (visible.has(c.id) ? byId.get(ids[k++]) : c));
      const nextIds = next.map((c) => c.id);
      if (nextIds.join("\0") !== beforeIds.join("\0")) {
        if (!orderDirty) orderSnapshot = beforeIds;
        data.characters = next;
        if (orderSnapshot && nextIds.join("\0") === orderSnapshot.join("\0")) clearOrderDirty("並び順は元のままです。");
        else markOrderDirty();
      }
    };
    card.addEventListener("contextmenu", (e) => e.preventDefault());
    card.addEventListener("pointerdown", (e) => {
      if (listQuery) return;
      if (e.target.closest("button")) return;
      sx = e.clientX; sy = e.clientY;
      timer = setTimeout(() => {
        dragging = true;
        dragActive = true;
        const r = card.getBoundingClientRect();
        grabDX = sx - r.left; grabDY = sy - r.top;
        ph = document.createElement("div");
        ph.className = "acard-ph";
        ph.style.width = `${r.width}px`;
        ph.style.height = `${r.height}px`;
        card.parentNode.insertBefore(ph, card);
        card.classList.add("dragging");
        card.style.cssText = `position:fixed; left:${r.left}px; top:${r.top}px; width:${r.width}px; height:${r.height}px; margin:0; z-index:80; pointer-events:none; touch-action:none;`;
        try { card.setPointerCapture(e.pointerId); } catch (_) {}
        if (navigator.vibrate) navigator.vibrate(10);
      }, 260);
      card.addEventListener("pointermove", move);
      card.addEventListener("pointerup", end);
      card.addEventListener("pointercancel", end);
    });
  }

  let orderDirty = false;
  let orderSnapshot = null;
  function markOrderDirty() {
    orderDirty = true;
    $("#order-bar").hidden = false;
    document.body.classList.add("order-dirty");
    setStatus("#order-status", "並び順が変わっています。下の「並び順を保存」を押すと反映されます。");
  }
  function clearOrderDirty(msg = "") {
    orderDirty = false;
    orderSnapshot = null;
    $("#order-bar").hidden = true;
    document.body.classList.remove("order-dirty");
    if (msg) setStatus("#order-status", msg);
  }
  function renderNewImgs() {
    const box = $("#new-imgs");
    if (!selectedFiles.length) { box.replaceChildren(); updateIconPreview(); return; }
    box.replaceChildren(...selectedFiles.map((item, index) => {
      const removeBtn = el("button", { class: "btn ghost img-remove", type: "button" }, "外す");
      removeBtn.addEventListener("click", () => {
        URL.revokeObjectURL(item.url);
        selectedFiles.splice(index, 1);
        renderNewImgs();
        updateDirtyState();
      });
      return el("figure", { class: "new-img" },
        el("img", { src: item.url, alt: "" }),
        el("figcaption", {}, item.file.name),
        removeBtn
      );
    }));
    updateIconPreview();
  }
  function clearSelectedFiles() {
    selectedFiles.forEach((item) => URL.revokeObjectURL(item.url));
    selectedFiles = [];
    renderNewImgs();
  }
  function resetForm() {
    clearDraft();
    editingId = null; keepImages = [];
    $("#form").reset();
    setIconAdjustForm(window.IconAdjust ? window.IconAdjust.BASE : {});
    setRole(""); syncTagChips();
    clearSelectedFiles();
    $("#form-title").textContent = "③ キャラクターを追加";
    renderCurImgs(); setStatus("#status", "");
    setFormBaseline();
    renderList();
  }

  function renderCurImgs() {
    const box = $("#cur-imgs");
    if (!keepImages.length) { box.replaceChildren(el("span", { class: "note" }, "なし")); return; }
    box.replaceChildren(...keepImages.map((it, index) => {
      const cb = el("input", { type: "checkbox" });
      cb.checked = it.keep;
      cb.addEventListener("change", () => { it.keep = cb.checked; renderCurImgs(); updateDirtyState(); });
      const move = (dir) => {
        const next = index + dir;
        if (next < 0 || next >= keepImages.length) return;
        [keepImages[index], keepImages[next]] = [keepImages[next], keepImages[index]];
        renderCurImgs();
        updateDirtyState();
      };
      const left = el("button", { class: "btn ghost img-move", type: "button", "aria-label": "画像を左へ" }, "◀");
      const right = el("button", { class: "btn ghost img-move", type: "button", "aria-label": "画像を右へ" }, "▶");
      left.disabled = index === 0;
      right.disabled = index === keepImages.length - 1;
      left.addEventListener("click", () => move(-1));
      right.addEventListener("click", () => move(1));
      return el("figure", { class: it.keep ? "" : "removed" },
        el("img", { src: it.path, alt: "" }),
        el("label", { class: "keep-label" }, cb, it.keep ? " 残す" : " 削除予定"),
        el("div", { class: "img-controls" }, left, right)
      );
    }));
    updateIconPreview();
  }

  function edit(id) {
    const c = data.characters.find((x) => x.id === id); if (!c) return;
    if (editingId === id) { showAdminPage("edit"); return; }
    if (!confirmDiscard()) return;
    editingId = id;
    markRecent(id);
    keepImages = (c.images || []).map((p) => ({ path: p, keep: true }));
    $("#f-name").value = c.name || ""; $("#f-age").value = c.age || ""; $("#f-height").value = c.height || ""; $("#f-cv").value = c.imageCv || ""; $("#f-birthday").value = c.birthday || "";
    $("#f-reading").value = c.reading || "";
    setRole(c.role || "");
    $("#f-summary").value = c.summary || "";
    $("#f-notes").value = c.notes || "";
    $("#f-main-prompt").value = c.mainPrompt || ""; $("#f-outfit-prompt").value = c.outfitPrompt || ""; $("#f-body-prompt").value = c.bodyPrompt || "";
    $("#f-intro").value = c.intro || "";
    const plotUrls = c.plotUrls || {};
    $("#f-plot-zeta").value = plotUrls.zeta || "";
    $("#f-plot-chacha").value = plotUrls.chacha || "";
    $("#f-plot-moox").value = plotUrls.moox || "";
    const plotTitles = c.plotTitles || {};
    $("#f-ptitle-zeta").value = plotTitles.zeta || "";
    $("#f-ptitle-chacha").value = plotTitles.chacha || "";
    $("#f-ptitle-moox").value = plotTitles.moox || "";
    $("#f-show-index").checked = !!c.showInIndex;
    $("#f-tags").value = (c.tags || []).join(", ");
    syncTagChips();
    setIconAdjustForm(c);
    $("#f-files").value = "";
    clearSelectedFiles();
    $("#form-title").textContent = "③ 「" + c.name + "」を編集";
    renderCurImgs(); updateIconPreview(); setStatus("#status", "");
    lastFieldId = "";
    lastSelection = null;
    setFormBaseline();
    renderList();
    showAdminPage("edit");
    saveDraftNow();
  }

  async function remove(id) {
    const c = data.characters.find((x) => x.id === id); if (!c) return;
    if (!confirm(`「${c.name}」を削除します。元に戻せません。よろしいですか?`)) return;
    try {
      const next = structuredClone(data);
      next.characters = next.characters.filter((x) => x.id !== id);
      await putData(next, "キャラクターを削除: " + c.name);
      for (const p of c.images || []) await deleteFile(p);
      try { localStorage.setItem(RECENT_KEY, JSON.stringify(getRecent().filter((x) => x !== id))); } catch {}
      renderList(); if (editingId === id) resetForm();
      showToast("「" + c.name + "」を削除したよ");
    } catch (e) { alert(explain(e)); }
  }

  $("#form").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const btn = $("#save"); btn.disabled = true;
    try {
      const id = editingId || "c" + Date.now().toString(36);
      const files = selectedFiles.map((item) => item.file);
      const newPaths = [];
      for (let i = 0; i < files.length; i++) {
        setStatus("#status", `画像をアップロード中… (${i + 1}/${files.length})`);
        const path = `images/${id}-${Date.now().toString(36)}${i}.webp`;
        await putImage(path, await toWebp(files[i]));
        newPaths.push(path);
      }
      const kept = keepImages.filter((x) => x.keep).map((x) => x.path);
      const removed = keepImages.filter((x) => !x.keep).map((x) => x.path);
      const entry = {
        id,
        name: $("#f-name").value.trim(),
        reading: $("#f-reading").value.trim(),
        age: (() => {
          let v = $("#f-age").value.trim().replace(/[０-９]/g, (s) => String.fromCharCode(s.charCodeAt(0) - 0xfee0));
          if (/^\d+$/.test(v)) v += "歳";
          return v;
        })(),
        height: (() => {
          let v = $("#f-height").value.trim().replace(/[０-９]/g, (s) => String.fromCharCode(s.charCodeAt(0) - 0xfee0));
          if (/^\d+$/.test(v)) v += "cm";
          return v;
        })(),
        imageCv: $("#f-cv").value.trim(),
        birthday: $("#f-birthday").value.trim(),
        role: roleValue,
        summary: $("#f-summary").value.trim(),
        notes: $("#f-notes").value.trim(),
        mainPrompt: $("#f-main-prompt").value.trim(),
        outfitPrompt: $("#f-outfit-prompt").value.trim(),
        bodyPrompt: $("#f-body-prompt").value.trim(),
        intro: $("#f-intro").value.trim(),
        plotUrls: {
          zeta: $("#f-plot-zeta").value.trim(),
          chacha: $("#f-plot-chacha").value.trim(),
          moox: $("#f-plot-moox").value.trim(),
        },
        plotTitles: {
          zeta: $("#f-ptitle-zeta").value.trim(),
          chacha: $("#f-ptitle-chacha").value.trim(),
          moox: $("#f-ptitle-moox").value.trim(),
        },
        showInIndex: $("#f-show-index").checked,
        tags: $("#f-tags").value.split(/[,、]/).map((t) => t.trim()).filter(Boolean),
        iconAdjust: readIconAdjust(),
        images: [...kept, ...newPaths],
      };
      const next = structuredClone(data);
      const idx = next.characters.findIndex((x) => x.id === id);
      if (idx >= 0) next.characters[idx] = entry; else next.characters.push(entry);
      setStatus("#status", "保存中…");
      await putData(next, (idx >= 0 ? "キャラクターを更新: " : "キャラクターを追加: ") + entry.name);
      for (const p of removed) await deleteFile(p);
      editingId = id;
      keepImages = entry.images.map((p) => ({ path: p, keep: true }));
      $("#f-age").value = entry.age;
      $("#f-height").value = entry.height;
      $("#f-files").value = "";
      clearSelectedFiles();
      $("#form-title").textContent = "③ 「" + entry.name + "」を編集";
      markRecent(id);
      renderCurImgs();
      renderList();
      setFormBaseline();
      saveDraftNow();
      setStatus("#status", "保存しました。サイトに反映されるまで1〜2分かかります。続けて直しても大丈夫です。");
      showToast("保存したよ！サイト反映まで1〜2分くらいだよ");
    } catch (e) {
      setStatus("#status", explain(e), true);
      showToast("保存できなかったよ…下のエラーを見てね");
    } finally { btn.disabled = false; }
  });

  function startNewChar() {
    if (!confirmDiscard()) return;
    resetForm();
    showAdminPage("edit");
    setTimeout(() => $("#f-name").focus({ preventScroll: true }), 380);
  }
  $("#new-btn").addEventListener("click", startNewChar);
  $("#new-char-top").addEventListener("click", startNewChar);
  $("#back-list").addEventListener("click", () => showAdminPage("list"));
  $("#list-q").addEventListener("input", (e) => { listQuery = e.target.value.trim().toLowerCase(); renderList(); });
  $("#list-clear").addEventListener("click", () => { $("#list-q").value = ""; listQuery = ""; renderList(); $("#list-q").focus(); });
  document.querySelectorAll(".gbtn").forEach((b) => b.addEventListener("click", () => { listGroup = b.dataset.group; renderList(); }));
  document.querySelectorAll("[data-page]").forEach((b) => b.addEventListener("click", () => showAdminPage(b.dataset.page)));
  const toTopBtn = $("#to-top");
  if (toTopBtn) {
    addEventListener("scroll", () => { toTopBtn.classList.toggle("show", scrollY > 400); }, { passive: true });
    toTopBtn.addEventListener("click", () => scrollTo({ top: 0, behavior: "smooth" }));
  }
  function editIntro(id) {
    edit(id);
    setTimeout(() => {
      const f = $("#f-intro");
      if (f && !$("#intro-field").hidden) {
        f.scrollIntoView({ behavior: "smooth", block: "center" });
        f.focus({ preventScroll: true });
      }
    }, 500);
  }
  $("#form").addEventListener("input", (e) => { rememberField(e.target); if (e.target.id?.startsWith("f-icon-")) updateIconPreview(); updateDirtyState(); });
  $("#icon-reset").addEventListener("click", () => { setIconAdjustForm(window.IconAdjust ? window.IconAdjust.BASE : {}); updateDirtyState(); });
  $("#form").addEventListener("change", (e) => { rememberField(e.target); updateDirtyState(); });
  $("#form").addEventListener("focusin", (e) => { rememberField(e.target); scheduleDraftSave(); });
  $("#form").addEventListener("keyup", (e) => { rememberField(e.target); scheduleDraftSave(); });
  $("#form").addEventListener("click", (e) => { rememberField(e.target); scheduleDraftSave(); });
  let draftScrollTimer = null;
  addEventListener("scroll", () => {
    clearTimeout(draftScrollTimer);
    draftScrollTimer = setTimeout(saveDraftNow, 180);
  }, { passive: true });
  addEventListener("pagehide", saveDraftNow);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") saveDraftNow(); });
  $("#f-files").addEventListener("change", (e) => {
    [...e.target.files].forEach((file) => {
      const exists = selectedFiles.some((item) => item.file.name === file.name && item.file.size === file.size && item.file.lastModified === file.lastModified);
      if (!exists) selectedFiles.push({ file, url: URL.createObjectURL(file) });
    });
    e.target.value = "";
    renderNewImgs();
    updateDirtyState();
  });
  $("#token-toggle").addEventListener("click", () => {
    const input = $("#token");
    const show = input.type === "password";
    input.type = show ? "text" : "password";
    $("#token-toggle").textContent = show ? "隠す" : "表示";
    $("#token-toggle").setAttribute("aria-pressed", String(show));
  });
  addEventListener("beforeunload", (e) => {
    saveDraftNow();
    if ((isFormDirty() && !draftSaved) || orderDirty) { e.preventDefault(); e.returnValue = ""; }
  });
  $("#order-cancel").addEventListener("click", () => {
    if (orderSnapshot) {
      const byId = new Map(data.characters.map((c) => [c.id, c]));
      const restored = orderSnapshot.map((id) => byId.get(id)).filter(Boolean);
      const rest = data.characters.filter((c) => !orderSnapshot.includes(c.id));
      data.characters = [...restored, ...rest];
      renderList();
    }
    clearOrderDirty("並び順を元に戻しました。");
    showToast("並び順を元に戻したよ");
  });
  $("#order-save").addEventListener("click", async () => {
    const btn = $("#order-save"); btn.disabled = true;
    try {
      setStatus("#order-status", "保存中…");
      await putData(structuredClone(data), "並び順を変更");
      clearOrderDirty("保存しました。サイトに反映されるまで1〜2分かかります。");
      showToast("並び順を保存したよ！");
    } catch (e) {
      setStatus("#order-status", explain(e), true);
      showToast("並び順を保存できなかったよ…");
    } finally { btn.disabled = false; }
  });
  $("#f-tags").addEventListener("input", syncTagChips);
  $("#connect").addEventListener("click", () => connect(false));
  $("#forget").addEventListener("click", () => { clearDraft(); store.clear(); $("#token").value = ""; $("#conn").open = true; setStatus("#conn-status", "保存した情報を消しました。次に使うときは新しいトークンを入れてください。"); });

  $("#s-save").addEventListener("click", async () => {
    try {
      const next = structuredClone(data);
      next.site = { title: $("#s-title").value.trim(), lead: $("#s-lead").value.trim() };
      setStatus("#s-status", "保存中…");
      await putData(next, "サイト情報を更新");
      setStatus("#s-status", "保存しました。反映まで1〜2分かかります。");
      showToast("サイト設定を保存したよ！");
    } catch (e) { setStatus("#s-status", explain(e), true); }
  });

  /* ---------- 推しプロット ---------- */
  let editingPlotId = null;
  let plotThumb = "";
  let plotThumbRemoved = false;

  function renderPlots() {
    const box = $("#plots-list");
    const plots = data.plots || [];
    if (!plots.length) { box.replaceChildren(el("p", { class: "note" }, "まだプロットが登録されていません。")); return; }
    box.replaceChildren(...plots.map((p) =>
      el("div", { class: "prow" },
        p.thumb ? el("img", { src: p.thumb, alt: "", loading: "lazy" }) : el("div", { class: "pthumb-empty" }, "自動表示"),
        el("div", { class: "ptitle" }, (p.title || "（タイトルなし）") + (p.author ? "（作者：" + p.author + "）" : "")),
        el("button", { class: "btn ghost", type: "button", onclick: () => editPlot(p.id) }, "編集"),
        el("button", { class: "btn danger", type: "button", onclick: () => removePlot(p.id) }, "削除")
      )
    ));
  }

  function renderPlotThumb() {
    const box = $("#p-cur-thumb");
    if (!plotThumb) { box.replaceChildren(el("span", { class: "note" }, "なし（自動表示になります）")); return; }
    if (plotThumbRemoved) { box.replaceChildren(el("span", { class: "note" }, "保存すると削除されます")); return; }
    const cb = el("input", { type: "checkbox", checked: "" });
    cb.checked = true;
    cb.addEventListener("change", () => { plotThumbRemoved = !cb.checked; renderPlotThumb(); });
    box.replaceChildren(el("figure", {}, el("img", { src: plotThumb, alt: "" }), el("label", {}, cb, " 残す")));
  }

  function resetPlotForm() {
    editingPlotId = null; plotThumb = ""; plotThumbRemoved = false;
    $("#plot-form").reset();
    $("#plot-form-title").textContent = "プロットを追加";
    renderPlotThumb(); setStatus("#p-status", "");
  }

  function editPlot(id) {
    const p = (data.plots || []).find((x) => x.id === id); if (!p) return;
    editingPlotId = id; plotThumb = p.thumb || ""; plotThumbRemoved = false;
    $("#p-title").value = p.title || "";
    $("#p-author").value = p.author || "";
    $("#p-url").value = p.url || "";
    $("#p-service").value = p.service || "";
    $("#p-comment").value = p.comment || "";
    $("#p-file").value = "";
    $("#plot-form-title").textContent = "「" + (p.title || "") + "」を編集";
    renderPlotThumb(); setStatus("#p-status", "");
    showAdminPage("plots");
  }

  async function removePlot(id) {
    const p = (data.plots || []).find((x) => x.id === id); if (!p) return;
    if (!confirm(`「${p.title}」を削除します。元に戻せません。よろしいですか?`)) return;
    try {
      const next = structuredClone(data);
      next.plots = (next.plots || []).filter((x) => x.id !== id);
      await putData(next, "プロットを削除: " + p.title);
      if (p.thumb) await deleteFile(p.thumb);
      renderPlots(); if (editingPlotId === id) resetPlotForm();
    } catch (e) { alert(explain(e)); }
  }

  $("#plot-form").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const btn = $("#p-save"); btn.disabled = true;
    try {
      const id = editingPlotId || "p" + Date.now().toString(36);
      let thumb = plotThumbRemoved ? "" : plotThumb;
      let oldThumb = "";
      const file = $("#p-file").files[0];
      if (file) {
        setStatus("#p-status", "サムネ画像をアップロード中…");
        const path = `images/plot-${id}-${Date.now().toString(36)}.webp`;
        await putImage(path, await toWebp(file, 1000));
        oldThumb = thumb; thumb = path;
      } else if (plotThumbRemoved) {
        oldThumb = plotThumb;
      }
      const entry = {
        id,
        title: $("#p-title").value.trim(),
        author: $("#p-author").value.trim(),
        url: $("#p-url").value.trim(),
        service: $("#p-service").value,
        comment: $("#p-comment").value.trim(),
        thumb,
      };
      const next = structuredClone(data);
      next.plots = next.plots || [];
      const idx = next.plots.findIndex((x) => x.id === id);
      if (idx >= 0) next.plots[idx] = entry; else next.plots.push(entry);
      setStatus("#p-status", "保存中…");
      await putData(next, (idx >= 0 ? "プロットを更新: " : "プロットを追加: ") + entry.title);
      if (oldThumb && oldThumb !== thumb) await deleteFile(oldThumb);
      renderPlots(); resetPlotForm();
      setStatus("#p-status", "保存しました。サイトに反映されるまで1〜2分かかります。");
      showToast("プロットを保存したよ！");
    } catch (e) {
      setStatus("#p-status", explain(e), true);
    } finally { btn.disabled = false; }
  });
  $("#p-new").addEventListener("click", resetPlotForm);

  /* ---------- R18ギャラリー ---------- */
  let editingR18Id = null;
  let r18CurrentImage = "";
  let r18SelectedFiles = [];

  let r18Refreshing = false;
  async function refreshR18List() {
    if (r18Refreshing || editingR18Id) return;
    r18Refreshing = true;
    try {
      const latest = await fetchData();
      data.r18Gallery = latest.data.r18Gallery || [];
      renderR18();
    } catch {}
    r18Refreshing = false;
  }

  function renderR18() {
    const box = $("#r18-admin-list");
    const items = data.r18Gallery || [];
    if (!items.length) {
      box.replaceChildren(el("p", { class: "note" }, "まだ画像が登録されていません。下のフォームから追加できます。"));
      return;
    }
    box.replaceChildren(...items.map((item, index) => {
      const editBtn = el("button", { class: "btn ghost", type: "button" }, "編集");
      editBtn.addEventListener("click", () => editR18(item.id));
      const deleteBtn = el("button", { class: "btn danger", type: "button" }, "削除");
      deleteBtn.addEventListener("click", () => removeR18(item.id));
      const upBtn = el("button", { class: "btn ghost", type: "button" }, "◀ 前へ");
      upBtn.disabled = index === 0;
      upBtn.addEventListener("click", () => moveR18(index, -1));
      const downBtn = el("button", { class: "btn ghost", type: "button" }, "次へ ▶");
      downBtn.disabled = index === items.length - 1;
      downBtn.addEventListener("click", () => moveR18(index, 1));
      return el("article", { class: "r18-admin-card" },
        el("img", { src: item.image, alt: item.title || "R18ギャラリー画像", loading: "lazy" }),
        el("div", { class: "r18-admin-meta" },
          el("strong", {}, item.title || "無題"),
          item.caption ? el("small", {}, item.caption) : null,
          el("div", { class: "r18-admin-actions" }, editBtn, deleteBtn),
          el("div", { class: "r18-admin-order" }, upBtn, downBtn)
        )
      );
    }));
  }

  function renderR18Current() {
    const box = $("#r18-cur-img");
    if (!r18CurrentImage) { box.replaceChildren(el("span", { class: "note" }, "なし")); return; }
    box.replaceChildren(el("figure", {}, el("img", { src: r18CurrentImage, alt: "" }), el("figcaption", {}, "登録済み")));
  }

  function renderR18New() {
    const box = $("#r18-new-imgs");
    box.replaceChildren(...r18SelectedFiles.map((item, index) => {
      const removeBtn = el("button", { class: "btn ghost img-remove", type: "button" }, "外す");
      removeBtn.addEventListener("click", () => {
        URL.revokeObjectURL(item.url);
        r18SelectedFiles.splice(index, 1);
        renderR18New();
      });
      return el("figure", { class: "new-img" },
        el("img", { src: item.url, alt: "" }),
        el("figcaption", {}, item.file.name),
        removeBtn
      );
    }));
  }

  function clearR18Selected() {
    r18SelectedFiles.forEach((item) => URL.revokeObjectURL(item.url));
    r18SelectedFiles = [];
    renderR18New();
  }

  function resetR18Form() {
    editingR18Id = null;
    r18CurrentImage = "";
    $("#r18-form").reset();
    clearR18Selected();
    $("#r18-form-title").textContent = "画像を追加";
    renderR18Current();
    setStatus("#r18-status", "");
  }

  function editR18(id) {
    const item = (data.r18Gallery || []).find((x) => x.id === id);
    if (!item) return;
    editingR18Id = id;
    r18CurrentImage = item.image || "";
    $("#r18-title").value = item.title || "";
    $("#r18-caption").value = item.caption || "";
    $("#r18-files").value = "";
    clearR18Selected();
    $("#r18-form-title").textContent = "「" + (item.title || "無題") + "」を編集";
    renderR18Current();
    setStatus("#r18-status", "");
    showAdminPage("r18");
  }

  async function removeR18(id) {
    const item = (data.r18Gallery || []).find((x) => x.id === id);
    if (!item) return;
    if (!confirm("「" + (item.title || "無題") + "」をR18ギャラリーから削除します。よろしいですか？")) return;
    try {
      const next = structuredClone(data);
      next.r18Gallery = (next.r18Gallery || []).filter((x) => x.id !== id);
      await putData(next, "R18ギャラリー画像を削除: " + (item.title || "無題"));
      if (item.image) await deleteFile(item.image);
      renderR18();
      if (editingR18Id === id) resetR18Form();
      showToast("R18ギャラリーから削除したよ");
    } catch (e) { alert(explain(e)); }
  }

  async function moveR18(index, dir) {
    const nextIndex = index + dir;
    const items = data.r18Gallery || [];
    if (nextIndex < 0 || nextIndex >= items.length) return;
    try {
      const next = structuredClone(data);
      [next.r18Gallery[index], next.r18Gallery[nextIndex]] = [next.r18Gallery[nextIndex], next.r18Gallery[index]];
      await putData(next, "R18ギャラリーの並び順を変更");
      renderR18();
      showToast("並び順を変えたよ！");
    } catch (e) { alert(explain(e)); }
  }

  $("#r18-files").addEventListener("change", (e) => {
    [...e.target.files].forEach((file) => {
      const exists = r18SelectedFiles.some((item) => item.file.name === file.name && item.file.size === file.size && item.file.lastModified === file.lastModified);
      if (!exists) r18SelectedFiles.push({ file, url: URL.createObjectURL(file) });
    });
    e.target.value = "";
    renderR18New();
  });

  $("#r18-form").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const btn = $("#r18-save");
    const title = $("#r18-title").value.trim();
    const caption = $("#r18-caption").value.trim();
    if (editingR18Id && r18SelectedFiles.length > 1) {
      setStatus("#r18-status", "編集のときは、差し替える画像を1枚だけ選んでください。", true);
      return;
    }
    if (!editingR18Id && !r18SelectedFiles.length) {
      setStatus("#r18-status", "画像を選んでください。", true);
      return;
    }
    btn.disabled = true;
    try {
      const next = structuredClone(data);
      next.r18Gallery = next.r18Gallery || [];
      let oldImage = "";
      if (editingR18Id) {
        const idx = next.r18Gallery.findIndex((x) => x.id === editingR18Id);
        if (idx < 0) throw new Error("編集する画像が見つかりませんでした");
        let image = next.r18Gallery[idx].image;
        if (r18SelectedFiles.length) {
          setStatus("#r18-status", "画像をアップロード中…");
          const path = `images/r18-${editingR18Id}-${Date.now().toString(36)}.webp`;
          await putImage(path, await toWebp(r18SelectedFiles[0].file, 1600, 0.8));
          oldImage = image;
          image = path;
        }
        next.r18Gallery[idx] = { ...next.r18Gallery[idx], title, caption, image };
      } else {
        for (let i = 0; i < r18SelectedFiles.length; i++) {
          setStatus("#r18-status", `画像をアップロード中… (${i + 1}/${r18SelectedFiles.length})`);
          const id = "r" + Date.now().toString(36) + i.toString(36) + Math.random().toString(36).slice(2, 7);
          const path = `images/r18-${id}.webp`;
          await putImage(path, await toWebp(r18SelectedFiles[i].file, 1600, 0.8));
          next.r18Gallery.push({ id, title, caption, image: path, createdAt: new Date().toISOString() });
        }
      }
      setStatus("#r18-status", "保存中…");
      await putData(next, editingR18Id ? "R18ギャラリー画像を更新" : "R18ギャラリー画像を追加");
      if (oldImage) await deleteFile(oldImage);
      renderR18();
      resetR18Form();
      setStatus("#r18-status", "保存しました。サイトに反映されるまで1〜2分かかります。");
      showToast("R18ギャラリーに保存したよ！");
    } catch (e) {
      setStatus("#r18-status", explain(e), true);
      showToast("保存できなかったよ…下のエラーを見てね");
    } finally { btn.disabled = false; }
  });
  $("#r18-new").addEventListener("click", resetR18Form);


  prefill();
})();
