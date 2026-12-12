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
export async function showOriginal(client, container, c) {
  if (!paidCard(c) || !client) return;
  const img = container.querySelector(".foil img");
  if (!img) return;
  const link = document.createElement("a");
  link.className = "fullSize";
  link.textContent = "Загружаем 4K…";
  img.closest(".paper").append(link);
  try {
    const { data, error } = await client.storage.from("lovemail-4k").createSignedUrl(c.id + ".webp", 1800);
    if (error) throw error;
    if (!img.isConnected) return;
    const full = new Image();
    full.src = data.signedUrl;
    await full.decode();
    if (!img.isConnected) return;
    img.src = full.src;
    link.href = full.src;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = "Открыть 4K ↗";
  } catch {
    link.textContent = "4K недоступно · превью";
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
