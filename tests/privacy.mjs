// Run with Node 22.12+ from the project root.
import { strict as assert } from "node:assert";
import { generatePhrase, isSealed, sealLetter, unsealLetter } from "../privacy.js";

const row = {
  user_id: crypto.randomUUID(),
  id: crypto.randomUUID(),
  recipient_id: crypto.randomUUID(),
  recipient_email: "reader@example.test",
  card_id: "cats",
  reply_to: crypto.randomUUID(),
  subject: "Письмо с длинным текстом",
  body: "🌷Я".repeat(10000),
};
const phrase = generatePhrase();
const attachments = new Map();
const file = new File([new Uint8Array(5242880)], "Имя фото.png", { type: "image/png" });
const first = await sealLetter(row, phrase, [{ file }], (path, data) => attachments.set(path, data));
assert(isSealed(first));
assert.equal(attachments.size, 1);
const [photo] = first.photos;
assert.deepEqual(Object.keys(photo), ["path"]);
const blob = attachments.get(photo.path);
assert.equal(blob.size, file.size + 28);
assert.equal(blob.type, "application/octet-stream");
for (const part of [phrase, row.subject, file.name, row.body.slice(0, 30)])
  assert(!JSON.stringify(first).includes(part));
await assert.rejects(unsealLetter(first, generatePhrase()));
const clear = await unsealLetter(first, phrase);
assert.equal(clear.subject, row.subject);
assert.equal(clear.body, row.body);
const image = await clear.photos[0].unlock(blob);
assert.equal(image.type, file.type);
assert.deepEqual(await image.arrayBuffer(), await file.arrayBuffer());
await assert.rejects(clear.photos[0].unlock(blob.slice(0, -1)));
const second = await sealLetter(row, phrase, []);
const third = await sealLetter(row, phrase, []);
assert.notEqual(second.body, third.body);
assert.equal((await unsealLetter({ ...second, recipient_id: null }, phrase)).body, row.body);
console.log("Encrypted letter and photo round trip OK");
