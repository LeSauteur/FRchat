import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { resolve } from "node:path";
import { validateRef } from "../src/lib/storage.mjs";
import { sha256, unbase64 } from "../src/lib/crypto.mjs";
const root = resolve("public/franchise-library"),
  m = JSON.parse(await readFile(resolve(root, "manifest.json"), "utf8"));
assert.equal(m.schema, "frchat-library-manifest/1");
assert.match(m.key_epoch, /^[a-f0-9]{32}$/);
assert.deepEqual((await readdir(root)).sort(), ["manifest.json", "objects"]);
const refs = [m.catalog, m.admin_source],
  ivs = new Set();
assert.deepEqual(
  (await readdir(resolve(root, "objects"))).sort(),
  refs.map((r) => r.path.slice(8)).sort(),
);
for (const ref of refs) {
  validateRef(ref);
  const b = new Uint8Array(await readFile(resolve(root, ref.path)));
  assert.equal(await sha256(b), ref.sha256);
  assert.equal(new TextDecoder().decode(b.subarray(0, 4)), "FRC1");
  const size = new DataView(b.buffer, b.byteOffset, b.byteLength).getUint32(4);
  assert.ok(size > 0 && size <= 16384 && b.length >= 8 + size + 16);
  const h = JSON.parse(new TextDecoder().decode(b.subarray(8, 8 + size)));
  assert.deepEqual(Object.keys(h).sort(), [
    "epoch",
    "iv",
    "objectId",
    "schema",
  ]);
  assert.equal(h.epoch, m.key_epoch);
  assert.equal(h.objectId, ref.object_id);
  assert.equal(h.schema, "frchat-object/1");
  assert.equal(unbase64(h.iv).length, 12);
  assert.ok(!ivs.has(h.iv));
  ivs.add(h.iv);
}
console.log(
  "Франшизная папка: только два зашифрованных объекта; ссылки, хэши, эпоха и IV проверены.",
);
