import { sealedBucket, isSealed, generatePhrase, sealLetter, unsealLetter, localDrafts } from "./privacy.js";
import { collection, paidCard, foil, showOriginal, requestPayment } from "./premium.js";
import { SUPABASE_URL, SUPABASE_ANON_KEY, STORAGE_BUCKET } from "./supabase-config.js";
if ("serviceWorker" in navigator && location.protocol === "https:") {
  navigator.serviceWorker.register("./sw.js", { updateViaCache: "none" }).catch(() => {});
}
(() => {
  const $ = (id) => document.getElementById(id);
  const all = (s) => Array.from(document.querySelectorAll(s));
  const { cards, art: freeArt, find } = Postcards;
  cards.push(...collection);
  const art = (c, mini = false) => (paidCard(c) ? foil(c, mini) : freeArt(c, mini));
  const esc = (t) =>
    String(t ?? "").replace(
      /[&<>"']/g,
      (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
    );
  const glyphs = {
    mail: "M2 5h20v14H2zM2 6l10 8L22 6",
    people: "M15 20v-2a6 5 0 0 0-12 0v2M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M16 4q6 3 0 7m1 3q5 1 4 6",
    gallery: "M5 6h16v15H5zM2 17V3h16M8 16l3-3 3 3 3-4 4 4M10 10h.2",
    pen: "M14 6l4 4m-15 11 5-1L21 7q1-1 0-2l-2-2q-1-1-2 0L4 16z",
    heart: "M12 21C-10 7 6-2 12 7c7-9 22 0 0 14Z",
    snow: "M12 2v20M3 7l18 10M3 17 21 7M9 4l3 3 3-3M9 20l3-3 3 3M4 10l3-1-1-4M18 5l-1 4 3 1M4 14l3 1-1 4M18 19l-1-4 3-1",
    bookmark: "M6 3h12v18l-6-4-6 4Z",
    down: "M6 9l6 6 6-6",
    next: "M4 12h16M13 5l7 7-7 7",
    prev: "M20 12H4m7-7-7 7 7 7",
    close: "M6 6l12 12M6 18 18 6",
    star: "M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z",
    play: "M7 4v16l13-8z",
    pause: "M9 5v14m6-14v14",
    refresh: "M21 5v6h-6m6 0a9 9 0 1 0-2 7",
    lock: "M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3",
    eye: "M2 12q10-15 20 0-10 15-20 0M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
    clip: "M8 13l7-7a2 2 0 0 1 3 3L8 19a4 4 0 0 1-6-6L12 3a6 6 0 0 1 9 9L11 22",
    send: "M2 10L22 2l-8 20-3-9-9-3Zm9 3L22 2",
    reply: "M3 10l8-7v5q9 0 10 12-4-7-10-6v5Z",
    trash: "M4 6h16M9 6V3h6v3m-9 0 1 15h10l1-15M10 10v7m4-7v7",
    settings:
      "M3 7h3m5 0h10M3 17h10m5 0h3M11 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0M18 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0",
  };
  const icon = (k) =>
    `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="${glyphs[k]}"/></svg>`;
  const btn = (a, t, i = "", cls = "secondary", id = "") =>
    `<button type="button" class="${cls}" data-action="${a}" data-id="${esc(id)}" ${cls.startsWith("round") ? `aria-label="${esc(t)}" title="${esc(t)}"` : ""}>${i ? icon(i) : ""}${cls.startsWith("round") ? "" : esc(t)}</button>`;
  const read = (k, f = null) => {
    try {
      return JSON.parse(localStorage.getItem(k)) ?? f;
    } catch {
      return f;
    }
  };
  const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));
  const configKey = "lovemail_supabase_config_v1",
    demoKey = "love_demo_mail_v2";
  const site = { url: SUPABASE_URL, anonKey: SUPABASE_ANON_KEY, bucket: STORAGE_BUCKET };
  const preferences = read(configKey);
  const cfg = preferences?.url && preferences.anonKey && preferences.url !== site.url ? preferences : site;
  const demo =
    !cfg.url ||
    !cfg.anonKey ||
    new URLSearchParams(location.search).get("demo") === "1" ||
    read("love_local", false);
  const demos = [
    { id: "anya", email: "anya@example.test", display_name: "Аня" },
    { id: "max", email: "max@example.test", display_name: "Макс" },
  ];
  let user = null,
    client = null,
    channel = null,
    page = "gallery",
    category = "all",
    folder = "inbox",
    contacts = [],
    letters = [],
    saved = [],
    compose = null;
  let paused = read("love_pause", matchMedia("(prefers-reduced-motion: reduce)").matches);
  let generation = 0,
    refreshNo = 0,
    toastTimer,
    writing = false,
    activeLetter = null,
    checkTimer;
  const key = (name) => "love_" + (user?.id || "guest") + "_" + name;
  const uuid = () => crypto.randomUUID();
  const other = () => demos.find((d) => d.id !== user.id);
  const date = (v) =>
    v
      ? new Date(v).toLocaleString("ru-RU", {
          day: "numeric",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        })
      : "";
  let letterIndex = new Map(),
    names = new Map();
  const byId = (id) => letterIndex.get(id);
  const mine = (l) => l.user_id === user.id;
  const received = (l) => l.recipient_id === user.id;
  const unread = (l) => received(l) && !l.opened_at;
  const fav = (l) => (mine(l) ? l.favorite : read(key("favorites"), []).includes(l.id));
  const label = (l) => (mine(l) ? l.recipient_email || l.to_name : l.sender_email || l.from_name);
  const who = (email) => names.get(email) || email || "Адрес не указан";
  const status = (l) =>
    l.opened_at ? "Прочитано" : mine(l) ? (l.recipient_id ? "Отправлено" : "Без получателя") : "Новое";
  // Private paths only. Never persist signed URLs in drafts or letters.
  const storedPhoto = (p) => ({ path: p.path, name: p.name });
  function photoTag(p, i) {
    const src = p.file instanceof File && p.url.startsWith("blob:") ? `src="${esc(p.url)}"` : "";
    return `<img data-photo="${i}" ${src} alt="Фото ${i + 1}">`;
  }
  const photoBlobs = new Map();
  function releaseDetached() {
    for (const [el, url] of photoBlobs) {
      if (el.isConnected) continue;
      URL.revokeObjectURL(url);
      photoBlobs.delete(el);
    }
  }
  const photoObserver = new MutationObserver(() => {
    releaseDetached();
    if (!photoBlobs.size) photoObserver.disconnect();
  });

  // Download with the active user's session. No sharable Storage URLs in the document.
  async function loadPhotos(photos = [], container = $("sheet")) {
    if (!client || !photos.length) return;
    const g = generation;
    const targets = container.querySelectorAll("img[data-photo]:not([src])");
    for (const img of targets) {
      if (g !== generation || !img.isConnected) return;
      const p = photos[img.dataset.photo];
      if (!p?.path || !/^[\w-]+\/[\w.-]+$/.test(p.path)) continue;
      try {
        const bucket = p.unlock ? sealedBucket : cfg.bucket;
        if (!bucket) throw Error();
        const { data, error } = await client.storage.from(bucket).download(p.path, {}, { cache: "no-store" });
        if (error || !data || data.size > 5242908) throw Error();
        const blob = p.unlock ? await p.unlock(data) : data;
        if (!/^image\/(png|webp|gif|jpeg)$/.test(blob.type)) throw Error();
        if (g !== generation || !img.isConnected) continue;
        const url = URL.createObjectURL(blob);
        if (!photoBlobs.size) photoObserver.observe(document.body, { childList: true, subtree: true });
        photoBlobs.set(img, url);
        img.src = url;
      } catch {
        img.alt = "Фото недоступно";
      }
    }
  }

  const authMsg = (e) =>
    ({
      "Invalid login credentials": "Неверный адрес или пароль.",
      "Signups not allowed for otp": "Для первого входа создайте аккаунт.",
      "Email rate limit exceeded": "Попробуйте позже или войдите с паролем.",
      "Email not confirmed": "Сначала подтвердите адрес почты.",
      "Failed to fetch": "Нет связи с сервером. Проверьте подключение.",
    })[e.message] || e.message;
  function notify(t) {
    const el = $("modal").open ? $("dialogNotice") : $("toast");
    el.hidden = false;
    el.textContent = t;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (el.hidden = true), 4700);
  }
  function warn(t = "") {
    $("warning").hidden = !t;
    $("warning").textContent = t;
  }
  const viewer = $("viewer");
  const enlarged = viewer.querySelector("img");
  viewer.onclick = () => viewer.close();
  viewer.onclose = () => enlarged.removeAttribute("src");
  function showPhoto(img) {
    if (!img?.naturalWidth) return notify("Фото ещё не загружено.");
    enlarged.src = img.src;
    viewer.showModal();
  }
  function close() {
    if (viewer.open) viewer.close();
    if (!user) afterLogin = null;
    if ($("modal").open) $("modal").close();
    $("sheet").replaceChildren();
    activeLetter = null;
  }
  function modal(title, content, mode = "", animate = false) {
    activeLetter = null;
    $("toast").hidden = true;
    $("toast").textContent = "";
    $("modal").className = mode;
    $("sheet").innerHTML =
      `<div class="cap row"><h2 id="modalHeading">${esc(title)}</h2><div class="inline">${animate ? '<button class="plain" data-action="motion"></button>' : ""}${btn("close", "Закрыть", "close", "round")}</div></div><div class="alert" id="dialogNotice" role="status" hidden></div>${content}`;
    if (!$("modal").open) $("modal").showModal();
    $("modal").scrollTop = 0;
    motion();
  }
  function motion() {
    document.body.classList.toggle("paused", paused);
    all('[data-action="motion"]').forEach((b) => {
      const t = paused ? "Включить анимацию" : "Пауза анимации";
      b.innerHTML = icon(paused ? "play" : "pause") + "<span>" + t + "</span>";
      b.title = t;
      b.setAttribute("aria-label", t);
    });
  }
  function selected(selector, field, v) {
    all(selector).forEach((b) => {
      const on = b.dataset[field] === v;
      b.classList.toggle("active", on);
      b.setAttribute("aria-pressed", on);
    });
  }
  function show(next) {
    close();
    if (page === "editor" && next !== "editor") {
      releasePhotos();
      $("live").replaceChildren();
      $("picked").replaceChildren();
      $("chooser").replaceChildren();
      $("compose").reset();
      $("quoted").textContent = "";
      compose = null;
    }
    page = next;
    all("main>section").forEach((s) => (s.hidden = s.id !== page));
    selected("nav button", "page", page);
    observer.disconnect();
    if (page === "gallery") gallery();
    else if ($("grid").childElementCount) {
      $("grid").replaceChildren();
    }
    if (page === "mail") renderMail();
    else $("letters").replaceChildren();
    if (page === "people") renderPeople();
    window.scrollTo(0, 0);
  }
  // Build complex SVG scenes only as they approach the viewport.
  const previews = new WeakMap();
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const el = entry.target;
        el.classList.toggle("still", !entry.isIntersecting);
        if (!entry.isIntersecting || !el.isConnected) continue;
        if (previews.has(el)) {
          observer.unobserve(el);
          loadPhotos([previews.get(el)], el);
          previews.delete(el);
          continue;
        }
        if (!el.dataset.scene) continue;
        const card = find(el.dataset.scene);
        if (card) el.innerHTML = art(card, el.classList.contains("thumb"));
        delete el.dataset.scene;
        if (el.classList.contains("thumb")) observer.unobserve(el);
      }
    },
    { rootMargin: "160px 0px" },
  );
  const watchScenes = (root) => root.querySelectorAll("[data-scene]").forEach((el) => observer.observe(el));
  let owned = new Set();

  const locked = (c) => paidCard(c) && !owned.has(c.id);
  const purchase = () => find(new URLSearchParams(location.search).get("purchase"));
  const shopAvailable = () => !demo && !!client && cfg.url === site.url;
  async function loadOwned() {
    if (!user || demo) return;
    const g = generation;
    try {
      const { data, error } = await client.rpc("lm_my_cards");
      if (g !== generation || error) return;
      owned = new Set(data);
      if (page === "gallery") {
        for (const tag of all(".price")) {
          const id = tag.closest("button").dataset.id;
          tag.textContent = "4K · " + (owned.has(id) ? "Куплено" : "99 ₽");
        }
      }
      const panel = $("payment");
      if (panel && !panel.dataset.busy && owned.has(panel.dataset.id)) look(panel.dataset.id);
    } catch {
      /* Older projects support the free collection only. */
    }
  }
  async function paymentPanel(c) {
    const panel = $("payment");
    if (!panel) return;
    if (!shopAvailable()) {
      panel.textContent = "Предпросмотр · Покупки доступны только в основной почте LoveMail.";
      return;
    }
    const { mode } = await requestPayment(client, "status", c.id).catch(() => ({ mode: "offline" }));
    if (!panel.isConnected) return;
    if (!["test", "live"].includes(mode)) {
      panel.textContent =
        mode === "offline"
          ? "Предпросмотр · Магазин временно недоступен."
          : "Предпросмотр · Продажи пока не открыты.";
      return;
    }
    panel.dataset.mode = mode;
    panel.innerHTML =
      (mode === "test" ? "<small>Тест магазина. Деньги не списываются, доступ не выдаётся.</small>" : "") +
      (user
        ? btn("buy", mode === "test" ? "Тест оплаты" : "Купить за 99 ₽", "star", "primary", c.id) +
          btn("verify", "Проверить оплату", "", "plain", c.id)
        : btn("choose", "Войти для покупки", "star", "primary", c.id));
  }
  async function checkout(id, buy = false) {
    const panel = $("payment");
    if (!panel || panel.dataset.busy || !user || !shopAvailable()) return;
    if (buy && page === "editor") {
      if (
        compose.photos.some((p) => p.file) &&
        !confirm("При переходе на оплату фото придётся прикрепить заново. Продолжить?")
      )
        return;
      await saveDraft();
      if (!panel.isConnected) return;
      if ($("draftState").textContent.startsWith("Не удалось"))
        return notify("Не удалось сохранить черновик.");
    }
    panel.dataset.busy = "1";
    panel.querySelectorAll("button").forEach((b) => (b.disabled = true));
    try {
      const result = await requestPayment(client, buy ? "buy" : "check", id, panel.dataset.mode);
      if (!panel.isConnected) return;
      if (buy && result.url && new URL(result.url).protocol === "https:") {
        location.assign(result.url);
        return;
      }
      if (result.status === "paid") {
        await loadOwned();
        if (!panel.isConnected) return;
        if (owned.has(id)) {
          look(id);
          notify("Покупка подтверждена. Отправляйте открытку сколько угодно раз.");
          return;
        }
      }
      notify(
        {
          absent: "Заказ не найден. Проверьте, с какого аккаунта вы оплатили.",
          tested: "Тестовый платёж прошёл. Доступ откроется только после настоящей покупки.",
          canceled: "Платёж отменён.",
          refunded: "Оплата возвращена.",
        }[result.status] || "Оплата пока не подтверждена. Проверьте ещё раз через минуту.",
      );
    } finally {
      delete panel.dataset.busy;
      panel.querySelectorAll("button").forEach((b) => (b.disabled = false));
    }
  }
  function returnToCard(c) {
    category = "premium";
    show("gallery");
    look(c.id);
  }
  async function restorePurchases() {
    const c = purchase(),
      g = generation;
    if (paidCard(c)) {
      history.replaceState(null, "", mailReturn());
      returnToCard(c);
      notify("Проверяем оплату…");
      await checkout(c.id).catch((e) => {
        if (g === generation) notify(e.message);
      });
    }
    if (g === generation) await loadOwned();
  }

  const catalog = () =>
    cards.filter(
      (c) => category === "all" || category === c.type || (category === "saved" && saved.includes(c.id)),
    );
  function gallery() {
    observer.disconnect();
    $("collection").hidden = category !== "premium";
    selected("[data-type]", "type", category);
    $("grid").innerHTML =
      catalog()
        .map(
          (c) => `<article class="tile">
 <button class="cover" data-action="look" data-id="${c.id}"><span class="paper"><span class="scene" data-scene="${c.id}"></span>${paidCard(c) ? `<span class="price">4K · ${locked(c) ? "99 ₽" : "Куплено"}</span>` : ""}</span><span class="caption">${c.name}${icon("next")}</span></button>
 ${btn("bookmark", saved.includes(c.id) ? "Убрать из сохранённых" : "Сохранить открытку", "bookmark", "round" + (saved.includes(c.id) ? " chosen" : ""), c.id)}</article>`,
        )
        .join("") ||
      empty(
        "Здесь будут ваши открытки",
        "Нажмите на закладку в углу понравившейся открытки.",
        btn("all", "Все открытки"),
      );
    watchScenes($("grid"));
  }
  function look(id) {
    const list = page === "editor" ? collection : catalog(),
      c = find(id),
      i = list.indexOf(c),
      n = list.length;
    const arrow = (step) =>
      n > 1
        ? btn(
            "look",
            step > 0 ? "Следующая открытка" : "Предыдущая открытка",
            step > 0 ? "next" : "prev",
            "round",
            list[(i + step + n) % n].id,
          )
        : "";
    const note = paidCard(c)
      ? `<div class="edition">${locked(c) ? "4K · 99 ₽ за открытку" : "4K · Куплено"}<small>Безлимитная отправка с вашего аккаунта. Получатель смотрит бесплатно.</small></div>`
      : "";
    const action = locked(c)
      ? `<div id="payment" role="status" data-id="${c.id}">Проверяем доступность…</div>`
      : btn("choose", page === "editor" ? "Выбрать" : "Написать", "pen", "primary", id);
    modal(
      c.name,
      `<div class="message"><div class="paper">${art(c)}</div>${note}<div class="lettertext">${esc(c.message)}</div></div><div class="dialogActions">${arrow(-1)}${action}${arrow(1)}</div>`,
      "",
      true,
    );
    if (locked(c)) paymentPanel(c);
    else showOriginal(client, $("sheet"), c);
  }
  function empty(title, details, action = "") {
    return `<div class="empty"><h3>${title}</h3>${details}<br>${action}</div>`;
  }
  function renderPeople() {
    const q = $("find").value.toLowerCase().trim();
    $("directory").textContent = demo
      ? "Два тестовых профиля. Письма остаются в этом браузере."
      : "Здесь только ваши собеседники. Чтобы написать впервые, введите полный адрес почты.";
    $("addresses").innerHTML = contacts
      .map((c) => `<option value="${esc(c.email)}">${esc(c.display_name)}</option>`)
      .join("");
    $("contacts").innerHTML =
      contacts
        .filter((c) => (c.display_name + " " + c.email).toLowerCase().includes(q))
        .map(
          (c) =>
            `<div class="entry"><span class="avatar">${esc(who(c.email)[0].toUpperCase())}</span><div class="summary"><b>${esc(who(c.email))}${c.id === user?.id ? " · Вы" : ""}</b><small>${esc(c.email)}</small></div>${btn("to", "Написать", "pen", "secondary", c.email)}</div>`,
        )
        .join("") ||
      empty(
        "Нет совпадений",
        "Новый адрес можно проверить при написании письма.",
        btn("to", "Написать", "pen", "primary", q.includes("@") ? q : ""),
      );
  }
  let draftStore = null,
    showSnippets = false,
    lastSave = Promise.resolve();
  const demosInMemory = new Map();
  const drafts = () =>
    demo ? demosInMemory.get(user.id) || read(key("drafts"), []) : draftStore?.list() || [];
  function updateSnippets() {
    $("snippets").setAttribute("aria-pressed", String(showSnippets));
    $("snippets").innerHTML =
      icon(showSnippets ? "eye" : "lock") + (showSnippets ? "Скрыть текст" : "Показать текст");
  }
  function brief(l, draft, incoming, address) {
    const protectedMessage = isSealed(l) || l.sealed;
    const visible = showSnippets && !protectedMessage;
    const c = !protectedMessage && find(l.card_id);
    const photo = !protectedMessage && !c && l.photos?.[0]?.path;
    const person = who(address);
    const display = showSnippets ? person : person.replace(/^(.).*@.*$/, "$1•••");
    const title = visible
      ? l.subject || "Без темы"
      : protectedMessage
        ? "Письмо с паролем"
        : draft
          ? "Черновик"
          : unread(l)
            ? "Новое письмо"
            : "Письмо";
    return `${c ? `<span class="thumb" data-scene="${c.id}"></span>` : `<span class="thumb">${photo ? photoTag(l.photos[0], 0) : ""}${icon(protectedMessage ? "lock" : "mail")}</span>`}
    <span class="summary"><small>${incoming ? "От" : "Кому"} · ${esc(display)}</small><b>${esc(title)}</b>
    ${visible ? `<small>${esc((l.body || "").slice(0, 150))}</small>` : ""}<small class="mobileStatus">${date(l.created_at)} · ${draft ? "Черновик" : status(l)}</small></span>`;
  }
  function renderMail() {
    if (!user) return;
    const count = letters.filter(unread).length;
    $("badge").hidden = !count;
    $("badge").textContent = count;
    selected("[data-folder]", "folder", folder);
    if (page !== "mail") return;
    $("demoHint").hidden = !demo;
    if (demo)
      $("demoHint").innerHTML =
        `Демо · ${user.display_name}. Письма только в этом браузере. ${btn("switch", "Перейти в профиль «" + other().display_name + "»", "", "link")}`;
    const q = $("search").value.trim().toLowerCase();
    const draft = folder === "drafts";
    const rows = draft ? drafts() : letters.filter({ inbox: received, sent: mine, unread, fav }[folder]);
    const filtered = !q
      ? rows
      : rows.filter((l) =>
          [
            !isSealed(l) && !l.sealed ? l.subject : "",
            !isSealed(l) && !l.sealed ? l.body : "",
            l.sender_email,
            l.recipient_email,
            who(l.sender_email),
            who(l.recipient_email),
            find(l.card_id)?.name,
          ]
            .join(" ")
            .toLowerCase()
            .includes(q),
        );
    observer.disconnect();
    $("letters").innerHTML =
      filtered
        .map((l) => {
          const incoming = !draft && received(l) && (!mine(l) || folder !== "sent");
          const address = incoming ? l.sender_email || l.from_name : l.recipient_email || l.to_name;
          return `<article class="entry ${!draft && unread(l) ? "unread" : ""}">
 <button data-action="${draft ? "resume" : "read"}" data-id="${esc(l.id)}">
 ${brief(l, draft, incoming, address)}
 <time>${date(l.created_at)}<br>${draft ? "Черновик" : status(l)}</time></button>
 ${draft ? btn("discard", "Удалить черновик", "trash", "round", l.id) : btn("fav", fav(l) ? "Убрать из избранного" : "В избранное", "star", "round" + (fav(l) ? " chosen" : ""), l.id)}</article>`;
        })
        .join("") ||
      empty(
        q
          ? "Писем не найдено"
          : {
              unread: "Всё прочитано",
              inbox: "Новых писем пока нет",
              sent: "Отправленных писем пока нет",
              drafts: "Нет черновиков",
              fav: "Нет избранных писем",
            }[folder],
        q ? "Попробуйте другое слово." : folder === "fav" ? "Добавляйте письма с помощью звёздочки." : "",
        q ? btn("clear", "Очистить поиск") : btn("write", "Написать письмо", "pen", "primary"),
      );
    $("letters").querySelectorAll(".entry").forEach((row, i) => {
      const img = row.querySelector(".thumb img[data-photo]");
      if (!img) return;
      img.onerror = () => img.remove();
      previews.set(img.parentElement, filtered[i].photos[0]);
      observer.observe(img.parentElement);
    });
    watchScenes($("letters"));
  }
  function message(l, signature) {
    const c = find(l.card_id);
    return `<article class="message">${c ? `<div class="paper">${art(c)}</div>` : ""}<div class="lettertext">
 <h3>${esc(l.subject || "Без темы")}</h3><div>${esc(l.body || "")}</div><section class="photos">${(l.photos || []).map((p, i) => `<button type="button" data-action="photo" data-id="${i}">${photoTag(p, i)}</button>`).join("")}</section>
 <small>${esc(signature)}</small></div></article>`;
  }
  function conversation(l) {
    const ids = new Set([l.id]);
    let parent = l;
    while (parent.reply_to && !ids.has(parent.reply_to) && byId(parent.reply_to)) {
      ids.add(parent.reply_to);
      parent = byId(parent.reply_to);
    }
    for (const item of [...letters].reverse()) if (ids.has(item.reply_to)) ids.add(item.id);
    if (ids.size < 2) return "";
    return `<details class="thread"><summary>Переписка · ${ids.size}</summary>${letters
      .filter((item) => ids.has(item.id))
      .reverse()
      .map(
        (t) =>
          `<button class="${t.id === l.id ? "current" : ""}" data-action="read" data-id="${esc(t.id)}"><small>${esc(mine(t) ? "Вы" : who(t.sender_email))} · ${date(t.created_at)} ${unread(t) ? "· Новое" : ""}</small>${esc(isSealed(t) ? "Письмо с паролем" : showSnippets ? t.subject : "Письмо")}</button>`,
      )
      .join("")}</details>`;
  }
  function protectSend() {
    modal(
      "Письмо с паролем",
      `<form class="stack" id="protect" autocomplete="off">
    <p>Получатель · <b>${esc($("to").value)}</b></p>
    <p>Тема, текст и фотографии шифруются на этом устройстве. Адреса, дата и выбранная открытка остаются видимыми сервису.</p>
    <label for="phrase">Отдельный пароль · от 12 символов</label>
    <input id="phrase" type="password" required minlength="12" maxlength="160" autocomplete="new-password" spellcheck="false">
    <div class="row">${btn("generate", "Придумать пароль", "", "link")}${btn("revealPhrase", "Показать", "eye", "link")}</div>
    <label for="confirmPhrase">Повторите пароль</label>
    <input id="confirmPhrase" type="password" required minlength="12" maxlength="160" autocomplete="new-password" spellcheck="false">
    <p class="secretNote">Передайте пароль лично или в другом мессенджере. Сохраните его для себя. Восстановить пароль или изменить отправленное письмо нельзя.</p>
    <button class="primary" type="submit">${icon("lock")}Зашифровать и отправить</button>
    ${btn("close", "К письму", "", "link")}</form>`,
    );
    $("protect").onsubmit = (e) => {
      e.preventDefault();
      const phrase = $("phrase").value;
      if (phrase.trim().length < 12)
        return notify("Придумайте длинный пароль или нажмите «Придумать пароль».");
      if (phrase !== $("confirmPhrase").value) return notify("Пароли не совпадают.");
      close();
      send(e, phrase);
    };
  }
  function promptUnlock(letter) {
    modal(
      "Письмо с паролем",
      `<form id="unlock" class="stack" autocomplete="off">
      <p>${mine(letter) ? "Кому" : "От кого"} · ${esc(label(letter))}</p>
      <p>Введите пароль к этому письму. Он известен только тем, кому его передали.</p>
      <div class="row"><label for="phrase">Пароль письма</label>${btn("revealPhrase", "Показать", "eye", "link")}</div>
      <input id="phrase" required type="password" autocomplete="off" maxlength="160" spellcheck="false">
      <button class="primary" type="submit">${icon("lock")}Открыть письмо</button>
      ${mine(letter) ? btn("delete", "Удалить письмо", "trash", "link", letter.id) : ""}</form>`,
    );
    const form = $("unlock");
    $("phrase").focus();
    form.onsubmit = async (e) => {
      e.preventDefault();
      const submit = form.querySelector("[type=submit]");
      if (submit.disabled) return;
      submit.disabled = true;
      submit.textContent = "Открываем…";
      try {
        const clear = await unsealLetter(letter, $("phrase").value);
        if (!form.isConnected) return;
        if (byId(letter.id)?.body !== letter.body) {
          close();
          notify("Письмо больше недоступно.");
          return;
        }
        await openLetter(letter.id, true, clear);
      } catch {
        if (!form.isConnected) return;
        notify("Неверный пароль или письмо повреждено.");
        $("phrase").select();
        submit.disabled = false;
        submit.textContent = "Открыть письмо";
      }
    };
  }
  async function openLetter(id, mark = true, clear = null) {
    const row = byId(id);
    if (isSealed(row) && !clear) return promptUnlock(row);
    const l = clear || row;
    if (!l) {
      close();
      notify("Письмо недоступно");
      return;
    }
    const sent = mine(l),
      isNew = unread(l);
    const next = letters.find((t) => unread(t) && t.id !== id);
    modal(
      sent ? "Отправленное письмо" : "Входящее письмо",
      `<p>${sent ? "Кому" : "От кого"} · <b>${esc(label(l))}</b><br>${date(l.created_at)} · <span id="receipt">${status(l)} ${l.opened_at ? date(l.opened_at) : ""}</span></p>
 ${message(l, sent ? "От вас" : who(l.sender_email))}${conversation(l)}
 ${next && !sent ? btn("read", "Следующее непрочитанное", "next", "link nextUnread", next.id) : ""}
 <div class="dialogActions">${btn("fav", fav(l) ? "Убрать из избранного" : "В избранное", "star", "round" + (fav(l) ? " chosen" : ""), id)}
 ${sent ? (clear ? "" : btn("edit", "Изменить", "pen", "round", id)) + btn("delete", "Удалить", "trash", "round", id) : ""}
 ${btn("reply", sent ? "Написать ещё" : "Ответить", "reply", "primary", id)}</div>`,
      "reader",
      true,
    );
    activeLetter = id;
    if (clear) $("sheet").querySelector(".message").classList.add("unlocked");
    showOriginal(client, $("sheet"), find(l.card_id));
    loadPhotos(l.photos);
    if (isNew && !paused) $("sheet").querySelector(".message").classList.add("unseal");
    if (isNew && mark) {
      const g = generation;
      try {
        let time;
        if (demo) {
          const db = demoRows(),
            record = db.find((r) => r.id === id);
          if (!record) throw Error();
          time = record.opened_at || new Date().toISOString();
          record.opened_at = time;
          write(demoKey, db);
        } else if (l.legacy) {
          time = new Date().toISOString();
          write(localReceipt(l), time);
        } else {
          const { data, error } = await client.rpc("lovemail_open", { letter_id: id });
          if (error || !data) throw error || Error();
          time = data;
        }
        if (g !== generation) return;
        if (byId(id)) byId(id).opened_at = time;
        if (activeLetter === id) $("receipt").textContent = "Прочитано " + date(time);
        renderMail();
      } catch {
        if (activeLetter === id)
          $("receipt").textContent = "Прочтение не сохранено. Откройте письмо при подключении к сети.";
      }
    }
  }
  async function favorite(id) {
    const l = byId(id);
    if (!l) return;
    if (mine(l)) {
      if (demo) {
        const db = demoRows();
        db.find((r) => r.id === id).favorite = !l.favorite;
        write(demoKey, db);
      } else {
        const { error } = await client
          .from("letters")
          .update({ favorite: !l.favorite })
          .eq("id", id)
          .select("id")
          .single();
        if (error) throw error;
      }
      l.favorite = !l.favorite;
    } else {
      const list = read(key("favorites"), []);
      write(key("favorites"), fav(l) ? list.filter((v) => v !== id) : [...list, id]);
    }
    renderMail();
    if (activeLetter === id) {
      const b = $("sheet").querySelector('[data-action="fav"]');
      b.classList.toggle("chosen", fav(l));
      b.title = fav(l) ? "Убрать из избранного" : "В избранное";
      b.setAttribute("aria-label", b.title);
    }
  }
  async function removeLetter(id) {
    const l = byId(id);
    if (!l || !mine(l) || !confirm("Удалить письмо у обоих участников?")) return;
    if (demo)
      write(
        demoKey,
        demoRows().filter((r) => r.id !== id),
      );
    else {
      const { error } = await client.from("letters").delete().eq("id", id).select("id").single();
      if (error) throw error;
      const paths = (l.photos || []).map((p) => p.path).filter((p) => p?.startsWith(user.id + "/"));
      const bucket = isSealed(l) ? sealedBucket : cfg.bucket;
      if (bucket && paths.length)
        await client.storage
          .from(bucket)
          .remove(paths)
          .catch(() => {});
    }
    close();
    await refresh();
    notify("Письмо удалено");
  }
  function releasePhotos() {
    compose?.photos.forEach((p) => {
      if (p.file) URL.revokeObjectURL(p.url);
    });
  }
  function quickContacts() {
    $("quick").innerHTML = contacts
      .filter((c) => c.id !== user.id)
      .slice(0, 4)
      .map((c) => btn("recipient", who(c.email), "", "link", c.email))
      .join("");
  }
  function openEditor({ card, reply, edit, to, draft } = {}) {
    if (!draft && (reply || edit)) {
      const savedDraft = drafts().find((d) =>
        edit ? d.editId === edit.id : !d.editId && d.reply_to === reply.id,
      );
      if (savedDraft && confirm("Есть сохранённый черновик. Продолжить с ним?")) draft = savedDraft;
    }
    const parent = reply || edit;
    let design = find(draft ? draft.card_id : (parent?.card_id ?? card?.id));
    if (locked(design)) design = undefined;
    const previous = page === "editor" ? compose.previous : page;
    releasePhotos();
    $("live").dataset.art = "";
    const partnerId = reply ? (mine(reply) ? reply.recipient_id : reply.user_id) : edit?.recipient_id || null;
    const target =
      draft?.recipient_email ??
      (parent ? contacts.find((c) => c.id === partnerId)?.email || label(parent) : to || "");
    const subject = reply
      ? ("Re: " + (reply.subject || "Письмо").replace(/^(re:\s*)+/i, "")).slice(0, 140)
      : edit?.subject || design?.title || "Письмо тебе";
    compose = {
      previous,
      id: draft?.id || uuid(),
      editId: draft?.editId || edit?.id || null,
      reply_to: draft ? draft.reply_to : reply?.id || edit?.reply_to || null,
      card: design,
      photos: [...(draft?.photos || edit?.photos || [])],
      expected: draft ? draft.expected : partnerId,
    };
    show("editor");
    $("compose").reset();
    $("editorTitle").textContent = compose.editId
      ? "Изменить письмо"
      : compose.reply_to
        ? "Ответ на письмо"
        : "Новое письмо";
    $("to").value = target;
    $("to").readOnly = !!compose.expected;
    $("quick").hidden = !!compose.expected;
    $("sealOption").hidden = !!compose.editId;
    $("sealed").checked = !compose.editId && !!(draft?.sealed ?? isSealed(reply));
    updateProtection();
    $("subject").value = draft?.subject ?? subject;
    $("body").value = draft?.body ?? edit?.body ?? (card?.message || "");
    $("error").textContent = $("draftState").textContent = "";
    $("demoSend").hidden = !demo;
    $("demoSend").textContent = demo
      ? "Демо · Отправка только между тестовыми профилями на этом устройстве."
      : "";
    quickContacts();
    const orig = byId(compose.reply_to);
    $("quoted").hidden = !orig;
    $("quoted").textContent = isSealed(orig)
      ? "Ответ на письмо с паролем"
      : orig
        ? "В ответ на «" + orig.subject + "» · " + (orig.body || "").slice(0, 125)
        : "";
    $("files").hidden = demo || !cfg?.bucket;
    if (draft?.missingFiles)
      $("error").textContent = "Прикрепите фотографии заново. В черновике остался текст.";
    designs();
    picked();
    previewText();
    checkRecipient();
    if (!draft && card) saveDraft();
    updateProtection();
    if (reply) $("body").focus({ preventScroll: true });
  }
  function designs() {
    const current = compose.card;
    selected("[data-design]", "design", current?.type || "plain");
    $("sample").hidden = !current;
    $("chooser").innerHTML = cards
      .filter((c) => c.type === current?.type)
      .map(
        (c) =>
          `<button type="button" class="still ${c === current ? "active" : ""}" aria-pressed="${c === current}" title="${c.name}" data-action="pick" data-id="${c.id}">${art(c)}</button>`,
      )
      .join("");
  }
  function pick(c) {
    if (locked(c)) return look(c.id);
    const old = compose.card;
    if (
      !compose.reply_to &&
      ((!old && $("subject").value === "Письмо тебе") || (old && $("subject").value === old.title))
    )
      $("subject").value = c?.title || "Письмо тебе";
    if (old && $("body").value === old.message) $("body").value = c?.message || old.message;
    compose.card = c;
    designs();
    previewText();
    saveDraft();
  }
  function picked() {
    $("picked").innerHTML = compose.photos
      .map(
        (p, i) =>
          `<button type="button" data-action="unpick" data-id="${i}">${photoTag(p, i)}${esc(p.name || "Фото")} ×</button>`,
      )
      .join("");
    loadPhotos(compose.photos, $("picked"));
  }
  function snapshot() {
    return {
      id: compose.id,
      editId: compose.editId,
      sealed: $("sealed").checked,
      reply_to: compose.reply_to,
      expected: compose.expected,
      card_id: compose.card?.id || null,
      recipient_email: $("to").value.trim().toLowerCase(),
      subject: $("subject").value,
      body: $("body").value,
      photos: compose.photos,
      created_at: new Date().toISOString(),
    };
  }
  function saveDraft() {
    if (!compose || writing) return lastSave.catch(() => {});
    const d = snapshot(),
      current = compose;
    d.photos = d.photos.filter((p) => !p.file).map(storedPhoto);
    d.missingFiles = d.photos.length !== compose.photos.length;
    if (demo) {
      const updated = [d, ...drafts().filter((r) => r.id !== d.id)];
      demosInMemory.set(user.id, updated);
      write(
        key("drafts"),
        updated.filter((r) => !r.sealed),
      );
      $("draftState").textContent = d.sealed ? "Демо · до перезагрузки" : "Черновик в демо";
      return;
    }
    const save = draftStore.save(d);
    const report = (msg) => {
      if (current === compose && save === lastSave) $("draftState").textContent = msg;
    };
    lastSave = save;
    save.then(
      () => report("Черновик зашифрован на устройстве"),
      () => report("Не удалось сохранить черновик. Оставьте вкладку открытой."),
    );
    return save.catch(() => {});
  }
  function dropDraft(id) {
    if (!demo) return draftStore.discard(id);
    const updated = drafts().filter((r) => r.id !== id);
    demosInMemory.set(user.id, updated);
    write(
      key("drafts"),
      updated.filter((r) => !r.sealed),
    );
  }
  function updateProtection() {
    $("sealDetails").hidden = !$("sealed").checked;
    $("sealOption").classList.toggle("chosen", $("sealed").checked);
    $("send").innerHTML =
      icon($("sealed").checked ? "lock" : "send") +
      (compose?.editId ? "Сохранить" : $("sealed").checked ? "С паролем" : "Отправить");
  }
  function previewText() {
    $("length").textContent = $("body").value.length + " / 30 000";
    const panel = $("live");
    if (panel.querySelector("h3") && panel.dataset.art === (compose.card?.id || "plain")) {
      panel.querySelector("h3").textContent = $("subject").value || "Без темы";
      panel.querySelector(".lettertext div").textContent = $("body").value;
    } else {
      panel.innerHTML = message(snapshot(), who(user.email));
      panel.dataset.art = compose.card?.id || "plain";
      loadPhotos(compose.photos, panel);
      showOriginal(client, panel, compose.card);
    }
  }
  function preview() {
    modal(
      "Предпросмотр",
      `<p>Кому · ${esc($("to").value || "Адрес пока не указан")}</p>${message(snapshot(), who(user.email))}
 <div class="dialogActions">${btn("close", "К письму", "pen")}${btn("submit", compose.editId ? "Сохранить" : "Отправить", "send", "primary")}</div>`,
      "reader",
      true,
    );
    loadPhotos(compose.photos);
    showOriginal(client, $("sheet"), compose.card);
  }
  async function resolveRecipient(email) {
    let id;
    if (demo) id = demos.find((c) => c.email === email)?.id;
    else {
      let { error, data } = await client.rpc("lovemail_recipient", { target_email: email });
      if (error?.code === "PGRST202")
        ({ error, data } = await client.rpc("check_registered_recipient", { target_email: email }));
      if (error) throw Error("Проверьте интернет и обновите supabase_schema.sql в Supabase.");
      id = data?.[0]?.user_id;
    }
    if (!id)
      throw Error(
        demo ? "Выберите тестовый адрес ниже." : "В LoveMail нет подтверждённого аккаунта с таким адресом.",
      );
    if (compose?.expected && id !== compose.expected)
      throw Error("Для ответа нужен адрес второго участника переписки.");
    return id;
  }
  async function checkRecipient() {
    if (!compose) return;
    const email = $("to").value.trim().toLowerCase();
    $("hint").className = "";
    if (!email || !$("to").validity.valid) {
      $("hint").textContent = "";
      return;
    }
    $("hint").textContent = "Проверяем адрес…";
    const current = compose;
    try {
      await resolveRecipient(email);
      if (current === compose && email === $("to").value.trim().toLowerCase())
        $("hint").textContent = "✓ " + who(email) + " · адрес подтверждён";
    } catch (e) {
      if (current === compose && email === $("to").value.trim().toLowerCase()) {
        $("hint").textContent = e.message;
        $("hint").className = "err";
      }
    }
  }
  async function attachments(files) {
    const result = [];
    for (const p of files) {
      if (!p.file) {
        result.push(storedPhoto(p));
        continue;
      }
      if (!p.uploaded) {
        const bucket = client.storage.from(cfg.bucket);
        const path = user.id + "/" + uuid() + "." + p.file.type.split("/")[1];
        const { error } = await bucket.upload(path, p.file.slice(0, p.file.size, p.file.type), {
          cacheControl: "0",
        });
        if (error) throw Error("Не удалось загрузить фото. Проверьте права Storage.");
        p.uploaded = { path, name: "Фото " + (result.length + 1) };
      }
      result.push(p.uploaded);
    }
    return result;
  }
  // Older LoveMail projects have a JSON attachments array but no postcard columns.
  // Keep the text readable for older clients and decode both formats after migration.
  const localReceipt = (l) => key("opened_" + l.id + "_" + (l.updated_at || l.created_at));
  function decodeLetter(row) {
    const photos = Array.isArray(row.photos) ? row.photos.filter(Boolean) : [];
    const meta = photos.find((p) => p.type === "lovemail-v1");
    const legacy = !Object.hasOwn(row, "opened_at");
    return {
      ...row,
      legacy,
      photos: photos
        .filter((p) => typeof p.path === "string" && p.path.startsWith(row.user_id + "/"))
        .map(storedPhoto),
      card_id: row.card_id ?? meta?.card_id ?? null,
      reply_to: row.reply_to ?? meta?.reply_to ?? null,
      opened_at: legacy ? read(localReceipt(row)) : row.opened_at,
    };
  }
  async function storeLetter(row, draft, id) {
    const persist = (data) => {
      const table = client.from("letters");
      const query = draft.editId
        ? table.update(data).eq("id", id).eq("user_id", user.id)
        : table.insert({ ...data, id });
      return query.select("id").single();
    };
    const result = await persist(row);
    if (paidCard(find(row.card_id)) || isSealed(row)) return result;
    if (!["PGRST204", "42703"].includes(result.error?.code) || !/card_id|reply_to/.test(result.error.message))
      return result;
    const { card_id, reply_to, ...legacy } = row;
    legacy.updated_at = new Date().toISOString();
    if (card_id || draft.reply_to) {
      legacy.photos = [...row.photos, { type: "lovemail-v1", card_id, reply_to: draft.reply_to }];
    }
    return persist(legacy);
  }
  async function send(e, phrase = "") {
    e.preventDefault();
    if (writing || !user) return;
    const draft = snapshot(),
      g = generation;
    if (locked(find(draft.card_id))) {
      $("error").textContent = "Для отправки купите открытку или выберите бесплатную.";
      return;
    }
    if (!draft.body.trim() || !draft.subject.trim()) {
      $("error").textContent = "Добавьте тему и текст письма.";
      return;
    }
    if (draft.sealed && !phrase) return protectSend();
    if (draft.sealed && draft.editId) return;
    if (!draft.sealed && isSealed(draft)) {
      $("error").textContent = "Выберите другую тему письма.";
      return;
    }
    saveDraft();
    writing = true;
    const pendingUploads = [];
    let attemptedDelivery = false;
    const fields = all("#compose input,#compose button,#compose textarea");
    fields.forEach((el) => (el.disabled = true));
    $("error").textContent = "";
    $("send").textContent = draft.sealed ? "Шифруем…" : "Отправка…";
    try {
      if (!demo && !navigator.onLine) throw Error("Нет интернета. Подключитесь и повторите отправку.");
      const recipient = await resolveRecipient(draft.recipient_email);
      if (g !== generation) return;
      const photos = draft.sealed ? [] : await attachments(draft.photos);
      if (g !== generation) return;
      let row = {
        user_id: user.id,
        sender_email: user.email,
        from_name: user.email,
        recipient_id: recipient,
        recipient_email: draft.recipient_email,
        to_name: draft.recipient_email,
        subject: draft.subject.trim(),
        body: draft.body.trim(),
        card_id: draft.card_id,
        photos,
      };
      if (!draft.editId) row.reply_to = draft.reply_to;
      const id = draft.editId || draft.id;
      if (draft.sealed) {
        const { id: sealedId, ...sealed } = await sealLetter(
          { ...row, id },
          phrase,
          draft.photos,
          async (path, blob) => {
            if (g !== generation) throw Error();
            const { error } = await client.storage
              .from(sealedBucket)
              .upload(path, blob, { contentType: "application/octet-stream", cacheControl: "0" });
            if (error) throw Error("Не удалось загрузить зашифрованное фото.");
            pendingUploads.push(path);
          },
        );
        if (g !== generation || sealedId !== id) return;
        row = sealed;
      }
      if (demo) {
        const db = demoRows(),
          old = db.find((l) => l.id === id);
        if (row.reply_to && !db.some((l) => l.id === row.reply_to))
          throw Error("Исходное письмо удалено. Создайте новое письмо.");
        if (draft.editId && (!old || !mine(old))) throw Error("Исходное письмо удалено.");
        const obj = { ...old, ...row, id, created_at: old?.created_at || draft.created_at, opened_at: null };
        write(demoKey, [obj, ...db.filter((r) => r.id !== id)]);
      } else {
        attemptedDelivery = true;
        const { error } = await storeLetter(row, draft, id);
        if (error && error.code === "23505" && !draft.editId) {
          const existing = await client
            .from("letters")
            .select("*")
            .eq("id", id)
            .eq("user_id", user.id)
            .single();
          if (
            !existing.data ||
            ["recipient_id", "body", "subject", "card_id"].some(
              (k) => decodeLetter(existing.data)[k] !== row[k],
            )
          )
            throw Error("Проверьте «Отправленные». Предыдущая версия уже могла дойти.");
        } else if (error)
          throw Error(
            error.code === "PGRST204" ? "Обновите supabase_schema.sql в SQL Editor." : authMsg(error),
          );
      }
      if (g !== generation) return;
      try {
        dropDraft(draft.id);
      } catch {}
      folder = "sent";
      $("search").value = "";
      show("mail");
      await refresh(false, true);
      if (g === generation && !names.has(row.recipient_email)) directory();
      if (g === generation)
        notify(
          draft.editId
            ? "Письмо обновлено"
            : demo
              ? "Письмо в демо-почте · " + who(row.recipient_email)
              : draft.sealed
                ? "Письмо с паролем отправлено"
                : "Письмо отправлено",
        );
    } catch (e) {
      if (g === generation) $("error").textContent = e.message + " Текст остался в редакторе.";
    } finally {
      // Never remove media when the database may already have accepted the letter.
      if (!attemptedDelivery && pendingUploads.length && g === generation) {
        client.storage
          .from(sealedBucket)
          .remove(pendingUploads)
          .catch(() => {});
      }
      writing = false;
      fields.forEach((el) => (el.disabled = false));
      updateProtection();
    }
  }
  function demoRows() {
    const existing = read(demoKey);
    if (existing) return existing;
    const db = ["cats", "tree", "mail"].map((id, i) => {
      const c = find(id),
        a = demos[i === 2 ? 0 : 1],
        b = demos[i === 2 ? 1 : 0];
      return {
        id: uuid(),
        user_id: a.id,
        recipient_id: b.id,
        sender_email: a.email,
        recipient_email: b.email,
        subject: c.title,
        body: c.message,
        created_at: new Date(Date.now() - (i + 1) * 3600000).toISOString(),
        card_id: id,
        opened_at: i ? new Date(Date.now() - 1800000).toISOString() : null,
      };
    });
    write(demoKey, db);
    return db;
  }
  // Background polls check versions first. Read message content only for new or edited letters.
  async function fetchLetters(n, incremental) {
    const headersOnly = incremental && letters.length && !letters.some((l) => l.legacy);
    const rows = [];
    for (let offset = 0; ; offset += 250) {
      const { data, error } = await client
        .from("letters")
        .select(headersOnly ? "id,updated_at,opened_at,favorite" : "*")
        .order("created_at", { ascending: false })
        .order("id")
        .range(offset, offset + 249);
      if (error) throw error;
      if (n !== refreshNo) return [];
      rows.push(...data);
      if (data.length < 250) break;
    }
    if (!headersOnly) return rows.map(decodeLetter);

    const reuse = new Map(),
      missing = [];
    for (const header of rows) {
      const old = byId(header.id);
      if (old && old.updated_at === header.updated_at) {
        reuse.set(
          header.id,
          old.favorite === header.favorite && old.opened_at === header.opened_at
            ? old
            : { ...old, ...header },
        );
      } else missing.push(header.id);
    }
    for (let i = 0; i < missing.length; i += 50) {
      const { data, error } = await client
        .from("letters")
        .select("*")
        .in("id", missing.slice(i, i + 50));
      if (error) throw error;
      if (n !== refreshNo) return [];
      for (const row of data) reuse.set(row.id, decodeLetter(row));
    }
    return rows.map((h) => reuse.get(h.id)).filter(Boolean);
  }
  async function refresh(announce = false, incremental = announce) {
    if (!user) return;
    const n = ++refreshNo;
    try {
      let next = [];
      if (demo) next = demoRows();
      else {
        if (!navigator.onLine) return;
        next = await fetchLetters(n, incremental);
      }
      if (n !== refreshNo) return;
      const arrived = next.filter((l) => unread(l) && !byId(l.id));
      const changed = next.some((l) => {
        const old = byId(l.id);
        return (
          !old ||
          old.updated_at !== l.updated_at ||
          old.opened_at !== l.opened_at ||
          old.favorite !== l.favorite
        );
      });
      const opened = byId(activeLetter);
      if (!demo && !changed && letters.length === next.length && letters.length && $("warning").hidden)
        return;
      letters = demo ? next.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)) : next;
      letterIndex = new Map(letters.map((l) => [l.id, l]));
      if (arrived.length && announce && !demo) directory();
      renderMail();
      warn();
      if (activeLetter && !byId(activeLetter)) {
        close();
        notify("Письмо больше недоступно");
      }
      if (announce && arrived.length && !$("modal").open) notify("Вам пришло новое письмо");
      if (opened && activeLetter && byId(activeLetter)?.updated_at !== opened.updated_at) {
        openLetter(activeLetter);
        notify("Отправитель обновил письмо.");
      }
      if (activeLetter && byId(activeLetter)?.opened_at)
        $("receipt").textContent = "Прочитано " + date(byId(activeLetter).opened_at);
    } catch (e) {
      if (n === refreshNo)
        warn(
          "Не удалось получить письма. Проверьте сеть и выполните актуальный supabase_schema.sql. " +
            authMsg(e),
        );
    }
  }
  async function directory() {
    const g = generation;
    if (demo) contacts = demos;
    else {
      let { data, error } = await client.rpc("lovemail_users");
      if (error?.code === "PGRST202") ({ data, error } = await client.rpc("list_registered_users"));
      if (g !== generation) return;
      if (error) {
        warn("Не удалось получить контакты. " + authMsg(error));
        return;
      }
      contacts = data;
    }
    names = new Map(contacts.map((c) => [c.email, c.display_name]));
    renderPeople();
    if (compose) quickContacts();
    renderMail();
  }
  let syncTimer;
  function scheduleSync() {
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => {
      if (!document.hidden) refresh(true);
    }, 180);
  }
  function subscribe() {
    clearTimeout(syncTimer);
    if (channel) {
      client.removeChannel(channel);
      channel = null;
    }
    if (demo || !user || !navigator.onLine) return;
    channel = client
      .channel("love-" + user.id + "-" + generation)
      .on("postgres_changes", { event: "*", schema: "public", table: "letters" }, scheduleSync)
      .subscribe();
  }
  function account() {
    $("profile").innerHTML = user
      ? `<span class="avatar">${esc((user.display_name || user.email || "Я")[0].toUpperCase())}</span>${icon("down")}`
      : "Войти";
    $("profile").setAttribute("aria-label", user ? "Профиль и настройки" : "Войти в LoveMail");
    $("footerAction").textContent = demo ? "Войти в LoveMail" : user ? "Мой профиль" : "Войти";
    $("footerAction").dataset.action = demo ? "leaveDemo" : "profile";
    $("status").textContent = demo
      ? "Демо · Письма хранятся в этом браузере"
      : user
        ? navigator.onLine
          ? "Онлайн"
          : "Офлайн"
        : "Войдите для обмена письмами";
    $("offline").hidden = demo || navigator.onLine;
  }
  async function reconnectDrafts() {
    const store = draftStore;
    if (!store) return;
    const ok = await store.reconnect().catch(() => false);
    if (store !== draftStore) return;
    if (!ok) return notify("Не все черновики доступны. Проверьте подключение.");
    if (compose && $("draftState").textContent.startsWith("Не удалось")) saveDraft();
    if (page === "mail" && folder === "drafts") renderMail();
  }
  function login(u, initial = false) {
    if (u && user?.id === u.id) {
      user = u;
      account();
      return;
    }
    generation++;
    clearTimeout(checkTimer);
    $("toast").hidden = true;
    $("toast").textContent = "";
    $("hint").textContent = $("error").textContent = $("draftState").textContent = "";
    showSnippets = false;
    updateSnippets();
    draftStore = null;
    lastSave = Promise.resolve();
    owned.clear();
    refreshNo++;
    user = u;
    letters = [];
    contacts = [];
    letterIndex.clear();
    names.clear();
    folder = "inbox";
    $("badge").hidden = true;
    $("search").value = "";
    $("find").value = "";
    $("letters").replaceChildren();
    $("contacts").replaceChildren();
    $("addresses").replaceChildren();
    $("live").replaceChildren();
    $("picked").replaceChildren();
    $("quoted").textContent = "";
    $("compose").reset();
    $("quick").replaceChildren();
    category = "all";
    saved = read(key("saved"), []);
    warn();
    account();
    subscribe();
    show(initial || !user ? "gallery" : "mail");
    if (!user) {
      afterLogin = null;
      return;
    }
    if (!demo) {
      const store = localDrafts(client, user.id, cfg.url);
      draftStore = store;
      store.ready.then((ok) => {
        if (store !== draftStore) return;
        if (!ok) notify("Не все черновики доступны. Проверьте подключение.");
        if (page === "mail" && folder === "drafts") renderMail();
      });
    }
    refresh();
    directory();
    resumeAfterLogin();
    restorePurchases();
  }
  function profile() {
    if (!user) {
      auth();
      return;
    }
    modal(
      "Профиль",
      `<div class="stack"><p>${esc(user.email)}</p>${
        demo
          ? `<p>Демо-почта работает только в этом браузере. Для переписки с другими людьми подключите Supabase.</p>${btn("switch", "Перейти в профиль «" + other().display_name + "»", "people", "primary")}`
          : `<label for="name">Имя в LoveMail</label><input id="name" maxlength="60" value="${esc(user.display_name)}">${btn("name", "Сохранить имя", "pen", "primary")}${btn("logout", "Выйти")}`
      }
 ${demo ? btn("leaveDemo", "Войти в LoveMail", "mail") : btn("reset", "Открыть демо", "", "link")}
 <details><summary>Дополнительно</summary>${btn("settings", "Настройки подключения", "settings", "link")}</details></div>`,
    );
  }
  function settings() {
    modal(
      "Настройки почты",
      `<form class="stack" id="config">
 <p>Для настоящей переписки оба участника подключаются к одному проекту Supabase. Выполните в нём <a href="./supabase_schema.sql" target="_blank" rel="noopener">supabase_schema.sql</a>.</p>
 <label for="url">Project URL</label><input id="url" type="url" required placeholder="https://….supabase.co" value="${esc(cfg?.url || site?.url)}">
 <label for="publicKey">Publishable или anon key</label><input id="publicKey" required autocomplete="off" value="${esc(cfg?.anonKey || site?.anonKey)}">
 <label for="bucket">Storage Bucket для фото · необязательно</label><input id="bucket" value="${esc(cfg?.bucket || site?.bucket)}">
 <button class="primary">Проверить и подключить</button>${site.url && site.anonKey ? btn("useSite", "Использовать настройки сайта") : ""}</form>`,
    );
    $("config").onsubmit = async (e) => {
      e.preventDefault();
      const url = $("url").value.trim().replace(/\/$/, ""),
        anonKey = $("publicKey").value.trim(),
        bucket = $("bucket").value.trim();
      try {
        if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url) || !/^(sb_publishable_|eyJ)/.test(anonKey))
          throw Error("Нужны URL проекта и публичный ключ.");
        if (
          anonKey.startsWith("eyJ") &&
          JSON.parse(atob(anonKey.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).role !== "anon"
        )
          throw Error("Нужен публичный ключ anon.");
        const test = supabase.createClient(url, anonKey, {
          auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
        });
        const { error } = await test.from("letters").select("id").limit(1);
        if (error) throw error;
        localStorage.removeItem("love_local");
        write(configKey, { url, anonKey, bucket });
        location.replace(mailReturn() + "?login=1");
      } catch (e) {
        notify(authMsg(e));
      }
    };
  }
  // Remember only the requested screen while a user signs in. Do not retain passwords.
  let afterLogin = null;
  const lastAddress = "lovemail_address:" + (cfg?.url || "");
  const mailReturn = () => location.origin + location.pathname;
  function showSignIn(target) {
    afterLogin = target;
    auth();
  }
  function resumeAfterLogin() {
    const target = afterLogin;
    afterLogin = null;
    if (target?.action === "choose" && find(target.id)) actions.choose(target.id);
    else if (target?.action === "write") actions.write();
    else if (target?.dest === "people") show("people");
  }
  function auth(mode = "login", prior = $("email")?.value) {
    if (!client) {
      if (demo && site.url && site.anonKey) return actions.useSite();
      settings();
      return;
    }
    const reset = mode === "password",
      signup = mode === "signup",
      link = mode === "link";
    const title = reset
      ? "Новый пароль"
      : signup
        ? "Создать аккаунт"
        : link
          ? "Вход по ссылке"
          : "Войти в LoveMail";
    const remembered = read(lastAddress, "");
    const remember = $("remember")?.checked ?? !!remembered;
    const address = prior ?? (signup ? "" : remembered);
    const submitLabel = reset
      ? "Сохранить пароль"
      : link
        ? "Получить ссылку"
        : signup
          ? "Зарегистрироваться"
          : "Войти";
    modal(
      title,
      `<form class="stack" id="auth" autocomplete="on">
      ${link ? "<p>Введите почту своего аккаунта LoveMail. Откройте ссылку из письма на устройстве, где хотите войти.</p>" : ""}
      ${
        reset
          ? ""
          : `<label for="email">Почта</label>
      <input id="email" name="email" type="email" inputmode="email" autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="name@example.com" value="${esc(address)}" required>`
      }
      ${
        link
          ? ""
          : `<div class="row"><label for="password">${signup || reset ? "Пароль · от 6 символов" : "Пароль"}</label>${mode === "login" ? btn("forgot", "Забыли пароль?", "", "link") : ""}</div>
      <div class="passwordField"><input id="password" name="password" type="password" required ${signup || reset ? 'minlength="6"' : ""} autocomplete="${signup || reset ? "new-password" : "current-password"}">
      <button class="round" type="button" data-action="reveal" aria-label="Показать пароль" aria-pressed="false">${icon("eye")}</button></div>`
      }
      ${reset ? "" : `<label class="remember"><input id="remember" type="checkbox" ${remember ? "checked" : ""}>Запомнить почту на этом устройстве</label>`}
      <button type="submit" class="primary">${submitLabel}</button>
      ${mode === "login" ? btn("emailLink", "Войти по ссылке из письма", "mail") + btn("signup", "Создать аккаунт", "", "link") : reset ? "" : btn("login", "Войти с паролем", "", "link")}
      </form>`,
      "signin",
    );
    const form = $("auth");
    if (!reset) {
      $("remember").onchange = (e) => {
        if (!e.target.checked) {
          try {
            localStorage.removeItem(lastAddress);
          } catch {}
        }
      };
    }
    form.onsubmit = async (e) => {
      e.preventDefault();
      const email = $("email")?.value.trim();
      const password = $("password")?.value;
      const saveAddress = $("remember")?.checked;
      const submit = form.querySelector('[type="submit"]');
      if (submit.disabled) return;
      submit.disabled = true;
      submit.textContent = link ? "Отправляем…" : "Подождите…";
      try {
        const { data, error } = reset
          ? await client.auth.updateUser({ password })
          : link
            ? await client.auth.signInWithOtp({
                email,
                options: { shouldCreateUser: false, emailRedirectTo: mailReturn() },
              })
            : signup
              ? await client.auth.signUp({ email, password, options: { emailRedirectTo: mailReturn() } })
              : await client.auth.signInWithPassword({ email, password });
        if (error) throw error;
        if (!reset && saveAddress) {
          try {
            write(lastAddress, email);
          } catch {}
        }
        if (!form.isConnected) return;
        if (reset) {
          close();
          notify("Пароль сохранён");
        } else if (link) {
          modal(
            "Проверьте почту",
            `<div class="stack"><p>Если для <b>${esc(email)}</b> есть аккаунт, откройте ссылку из письма. Проверьте и папку «Спам».</p>${btn("login", "Войти с паролем", "", "primary")}</div>`,
            "signin",
          );
        } else if (signup && !data.session) {
          auth("login", email);
          notify("Подтвердите адрес по ссылке из письма.");
        }
      } catch (e) {
        if (form.isConnected) notify(authMsg(e));
      } finally {
        submit.disabled = false;
        submit.textContent = submitLabel;
      }
    };
  }

  const actions = {
    close,
    snippets() {
      showSnippets = !showSnippets;
      updateSnippets();
      renderMail();
    },
    generate() {
      $("phrase").value = generatePhrase();
      $("confirmPhrase").value = $("phrase").value;
      if ($("phrase").type === "password") actions.revealPhrase();
      $("phrase").select();
      notify("Сохраните этот пароль до отправки.");
    },
    revealPhrase() {
      const input = $("phrase");
      input.type = input.type === "password" ? "text" : "password";
      $("sheet").querySelector('[data-action="revealPhrase"]').textContent =
        input.type === "password" ? "Показать" : "Скрыть";
    },
    profile,
    settings,
    look,
    preview,
    read: openLetter,
    delete: removeLetter,
    fav: favorite,
    all() {
      category = "all";
      gallery();
    },
    motion() {
      paused = !paused;
      write("love_pause", paused);
      motion();
    },
    bookmark(id) {
      saved = saved.includes(id) ? saved.filter((k) => k !== id) : [...saved, id];
      write(key("saved"), saved);
      if (category === "saved") gallery();
      else {
        const b = $("grid").querySelector('[data-action="bookmark"][data-id="' + id + '"]');
        b.classList.toggle("chosen", saved.includes(id));
        b.title = saved.includes(id) ? "Убрать из сохранённых" : "Сохранить открытку";
        b.setAttribute("aria-label", b.title);
      }
    },
    switch() {
      write("love_profile", other().id);
      login(other());
    },
    async refresh() {
      await Promise.all([refresh(), directory(), loadOwned(), reconnectDrafts()]);
      subscribe();
    },
    clear() {
      $("search").value = "";
      renderMail();
    },
    write() {
      openEditor({ card: undefined });
      pick(cards[0]);
    },
    buy: (id) => checkout(id, true),
    verify: (id) => checkout(id),
    choose(id) {
      if (locked(find(id))) return returnToCard(find(id));
      if (page === "editor") {
        close();
        pick(find(id));
        return;
      }
      openEditor({ card: find(id) });
    },
    to(email) {
      openEditor({ to: email });
      pick(cards[0]);
    },
    reply(id) {
      openEditor({ reply: byId(id) });
    },
    edit(id) {
      if (isSealed(byId(id))) return;
      openEditor({ edit: byId(id) });
    },
    resume(id) {
      openEditor({ draft: drafts().find((d) => d.id === id) });
    },
    discard(id) {
      if (confirm("Удалить черновик?")) {
        dropDraft(id);
        renderMail();
      }
    },
    recipient(email) {
      $("to").value = email;
      checkRecipient();
      saveDraft();
    },
    pick(id) {
      pick(find(id));
    },
    sample() {
      if ($("body").value && !confirm("Заменить текст готовым пожеланием?")) return;
      $("body").value = compose.card.message;
      previewText();
      saveDraft();
    },
    unpick(i) {
      const [p] = compose.photos.splice(+i, 1);
      if (p.file) URL.revokeObjectURL(p.url);
      picked();
      $("live").dataset.art = "";
      previewText();
      saveDraft();
    },
    photo(i) {
      showPhoto(($("modal").open ? $("sheet") : $("live")).querySelector(`img[data-photo="${i}"]`));
    },
    back() {
      const previous = compose.previous;
      show(previous);
    },
    submit() {
      close();
      $("compose").requestSubmit();
    },
    async name() {
      const { error } = await client.auth.updateUser({ data: { display_name: $("name").value.trim() } });
      if (error) throw error;
      close();
      await directory();
      notify("Профиль обновлён");
    },
    async logout() {
      await lastSave.catch(() => {});
      const { error } = await client.auth.signOut({ scope: "local" });
      if (error) throw error;
    },
    reset() {
      location.assign(mailReturn() + "?demo=1");
    },
    leaveDemo() {
      if (!cfg.url || !cfg.anonKey) {
        settings();
        return;
      }
      localStorage.removeItem("love_local");
      location.replace(mailReturn() + "?login=1");
    },
    login() {
      auth();
    },
    emailLink() {
      auth("link");
    },
    reveal() {
      const field = $("password");
      const button = $("auth").querySelector('[data-action="reveal"]');
      const visible = field.type === "password";
      field.type = visible ? "text" : "password";
      button.setAttribute("aria-pressed", String(visible));
      button.setAttribute("aria-label", visible ? "Скрыть пароль" : "Показать пароль");
    },
    useSite() {
      if (!site.url || !site.anonKey) {
        settings();
        return;
      }
      localStorage.removeItem("love_local");
      localStorage.removeItem(configKey);
      location.replace(mailReturn() + "?login=1");
    },
    signup() {
      auth("signup");
    },
    async forgot() {
      const email = $("email").value.trim();
      if (!email || !$("email").validity.valid) {
        $("email").focus();
        notify("Введите адрес электронной почты");
        return;
      }
      const { error } = await client.auth.resetPasswordForEmail(email, {
        redirectTo: mailReturn(),
      });
      if (error) throw error;
      notify("Проверьте почту для восстановления пароля.");
    },
  };
  document.addEventListener("click", async (e) => {
    if (e.target.matches(".thumb img[data-photo][src]")) return showPhoto(e.target);
    const b = e.target.closest("button");
    if (!b) return;
    const { page: dest, action, id, type, folder: f, design } = b.dataset;
    try {
      if (writing) {
        e.preventDefault();
        return;
      }
      if (
        page === "editor" &&
        compose.photos.some((p) => p.file) &&
        (dest || ["back", "write", "switch", "logout", "settings"].includes(action)) &&
        !confirm("Прикреплённые файлы придётся выбрать заново. Продолжить?")
      )
        return;
      if (page === "editor" && action === "write") {
        e.preventDefault();
        $("to").focus();
        return;
      }
      if (!user && ((dest && dest !== "gallery") || ["write", "choose", "profile"].includes(action))) {
        showSignIn({ action, id, dest });
        return;
      }
      if (dest) {
        show(dest);
        if (dest === "mail") refresh(false, true);
        if (dest === "people") directory();
        return;
      }
      if (type) {
        category = type;
        gallery();
        return;
      }
      if (f) {
        folder = f;
        $("search").value = "";
        renderMail();
        return;
      }
      if (design) {
        if (design !== compose.card?.type)
          pick(cards.find((c) => c.type === design && !locked(c)) || cards.find((c) => c.type === design));
        return;
      }
      if (action) await actions[action](id);
    } catch (err) {
      notify(authMsg(err));
    }
  });
  $("modal").addEventListener("cancel", (e) => {
    e.preventDefault();
    close();
  });
  $("modal").addEventListener("click", (e) => {
    if (e.target === $("modal")) close();
  });
  $("search").oninput = renderMail;
  $("find").oninput = renderPeople;
  $("compose").onsubmit = send;
  $("compose").oninput = (e) => {
    if (e.target === $("photos")) return;
    if (e.target === $("sealed")) updateProtection();
    previewText();
    saveDraft();
    if (e.target === $("to")) {
      clearTimeout(checkTimer);
      $("hint").textContent = "";
      checkTimer = setTimeout(checkRecipient, 320);
    }
  };
  $("photos").onchange = (e) => {
    $("error").textContent = "";
    for (const file of e.target.files) {
      if (compose.photos.length >= 5) {
        $("error").textContent = "К письму можно прикрепить до пяти фотографий.";
        break;
      }
      if (
        file.size > 5 * 1024 * 1024 ||
        !["image/png", "image/jpeg", "image/gif", "image/webp"].includes(file.type)
      ) {
        $("error").textContent = "Допустимы JPG, PNG, GIF и WebP до 5 МБ.";
        continue;
      }
      compose.photos.push({ name: file.name, url: URL.createObjectURL(file), file });
    }
    e.target.value = "";
    picked();
    saveDraft();
    $("live").dataset.art = "";
    previewText();
  };
  all("[data-icon]").forEach((b) => b.insertAdjacentHTML("afterbegin", icon(b.dataset.icon)));
  $("categories").lastElementChild.setAttribute("aria-label", "Сохранённые");
  motion();
  window.addEventListener("online", () => {
    account();
    if (user) {
      subscribe();
      reconnectDrafts();
      refresh(true);
      directory();
      loadOwned();
    }
    if (compose) checkRecipient();
  });
  window.addEventListener("offline", account);
  window.addEventListener("storage", (e) => {
    if (demo && e.key === demoKey) refresh(true);
  });
  document.addEventListener("visibilitychange", () => {
    document.body.classList.toggle("away", document.hidden && !!user);
    if (document.hidden && user) {
      if (showSnippets) {
        showSnippets = false;
        updateSnippets();
        renderMail();
      }
      if (activeLetter && isSealed(byId(activeLetter))) close();
      if ($("phrase")?.type === "text") actions.revealPhrase();
      if ($("search").value) {
        $("search").value = "";
        renderMail();
      }
    } else if (user) refresh(true);
  });
  if (demo) login(demos.find((u) => u.id === read("love_profile")) || demos[0], true);
  else {
    account();
    selected("nav button", "page", "gallery");
    // Make the gallery usable even when the network is slow during sign-in.
    const showGallery = () => {
      if (!user && !$("grid").children.length) {
        saved = read(key("saved"), []);
        gallery();
      }
    };
    setTimeout(showGallery, 400);
    // Keep the SDK's default storage key so returning users retain their existing login.
    try {
      client = supabase.createClient(cfg.url, cfg.anonKey, {
        global: { fetch: (resource, options) => fetch(resource, { ...options, cache: "no-store" }) },
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
      });
    } catch {
      gallery();
      warn("Не удалось подключиться к почте. Проверьте настройки подключения.");
      settings();
      return;
    }
    client.auth.onAuthStateChange((event, session) =>
      setTimeout(() => {
        const u = session?.user;
        if (!u && !user && event === "INITIAL_SESSION") {
          showGallery();
          const params = new URLSearchParams(location.search);
          if (params.get("setup") === "1") settings();
          else if (params.get("login") === "1" || paidCard(purchase())) auth();
          return;
        }
        if (!u && !user && event === "SIGNED_OUT") return;
        login(
          u
            ? {
                id: u.id,
                email: u.email,
                display_name:
                  typeof u.user_metadata?.display_name === "string"
                    ? u.user_metadata.display_name.slice(0, 60)
                    : "",
              }
            : null,
        );
        if (event === "PASSWORD_RECOVERY") auth("password");
      }, 0),
    );
    setInterval(() => {
      if (!document.hidden && navigator.onLine && user) refresh(true);
    }, 45000);
  }
})();
