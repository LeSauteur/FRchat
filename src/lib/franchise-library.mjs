import { matchesQuery } from "./search.mjs";
import { loadObject } from "./storage.mjs";
import { decodeJson } from "./crypto.mjs";

export const libraryFavoriteId = (id) => `franchise:${id}`;
export function libraryUrl(value) {
  try {
    const u = new URL(value);
    return u.protocol === "https:" && !u.username && !u.password
      ? u.href
      : null;
  } catch {
    return null;
  }
}
export function validateLibrary(value) {
  if (
    value?.schema !== "frchat-library/1" ||
    !Array.isArray(value.categories) ||
    !Array.isArray(value.documents)
  )
    throw new Error("Некорректная библиотека");
  const categories = new Set(value.categories.map((c) => c.id));
  if (
    categories.size !== value.categories.length ||
    value.categories.some((c) => !c.id || !c.name)
  )
    throw new Error("Некорректные категории библиотеки");
  const ids = new Set(),
    resources = new Set(),
    urls = new Set();
  for (const d of value.documents) {
    if (
      !d.id ||
      ids.has(d.id) ||
      !d.title ||
      !categories.has(d.category_id) ||
      !libraryUrl(d.url) ||
      urls.has(d.url) ||
      (d.resource_id && resources.has(d.resource_id)) ||
      !["visible", "hidden", "removed"].includes(d.visibility)
    )
      throw new Error("Некорректный документ библиотеки");
    ids.add(d.id);
    urls.add(d.url);
    if (d.resource_id) resources.add(d.resource_id);
  }
  return value;
}
export const visibleLibraryDocuments = (library) =>
  (library?.documents ?? []).filter((d) => d.visibility === "visible");
/** @param {any} library @param {string} query @param {string} category @param {string[] | null} favoriteIds */
export function libraryDocuments(
  library,
  query = "",
  category = "",
  favoriteIds = null,
) {
  return visibleLibraryDocuments(library)
    .filter(
      (d) =>
        (!category || d.category_id === category) &&
        (!favoriteIds || favoriteIds.includes(libraryFavoriteId(d.id))) &&
        matchesQuery(
          {
            title: d.title,
            body: [
              d.name,
              d.ext,
              d.mime,
              ...(d.tags ?? []),
              ...(d.locations ?? []),
              library.categories.find((c) => c.id === d.category_id)?.name,
            ].join(" "),
            links: [],
          },
          query,
        ),
    )
    .sort(
      (a, b) =>
        a.title.localeCompare(b.title, "ru") || a.id.localeCompare(b.id),
    );
}
export async function loadLibrary(key, epoch, base) {
  const source = new URL("franchise-library/", base).href;
  const response = await fetch(new URL("manifest.json", source), {
    cache: "no-cache",
    credentials: "omit",
    referrerPolicy: "no-referrer",
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok)
    throw new Error(
      "Франшизную папку не удалось загрузить. Повторите попытку.",
    );
  const manifest = await response.json();
  if (
    manifest.schema !== "frchat-library-manifest/1" ||
    manifest.key_epoch !== epoch
  )
    throw new Error(
      "Доступ к франшизной папке обновляется. Обратитесь к администратору.",
    );
  return validateLibrary(
    decodeJson(
      await loadObject(manifest.catalog, manifest, key, [source], base),
    ),
  );
}
export function fileType(d) {
  const ext = (d.ext || "файл").toUpperCase();
  if (/^(mp4|mov|mpg|avi)$/i.test(d.ext)) return `Видео · ${ext}`;
  if (/^(jpg|jpeg|png|tif|tiff|webp)$/i.test(d.ext))
    return `Изображение · ${ext}`;
  if (/^(cdr|ai|eps|psd)$/i.test(d.ext)) return `Макет · ${ext}`;
  if (/^(xlsx?|csv)$/i.test(d.ext)) return `Таблица · ${ext}`;
  if (/^(ttf|otf)$/i.test(d.ext)) return `Шрифт · ${ext}`;
  return ext;
}
