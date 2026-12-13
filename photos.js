// One photo viewer for the mailbox, editor, preview and reader. All blobs stay in memory.
export function createPhotos(download) {
  const $ = (id) => document.getElementById(id);
  const viewer = $("photoViewer"),
    stage = $("photoStage"),
    canvas = $("photoCanvas"),
    image = $("photoImage");
  const zoom = $("photoZoom"),
    expand = $("photoExpand"),
    feedback = $("photoFeedback");
  const groups = new WeakMap();
  const sources = new Map();
  const recent = new Map();
  let unlocked = new WeakMap(),
    miniatures = new WeakMap();
  let current = null,
    position = 0,
    version = 0;
  let start = null;

  // Keep up to five ordinary originals for quick opening. Unlocked files only live with the open letter.
  function original(photo) {
    if (photo.file instanceof File) return Promise.resolve(photo.file);
    const requests = photo.unlock ? unlocked : recent;
    if (!requests.has(photo)) {
      if (requests === recent && recent.size >= 5) recent.delete(recent.keys().next().value);
      const job = download(photo).catch((err) => {
        if (requests.get(photo) === job) requests.delete(photo);
        throw err;
      });
      requests.set(photo, job);
    }
    return requests.get(photo);
  }
  function release(img) {
    const url = sources.get(img);
    if (!url) return;
    URL.revokeObjectURL(url);
    img.removeAttribute("src");
    sources.delete(img);
    if (!sources.size) cleanup.disconnect();
  }
  function display(img, blob) {
    release(img);
    const url = URL.createObjectURL(blob);
    if (!sources.size) cleanup.observe(document.body, { childList: true, subtree: true });
    sources.set(img, url);
    img.src = url;
  }
  const cleanup = new MutationObserver(() => {
    for (const img of sources.keys()) if (!img.isConnected) release(img);
  });

  // Only a small, static crop is attached to each row, even for large animated images.
  async function thumbnail(photo) {
    const blob = await original(photo);
    const src = URL.createObjectURL(blob);
    try {
      const img = new Image();
      img.src = src;
      await img.decode();
      const tile = document.createElement("canvas");
      tile.width = tile.height = 160;
      const w = img.naturalWidth,
        h = img.naturalHeight,
        side = Math.min(w, h);
      tile.getContext("2d").drawImage(img, (w - side) / 2, (h - side) / 2, side, side, 0, 0, 160, 160);
      return await new Promise((resolve, reject) =>
        tile.toBlob((result) => (result ? resolve(result) : reject(Error())), "image/webp", 0.9),
      );
    } finally {
      URL.revokeObjectURL(src);
    }
  }
  const waiting = new Set();
  let active = 0;
  async function fillCover(target) {
    const photo = groups.get(target).photos[0];
    const tiles = miniatures;
    try {
      if (!tiles.has(photo)) tiles.set(photo, thumbnail(photo));
      const blob = await tiles.get(photo);
      if (!target.isConnected) return;
      const img = target.querySelector(":scope > img");
      display(img, blob);
      img.hidden = false;
      target.classList.add("ready");
    } catch {
      tiles.delete(photo);
      recent.delete(photo);
      // Keep the postcard or gallery placeholder visible if the download failed.
      target.title = "Загрузить фотографию ещё раз";
    }
  }
  // Limit parallel decodes on phones. Skip rows that have already scrolled away.
  function drain() {
    while (active < 3 && waiting.size) {
      const target = waiting.values().next().value;
      waiting.delete(target);
      covers.unobserve(target);
      if (!target.isConnected) continue;
      active++;
      fillCover(target).finally(() => {
        active--;
        drain();
      });
    }
  }
  const covers = new IntersectionObserver(
    (entries) => {
      for (const { target, isIntersecting } of entries) {
        if (isIntersecting && target.isConnected) waiting.add(target);
        else waiting.delete(target);
      }
      drain();
    },
    { rootMargin: "120px 0px" },
  );
  function disconnect() {
    covers.disconnect();
    waiting.clear();
  }
  function watch(root, rows) {
    disconnect();
    for (const button of root.querySelectorAll("[data-cover]")) {
      const row = rows[Number(button.dataset.cover)];
      groups.set(button, row);
      button.onclick = () => open(row, 0);
      covers.observe(button);
    }
  }

  async function load(photos = [], container) {
    if (!photos.length) return;
    const section = container.querySelector(".photos");
    if (section) groups.set(section, { photos });
    for (const img of container.querySelectorAll("img[data-photo]:not([src])")) {
      if (!img.isConnected) return;
      const photo = photos[Number(img.dataset.photo)];
      if (!photo?.path) continue;
      try {
        const blob = await original(photo);
        if (img.isConnected) display(img, blob);
      } catch {
        img.alt = "Фото недоступно";
      }
    }
  }

  function magnify(on) {
    zoom.setAttribute("aria-pressed", String(on));
    zoom.setAttribute("aria-label", on ? "Уменьшить" : "Увеличить");
    canvas.classList.toggle("zoomed", on);
    canvas.scrollTo(
      (canvas.scrollWidth - canvas.clientWidth) / 2,
      (canvas.scrollHeight - canvas.clientHeight) / 2,
    );
  }
  function clearImage() {
    version++;
    start = null;
    release(image);
    image.hidden = true;
    zoom.disabled = true;
    magnify(false);
  }
  async function show(index) {
    clearImage();
    const turn = version;
    const { photos } = current;
    position = (index + photos.length) % photos.length;
    $("photoCount").textContent = `${position + 1} / ${photos.length}`;
    $("photoNext").hidden = $("photoPrev").hidden = photos.length === 1;
    feedback.hidden = false;
    feedback.firstElementChild.textContent = "Загружаем фото…";
    $("photoRetry").hidden = true;
    try {
      const blob = await original(photos[position]);
      if (turn !== version) return;
      display(image, blob);
      await image.decode();
      if (turn !== version) return;
      image.alt = `Фото ${position + 1} из ${photos.length}`;
      image.hidden = false;
      zoom.disabled = false;
      feedback.hidden = true;
    } catch {
      if (turn !== version) return;
      recent.delete(photos[position]);
      unlocked.delete(photos[position]);
      release(image);
      feedback.firstElementChild.textContent = "Фото недоступно";
      $("photoRetry").hidden = false;
    }
  }
  function open(group, index) {
    if (!group?.photos?.[index]) return;
    current = group;
    viewer.showModal();
    show(index);
  }
  function close() {
    if (!viewer.open) return;
    if (document.fullscreenElement === stage) document.exitFullscreen().catch(() => {});
    clearImage();
    current = null;
    viewer.close();
  }
  function toggleZoom() {
    if (!image.hidden) magnify(!canvas.classList.contains("zoomed"));
  }
  zoom.onclick = toggleZoom;
  $("photoPrev").onclick = () => show(position - 1);
  $("photoNext").onclick = () => show(position + 1);
  $("photoRetry").onclick = () => show(position);
  $("photoClose").onclick = close;
  viewer.addEventListener("cancel", (e) => {
    e.preventDefault();
    close();
  });
  viewer.onkeydown = (e) => {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      if (current.photos.length > 1) show(position + (e.key === "ArrowLeft" ? -1 : 1));
    }
  };
  expand.hidden = !(document.fullscreenEnabled && stage.requestFullscreen);
  expand.onclick = async () => {
    try {
      if (document.fullscreenElement === stage) await document.exitFullscreen();
      else await stage.requestFullscreen();
    } catch {
      expand.hidden = true;
    }
  };
  document.addEventListener("fullscreenchange", () => {
    const full = document.fullscreenElement === stage;
    expand.setAttribute("aria-label", full ? "Выйти из полноэкранного режима" : "На весь экран");
    expand.setAttribute("aria-pressed", String(full));
  });

  // Swipe when fitted. Drag the enlarged image to inspect details.
  canvas.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0) {
      start = null;
      return;
    }
    start = { x: e.clientX, y: e.clientY, left: canvas.scrollLeft, top: canvas.scrollTop };
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove = (e) => {
    if (!start || !canvas.classList.contains("zoomed")) return;
    canvas.scrollTo(start.left + start.x - e.clientX, start.top + start.y - e.clientY);
  };
  canvas.onpointercancel = () => {
    start = null;
  };
  canvas.onpointerup = (e) => {
    if (!start) return;
    const dx = e.clientX - start.x,
      dy = e.clientY - start.y;
    start = null;
    if (Math.hypot(dx, dy) < 8) toggleZoom();
    else if (
      !canvas.classList.contains("zoomed") &&
      current.photos.length > 1 &&
      Math.abs(dx) > 45 &&
      Math.abs(dx) > Math.abs(dy)
    )
      show(position + (dx < 0 ? 1 : -1));
  };

  return {
    load,
    watch,
    close,
    disconnect,
    openFrom: (container, index) => open(groups.get(container.querySelector(".photos")), index),
    checkLetter(byId) {
      if (!current?.user_id) return;
      const letter = byId(current.id);
      if (!letter || letter.updated_at !== current.updated_at) close();
    },
    reset() {
      close();
      disconnect();
      recent.clear();
      unlocked = new WeakMap();
      miniatures = new WeakMap();
      for (const img of sources.keys()) release(img);
    },
  };
}
