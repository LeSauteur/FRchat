import test from "node:test";
import assert from "node:assert/strict";
import {
  importLibrary,
  exclusion,
  effectiveReview,
  classify,
} from "../scripts/import-franchise-library.mjs";
import {
  libraryDocuments,
  validateLibrary,
  loadLibrary,
} from "../src/lib/franchise-library.mjs";
import {
  deriveKey,
  newKdf,
  decodeJson,
  decryptBytes,
} from "../src/lib/crypto.mjs";
import { packLibrary } from "../scripts/pack-franchise-library.mjs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
const doc = (id, title = "Учебный договор", resource = id) => ({
  id,
  title,
  name: title + ".docx",
  ext: "docx",
  mime: "application/msword",
  tags: [],
  history: { original_path: "/Старая папка/" + id, previous_paths: [] },
  disk: {
    path: "/Старая папка/" + id,
    viewer_url: "https://example.org/doc/" + resource,
    resource_id: resource,
    missing_since: null,
  },
});
const vote = (status) => ({
  votes: { reviewer: { status, at: "2026-01-01" } },
});
test("single DELETE excludes, conflicting votes and non-deletion statuses stay", () => {
  assert.equal(exclusion(doc("a"), vote("DELETE")), "review-delete");
  assert.equal(
    exclusion(doc("a"), {
      votes: { a: { status: "DELETE" }, b: { status: "KEEP" } },
    }),
    null,
  );
  for (const status of [
    "KEEP",
    "UPDATE",
    "ARCHIVE",
    "DUPLICATE",
    "UNSURE",
    null,
    "OTHER",
  ])
    assert.equal(exclusion(doc("a"), vote(status)), null);
  assert.equal(
    exclusion(doc("a"), { ...vote("DELETE"), resolution: { status: "KEEP" } }),
    null,
  );
  assert.equal(
    exclusion(doc("a"), { ...vote("KEEP"), resolution: { status: "DELETE" } }),
    "review-delete",
  );
  assert.equal(
    effectiveReview({ votes: { a: { status: null } } }).status,
    null,
  );
});
test("absence alone never deletes; reversible quarantine is retained, conflicting retention wins", () => {
  const missing = doc("a");
  missing.disk.missing_since = "2026-01-01";
  assert.equal(exclusion(missing, {}), null);
  assert.equal(
    exclusion(missing, vote("DUPLICATE"), {
      action: "quarantine",
      result: "ok",
    }),
    null,
  );
  assert.equal(
    exclusion(missing, vote("KEEP"), { action: "quarantine", result: "ok" }),
    null,
  );
  assert.equal(
    exclusion(missing, {}, { action: "quarantine", result: "failed" }),
    null,
  );
  assert.equal(
    exclusion(missing, {}, { action: "restore", result: "ok" }),
    null,
  );
});
test("import accounts for every source id and only merges same resources/URLs", () => {
  const result = importLibrary(
    {
      source: { scanned_at: "2026-01-01" },
      documents: [
        doc("a"),
        doc("b", "Учебный договор", "a"),
        doc("c"),
        doc("d"),
      ],
    },
    { files: { d: vote("DELETE") } },
  );
  assert.equal(result.catalog.documents.length, 2);
  assert.deepEqual(result.catalog.documents[0].source_ids, ["a", "b"]);
  assert.equal(result.catalog.documents[0].locations.length, 2);
  assert.equal(result.report.rows.length, 4);
  assert.equal(result.report.technical_repeats, 1);
  assert.equal(result.report.excluded, 1);
  assert.equal(
    result.report.rows.find((r) => r.source_id === "b").target_id,
    "a",
  );
  assert.throws(() =>
    importLibrary(
      { source: {}, documents: [] },
      { files: { unknown: vote("KEEP") } },
    ),
  );
  assert.throws(() =>
    validateLibrary({
      ...result.catalog,
      documents: [...result.catalog.documents, doc("evil")],
    }),
  );
});
test("purpose categories, metadata search, hidden documents, favorites and safe URLs", () => {
  const source = importLibrary(
    {
      source: {},
      documents: [
        doc("a", "Учебный договор"),
        doc("b", "Отчётность"),
        doc("c", "Неизвестный материал"),
      ],
    },
    { files: {} },
  );
  source.catalog.documents[1].visibility = "hidden";
  assert.equal(classify(doc("x", "Неизвестный материал")), "unclassified");
  assert.equal(
    libraryDocuments(source.catalog, "договор", "contracts").length,
    1,
  );
  assert.equal(libraryDocuments(source.catalog, "docx").length, 2);
  assert.equal(
    libraryDocuments(source.catalog, "", "", ["franchise:c"])[0].id,
    "c",
  );
  source.catalog.documents[0].url = "javascript:alert(1)";
  assert.throws(() => validateLibrary(source.catalog));
});
test("catalog and private review have different encryption keys; anonymous URLs contain ciphertext", async () => {
  const key = await deriveKey("synthetic-reader-only", newKdf()),
    admin = await deriveKey("synthetic-admin-only", newKdf()),
    epoch = "a".repeat(32);
  const source = importLibrary(
    { source: {}, documents: [doc("a")] },
    {
      files: {
        a: { ...vote("KEEP"), comments: [{ text: "PRIVATE REVIEW COMMENT" }] },
      },
    },
  );
  const output = await mkdtemp(join(tmpdir(), "frchat-library-"));
  try {
    const manifest = await packLibrary(source, key, admin, epoch, output);
    const bytes = new Uint8Array(
      await readFile(join(output, manifest.catalog.path)),
    );
    const audit = new Uint8Array(
      await readFile(join(output, manifest.admin_source.path)),
    );
    assert.ok(
      !Buffer.from(bytes).includes(
        Buffer.from(source.catalog.documents[0].title),
      ),
    );
    const catalog = decodeJson(
      await decryptBytes(bytes, key, epoch, manifest.catalog.object_id),
    );
    assert.ok(!JSON.stringify(catalog).includes("PRIVATE REVIEW COMMENT"));
    await assert.rejects(
      decryptBytes(audit, key, epoch, manifest.admin_source.object_id),
    );
    assert.equal(
      decodeJson(
        await decryptBytes(
          audit,
          admin,
          epoch,
          manifest.admin_source.object_id,
        ),
      ).private_review.decisions.files.a.comments[0].text,
      "PRIVATE REVIEW COMMENT",
    );
    await assert.rejects(
      decryptBytes(bytes, key, "b".repeat(32), manifest.catalog.object_id),
    );
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () => new Response(JSON.stringify(manifest));
    try {
      await assert.rejects(
        loadLibrary(key, "b".repeat(32), "https://example.org/"),
      );
    } finally {
      globalThis.fetch = originalFetch;
    }
  } finally {
    await rm(output, { recursive: true, force: true });
  }
});
