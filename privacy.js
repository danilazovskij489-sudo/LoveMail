// LM1: only the sender and reader supply the passphrase. It never enters a draft or API request.
export const sealedBucket = "lovemail-sealed";
const title = "Письмо с паролем";
export const isSealed = (row) => row?.subject === title && row.body?.startsWith("LM1.");
const text = new TextEncoder();
const utf8 = new TextDecoder("utf-8", { fatal: true });
const random = (n) => crypto.getRandomValues(new Uint8Array(n));
const from64 = (value) => Uint8Array.from(atob(value), (c) => c.charCodeAt(0));
function to64(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(s);
}
export const generatePhrase = () => to64(random(18)).replaceAll("+", "-").replaceAll("/", "_");
async function letterKey(phrase, salt) {
  if (salt.length !== 16 || !phrase) throw Error("Некорректный пароль.");
  const source = await crypto.subtle.importKey("raw", text.encode(phrase.normalize("NFC")), "PBKDF2", false, [
    "deriveKey",
  ]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", iterations: 600000, salt },
    source,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}
// One random 96-bit nonce per message, attachment or draft revision.
async function encrypt(key, ctx, bytes) {
  const iv = random(12);
  const payload = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: text.encode(ctx) },
    key,
    bytes,
  );
  const result = new Uint8Array(12 + payload.byteLength);
  result.set(iv);
  result.set(new Uint8Array(payload), 12);
  return result;
}
async function decrypt(key, ctx, bytes) {
  return crypto.subtle.decrypt(
    { name: "AES-GCM", iv: bytes.subarray(0, 12), additionalData: text.encode(ctx) },
    key,
    bytes.subarray(12),
  );
}
const pack = async (key, ctx, object) => to64(await encrypt(key, ctx, text.encode(JSON.stringify(object))));
const unpack = async (key, ctx, packed) => JSON.parse(utf8.decode(await decrypt(key, ctx, from64(packed))));
// The delivery address survives ON DELETE SET NULL on the recipient id.
const context = (l) =>
  JSON.stringify(["LoveMail/1", l.id, l.user_id, l.recipient_email, l.reply_to || null, l.card_id || null]);
const imageTypes = new Set(["image/png", "image/webp", "image/jpeg", "image/gif"]);

export async function sealLetter(row, phrase, files, upload) {
  if (typeof phrase !== "string" || Array.from(phrase.trim().normalize("NFC")).length < 12 || phrase.length > 160)
    throw Error("Используйте отдельный пароль от 12 до 160 символов.");
  if (!Array.isArray(files) || files.length > 5) throw Error("Не более пяти фотографий.");
  const salt = random(16),
    key = await letterKey(phrase, salt),
    ctx = context(row);
  const photos = [];
  for (const { file } of files) {
    if (!file || !imageTypes.has(file.type) || file.size > 5242880)
      throw Error("Допустимы только фотографии до 5 МБ.");
    const path = row.user_id + "/" + crypto.randomUUID() + ".bin";
    const bytes = await encrypt(key, ctx + ":" + path, await file.arrayBuffer());
    await upload(path, new Blob([bytes], { type: "application/octet-stream" }));
    photos.push({ path, type: file.type });
  }
  const cipher = await pack(key, ctx, { subject: row.subject, body: row.body, photos });
  return {
    ...row,
    subject: title,
    body: "LM1." + to64(salt) + "." + cipher,
    photos: photos.map(({ path }) => ({ path })),
  };
}

