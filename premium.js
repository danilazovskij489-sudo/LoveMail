export const collection = [
  [
    "cats",
    "Двое под луной",
    "С тобой так тихо",
    "Хочу ещё тысячу таких вечеров. Сидеть с тобой плечом к плечу, смотреть на луну и никуда не спешить.",
  ],
  [
    "polar",
    "Полярная ночь",
    "Пусть сбудется самое тёплое",
    "В новом году желаю тебе найти свой домик с тёплым светом в окне. Пусть за окном танцует северное сияние, а рядом будут любимые люди.",
  ],
  [
    "rose",
    "Золотая роза",
    "Для тебя",
    "Иногда я вспоминаю твою улыбку посреди самого обычного дня. И этот день сразу становится особенным.",
  ],
  [
    "sails",
    "Алые паруса",
    "Навстречу мечте",
    "Пусть в этом году у тебя хватит смелости поднять паруса. Очень хочу увидеть, как ты впервые скажешь про свою мечту «получилось!»",
  ],
  [
    "sakura",
    "Вечер в Киото",
    "Остановить весну",
    "Если бы можно было сохранить одну минуту, я бы выбрал ту, когда мы вместе смеялись. Отправляю тебе целую ветку таких минут.",
  ],
].map(([slug, name, title, message]) => ({ id: "gold-" + slug, type: "premium", name, title, message }));

export const paidCard = (c) => c?.type === "premium";
export function foil(c, mini = false) {
  const lights = mini
    ? ""
    : Array.from(
        { length: 18 },
        (_, i) =>
          `<i style="left:${7 + ((i * 19) % 86)}%;top:${8 + ((i * 37) % 77)}%;animation-delay:-${i * 0.63}s;animation-duration:${3 + (i % 5)}s"></i>`,
      ).join("");
  return `<span class="art foil ${c.id}"><img loading="lazy" decoding="async" width="560" height="616" src="./premium/${c.id}.webp" alt="${c.name}">${lights}</span>`;
}
// Artwork comes from a read-only table with the same access policy as Storage.
// Render in an image context, never inject SVG into the document.
async function render4k(encoded) {
  const packed = Uint8Array.from(atob(encoded), (ch) => ch.charCodeAt(0));
  const svg = await new Response(
    new Blob([packed]).stream().pipeThrough(new DecompressionStream("gzip")),
  ).blob();
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  const canvas = document.createElement("canvas");
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    canvas.width = 3840;
    canvas.height = 4224;
    canvas.getContext("2d", { alpha: false }).drawImage(img, 0, 0, canvas.width, canvas.height);
    const file = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.97));
    if (!file) throw Error("Памяти устройства недостаточно для 4K.");
    return file;
  } finally {
    canvas.width = canvas.height = 0;
    URL.revokeObjectURL(url);
  }
}

async function originalURL(client, card, anchor) {
  if (typeof DecompressionStream !== "undefined") {
    const { data } = await client.from("lm_card_art").select("svg_gzip").eq("card", card).maybeSingle();
    if (data?.svg_gzip) {
      if (!anchor.isConnected) return;
      const file = await render4k(data.svg_gzip);
      if (!anchor.isConnected) return;
      const url = URL.createObjectURL(file);
      const cleanup = new MutationObserver(() => {
        if (anchor.isConnected) return;
        cleanup.disconnect();
        URL.revokeObjectURL(url);
      });
      cleanup.observe(document.body, { childList: true, subtree: true });
      return url;
    }
  }
  // Existing projects may supply WebP originals in private Storage instead.
  const { data, error } = await client.storage.from("lovemail-4k").createSignedUrl(card + ".webp", 1800);
  if (error) throw error;
  return data.signedUrl;
}

export async function showOriginal(client, container, c) {
  if (!paidCard(c) || !client) return;
  const img = container.querySelector(".foil img");
  if (!img) return;
  const link = document.createElement("a");
  link.className = "fullSize";
  link.textContent = "Загружаем 4K…";
  img.closest(".paper").append(link);
  try {
    const url = await originalURL(client, c.id, link);
    if (!url || !img.isConnected) return;
    const full = new Image();
    full.src = url;
    await full.decode();
    if (!img.isConnected) return;
    img.src = full.src;
    link.href = full.src;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = "Открыть 4K ↗";
  } catch {
    const retry = document.createElement("button");
    retry.className = "fullSize";
    retry.type = "button";
    retry.textContent = "Повторить загрузку 4K";
    retry.onclick = () => {
      retry.remove();
      showOriginal(client, container, c);
    };
    link.replaceWith(retry);
  }
}
export async function requestPayment(client, action, card, mode) {
  const { data, error } = await client.functions.invoke("lovemail-pay", {
    body: {
      action,
      card,
      mode,
      returnUrl: (location.origin + location.pathname).replace(/index\.html$/, ""),
    },
  });
  if (error || !data) throw Error("Не удалось связаться с магазином. Попробуйте позже.");
  if (data.error) throw Error(data.error);
  return data;
}
