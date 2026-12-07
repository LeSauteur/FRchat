import { readFile, writeFile, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  encryptedObject,
  decodeJson,
  decryptBytes,
} from "../src/lib/crypto.mjs";
import { validateLibrary } from "../src/lib/franchise-library.mjs";
import { loadManifest, unlockSnapshot } from "../src/lib/storage.mjs";

export async function packLibrary(source, key, adminKey, epoch, output) {
  validateLibrary(source.catalog);
  if (
    source.report.source_count !==
      source.report.imported +
        source.report.excluded +
        source.report.technical_repeats ||
    source.catalog.documents.length !== source.report.imported
  )
    throw new Error("Сверка импорта не сходится");
  // Reader projection deliberately contains no votes, comments or reviewer identities.
  const catalog = await encryptedObject(
    source.catalog,
    key,
    epoch,
    "franchise-library:catalog",
  );
  const audit = await encryptedObject(
    source,
    adminKey,
    epoch,
    "franchise-library:admin-source",
  );
  // Verify round trips before writing any public artifact.
  if (
    JSON.stringify(
      decodeJson(
        await decryptBytes(catalog.bytes, key, epoch, catalog.ref.object_id),
      ),
    ) !== JSON.stringify(source.catalog)
  )
    throw new Error("Ошибка упаковки каталога");
  if (
    JSON.stringify(
      decodeJson(
        await decryptBytes(audit.bytes, adminKey, epoch, audit.ref.object_id),
      ),
    ) !== JSON.stringify(source)
  )
    throw new Error("Ошибка упаковки отчёта");
  await mkdir(resolve(output, "objects"), { recursive: true });
  for (const item of [catalog, audit])
    await writeFile(resolve(output, item.ref.path), item.bytes);
  const manifest = {
    schema: "frchat-library-manifest/1",
    key_epoch: epoch,
    catalog: catalog.ref,
    admin_source: audit.ref,
  };
  await writeFile(
    resolve(output, "manifest.json"),
    JSON.stringify(manifest, null, 2) + "\n",
  );
  return manifest;
}
if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const [sourcePath, accountsPath, output] = process.argv.slice(2);
  if (!output)
    throw new Error(
      "Usage: node scripts/pack-franchise-library.mjs private-source private-accounts output",
    );
  const base = "https://lesauteur.github.io/FRchat/";
  const cfg = await (await fetch(new URL("config.json", base))).json();
  const current = await loadManifest(cfg.dataSources, base, { fresh: true });
  const account = JSON.parse(
    await readFile(accountsPath, "utf8"),
  ).accounts.find((a) => a.id === "admin");
  const session = await unlockSnapshot(
    current.manifest,
    account.password,
    [current.source],
    base,
    "admin",
  );
  if (!session.accessKey || session.identity.role !== "admin")
    throw new Error("Требуется действующий доступ администратора");
  const source = JSON.parse(await readFile(sourcePath, "utf8"));
  await packLibrary(
    source,
    session.key,
    session.accessKey,
    current.manifest.key_epoch,
    output,
  );
  console.log(
    "Каталог и административный источник зашифрованы и проверены. Рабочие публикации и доступы не изменены.",
  );
}