export async function unsealLetter(row, phrase) {
  if (typeof phrase !== "string" || !phrase || phrase.length > 160 || !Array.isArray(row?.photos) || row.photos.length > 5)
    throw Error();
  const [version, salt, cipher, ...extra] = row.body.split(".");
  if (version !== "LM1" || extra.length || !cipher) throw Error();
  const key = await letterKey(phrase, from64(salt)),
    ctx = context(row);
  const content = await unpack(key, ctx, cipher);
  if (
    typeof content.subject !== "string" ||
    typeof content.body !== "string" ||
    !Array.isArray(content.photos) ||
    content.photos.length > 5 ||
    content.photos.length !== row.photos.length
  )
    throw Error();
  const photos = content.photos.map(({ path, type }, i) => {
    if (!imageTypes.has(type) || path !== row.photos[i]?.path || !path.startsWith(row.user_id + "/"))
      throw Error();
    return {
      path,
      async unlock(blob) {
        if (blob.size < 28 || blob.size > 5242908) throw Error();
        return new Blob([await decrypt(key, ctx + ":" + path, new Uint8Array(await blob.arrayBuffer()))], {
          type,
        });
      },
    };
  });
  return { ...row, subject: content.subject, body: content.body, photos };
}

// Only encrypted records go into localStorage. The account key stays in memory.
// Keep separate records to avoid rewriting the whole drafts list on each keystroke.
export function localDrafts(client, account, project) {
  const prefix = "lm_draft_v2:" + project + ":" + account + ":";
  const drafts = new Map();
  const revisions = new Map();
  let key;
  async function persist(d) {
    const revision = Symbol();
    revisions.set(d.id, revision);
    const name = prefix + d.id;
    const value = await pack(key, name, d);
    if (revisions.get(d.id) === revision) {
      localStorage.setItem(name, value);
      revisions.delete(d.id);
    }
  }
  async function start() {
    const { data, error } = await client.rpc("lm_my_draft_key", { expected: account });
    if (error || typeof data !== "string") throw Error();
    key = await crypto.subtle.importKey("raw", from64(data), "AES-GCM", false, ["encrypt", "decrypt"]);
    const stored = Object.keys(localStorage).filter((k) => k.startsWith(prefix));
    const result = await Promise.allSettled(
      stored.map(async (name) => {
        const d = await unpack(key, name, localStorage.getItem(name));
        if (prefix + d.id === name && !drafts.has(d.id)) drafts.set(d.id, d);
      }),
    );
    // Keep old local records until their replacements have been written successfully.
    const oldList = "love_" + account + "_drafts",
      oldSingle = "lovemail_draft_" + account;
    const previous = JSON.parse(localStorage.getItem(oldList) || "[]");
    const old = JSON.parse(localStorage.getItem(oldSingle) || "null");
    if (old?.body && !localStorage.getItem("love_" + account + "_migrated")) {
      previous.push({
        id: crypto.randomUUID(),
        body: old.body,
        subject: old.subject,
        recipient_email: old.recipientEmail,
        created_at: new Date(old.savedAt || Date.now()).toISOString(),
        photos: [],
      });
    }
    for (const d of previous) {
      if (!d.id) throw Error();
      if (!drafts.has(d.id)) drafts.set(d.id, d);
      if (!localStorage.getItem(prefix + d.id)) await persist(drafts.get(d.id));
    }
    if (result.some((r) => r.status === "rejected")) throw Error();
    localStorage.removeItem(oldList);
    localStorage.removeItem(oldSingle);
  }
  let failed = false;
  async function load() {
    failed = false;
    try {
      await start();
      return true;
    } catch {
      failed = true;
      return false;
    }
  }
  let ready = load();
  return {
    get ready() {
      return ready;
    },
    async reconnect() {
      if (!failed) return ready;
      const unsaved = [...drafts.values()];
      ready = load();
      if (!(await ready)) return false;
      for (const d of unsaved) if (drafts.get(d.id) === d) await persist(d);
      return true;
    },
    list: () => [...drafts.values()].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)),
    async save(d) {
      drafts.set(d.id, d);
      await ready;
      if (drafts.get(d.id) !== d) return;
      if (!key) throw Error();
      await persist(d);
    },
    discard(id) {
      drafts.delete(id);
      revisions.delete(id);
      localStorage.removeItem(prefix + id);
    },
  };
}
