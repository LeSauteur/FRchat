// Read-only import of metadata. Never downloads, moves or changes original files.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { validateLibrary } from "../src/lib/franchise-library.mjs";

export const CATEGORIES = [
  ["franchise", "Управление франшизой"],
  ["opening", "Открытие и развитие офиса"],
  ["management", "Управление офисом"],
  ["hr", "Персонал и мотивация"],
  ["recruitment", "Подбор и адаптация сотрудников"],
  ["education", "Обучение и аттестация"],
  ["agents", "Работа агентов"],
  ["buyers", "Работа с покупателями"],
  ["owners", "Работа с собственниками"],
  ["systems", "CRM и информационные системы"],
  ["legal", "Юридическое сопровождение"],
  ["contracts", "Договоры и шаблоны"],
  ["marketing", "Маркетинг и реклама"],
  ["brand", "Бренд и фирменный стиль"],
  ["finance", "Финансы и отчётность"],
  ["ethics", "Этика и репутация"],
  ["events", "Мероприятия и жизнь сети"],
  ["recognition", "Сертификаты и достижения сети"],
  ["unclassified", "Требует классификации"],
].map(([id, name]) => ({ id, name }));

export function classify(doc) {
  const title = `${doc.title} ${doc.name}`
    .toLocaleLowerCase("ru")
    .replaceAll("ё", "е");
  const path = doc.disk.path.toLocaleLowerCase("ru").replaceAll("ё", "е");
  if (
    /сертификат|благодар|почетн.*грамот/.test(title) ||
    /сертификат|диплом|наград|грамот/.test(path)
  )
    return "recognition";
  // Purpose first. Historical paths only disambiguate generic names and appendices.
  if (
    /фирменный стиль|фирменн.*бланк|гайдлайн|логотип|шрифт|визитк|растяжк|наклейк|баннер|табличк|макет|оформление офис|фото со стоков|картины|мотиваторы/.test(
      title + " " + path,
    ) &&
    !/распечатать визитки/.test(title)
  )
    return "brand";
  if (/этик|репутаци|конфликт/.test(title)) return "ethics";
  if (
    /домианик|domianix|crm|zoom|запись экрана|записать экран|youtube|франшизной папки/.test(
      title,
    )
  )
    return "systems";
  if (
    /договор|дкп|пдкп|акт .*услуг|акт .*обязательств|акт хранения|согласие к|показник|уведомление о бронировании|заявление о цене|соглашение о намерении/.test(
      title,
    ) &&
    !/регламент|условия|порядок|как |организовать/.test(title)
  )
    return "contracts";
  if (
    /собеседован|претендент|ваканси|прием.*работ|приема на работу|регистрации и передачи новых|ввод.*нового|нович|адаптац|отобрать|пригласить агентов|знакомство с офисом/.test(
      title,
    ) ||
    /подбор|поиск персонала|рекрут|набор\s+агент|блок hr/.test(path)
  )
    return /формула миллион/.test(title) ? "unclassified" : "recruitment";
  if (
    /заработн|зарплат|учета задатка|отчетност|отчета|роялти|финанс|депозит|реестр внесения|сопутствующие траты|госпошлин|начислени.*бонус/.test(
      title,
    )
  )
    return "finance";
  if (
    /мотиваци|личные.*уровни|стипенд|система оплаты труда|увольнен|должностн|принятие в партнеры/.test(
      title,
    )
  )
    return "hr";
  if (
    /открыти|выбор.*офиса|выбрать.*офис|оформить офис|арендодатель|егрип|оквэд|ифнс|р21001|p21001|p13001|p14001|усн|usn|оплатить госпошлину/.test(
      title,
    ) ||
    /регистрац.*ип|выбор офиса|поиск офиса/.test(path)
  )
    return "opening";
  if (/юрист|юридич|юротдел|ипоте[кч]|росфинмониторинг/.test(title))
    return "legal";
  if (
    /авито|avitopro|реклам|объявлен|расклейк|интернет ресурс|2гис|2gis|yandex|яндекс|flamp|orgpage|promopult|yell|zoon|br-analytics|google alerts|spr регистрац|отзыв/.test(
      title,
    )
  )
    return "marketing";
  if (/покупател|показы|проведение онлайн показ|клиента.*брокер/.test(title))
    return "buyers";
  if (
    /собственник|продавц|продаже объекта|продвижения объекта|реализации объекта|осмотр.*объект|информацию об объект/.test(
      title,
    )
  )
    return "owners";
  if (
    /франшизн|правообладател|перечень услуг|реферальн|инструкции для.*офис/.test(
      title,
    )
  )
    return "franchise";
  if (
    /корпоратив|риэлт.*пати|собрани|конгресс|ярмарк|поездка|выходные в европе|мбфн|мероприяти|пригласить гостей|фото- и видеоотчет/.test(
      title,
    )
  )
    return "events";
  if (
    /планерк|управлен|руководств|управление агентами|администратор|тайм менеджмент|контроля агент|бизнес.процесс|важные контакты|оргтехник/.test(
      title,
    )
  )
    return "management";
  if (
    /обучен|тест|учебн|аттестац/.test(title) ||
    /большой архив видео|обучение руководителей|система обучения/.test(path)
  )
    return "education";
  if (
    /работа агента|работы агента|план работы агента|выбрать поляну|выбрать тип недвижимости|новой профессии|сформировать базу|провести торг|новостро|застройщик/.test(
      title + " " + path,
    )
  )
    return "agents";
  if (/рабоч.*тетрад.*новичка/.test(path)) return "recruitment";
  if (/управление агентами/.test(path)) return "management";
  return "unclassified";
}
export function effectiveReview(entry = {}) {
  if (entry.resolution?.status)
    return { status: entry.resolution.status, conflict: false, resolved: true };
  const votes = [
    ...new Set(
      Object.values(entry.votes ?? {})
        .map((v) => v.status)
        .filter(Boolean),
    ),
  ];
  return {
    status: votes.length === 1 ? votes[0] : null,
    conflict: votes.length > 1,
    resolved: false,
  };
}
export function exclusion(doc, entry = {}, move = null) {
  const review = effectiveReview(entry);
  // Conflicting live votes are retained unless an arbitrator has resolved them.
  if (review.conflict) return null;
  if (review.status === "DELETE") return "review-delete";
  const retained =
    review.status && !["DELETE", "DUPLICATE"].includes(review.status);
  if (entry.outcome?.status === "DELETED" && !retained)
    return "confirmed-deleted";
  // Reversible quarantine and missing files are not final deletion decisions.
  return null;
}
export function importLibrary(
  manifest,
  decisions,
  moves = [],
  provenance = {},
) {
  const latest = new Map();
  for (const move of moves.filter(
    (m) => m.result === "ok" && ["quarantine", "restore"].includes(m.action),
  )) {
    if (!latest.has(move.id) || latest.get(move.id).ts < move.ts)
      latest.set(move.id, move);
  }
  const rows = [],
    documents = [],
    byResource = new Map(),
    byUrl = new Map();
  const sourceIds = new Set(manifest.documents.map((d) => d.id));
  if (sourceIds.size !== manifest.documents.length)
    throw new Error("Повтор исходного id");
  const unknownDecisions = Object.keys(decisions.files).filter(
    (id) => !sourceIds.has(id),
  );
  if (unknownDecisions.length)
    throw new Error("Решения с неизвестными id: требуется сверка источников");
  for (const doc of manifest.documents) {
    const entry = decisions.files[doc.id] ?? {},
      review = effectiveReview(entry),
      reason = exclusion(doc, entry, latest.get(doc.id));
    const row = {
      source_id: doc.id,
      resource_id: doc.disk.resource_id,
      original_path: doc.history.original_path,
      current_path: doc.disk.path,
      source_name: doc.name,
      review,
      missing_since: doc.disk.missing_since,
      reason,
      action: reason ? "excluded" : "imported",
      target_id: null,
    };
    rows.push(row);
    if (reason) continue;
    const url = doc.disk.public_url || doc.disk.viewer_url;
    const existing =
      (doc.disk.resource_id && byResource.get(doc.disk.resource_id)) ||
      byUrl.get(url);
    const locations = [
      ...new Set(
        [
          doc.disk.path,
          doc.history.original_path,
          ...doc.history.previous_paths,
        ].filter(Boolean),
      ),
    ];
    if (existing) {
      existing.source_ids.push(doc.id);
      existing.locations = [...new Set([...existing.locations, ...locations])];
      row.action = "technical-repeat";
      row.reason = "same-resource-or-url";
      row.target_id = existing.id;
      continue;
    }
    const item = {
      id: doc.id,
      source_ids: [doc.id],
      resource_id: doc.disk.resource_id,
      title: doc.title || doc.name,
      name: doc.name,
      url,
      ext: doc.ext,
      mime: doc.mime,
      category_id: classify(doc),
      tags: doc.tags ?? [],
      locations,
      visibility: "visible",
      outdated: review.status === "UPDATE",
      archived: review.status === "ARCHIVE",
      review_status: review.conflict
        ? "CONFLICT"
        : review.status || "UNREVIEWED",
      source_missing_since: doc.disk.missing_since,
      size: doc.disk.size,
      source_modified: doc.disk.modified,
      supersedes: [],
      merged_into: null,
    };
    documents.push(item);
    row.target_id = item.id;
    if (item.resource_id) byResource.set(item.resource_id, item);
    byUrl.set(url, item);
  }
  const categories = CATEGORIES.filter((c) =>
    documents.some((d) => d.category_id === c.id),
  );
  const catalog = validateLibrary({
    schema: "frchat-library/1",
    imported_at: new Date().toISOString(),
    source_scanned_at: manifest.source.scanned_at,
    categories,
    documents,
  });
  const report = {
    schema: "frchat-library-reconciliation/1",
    provenance,
    source_scanned_at: manifest.source.scanned_at,
    decisions_updated_at: decisions.updated_at,
    source_count: rows.length,
    imported: documents.length,
    excluded: rows.filter((r) => r.action === "excluded").length,
    technical_repeats: rows.filter((r) => r.action === "technical-repeat")
      .length,
    requires_classification: documents.filter(
      (d) => d.category_id === "unclassified",
    ).length,
    categories: categories.map((c) => ({
      ...c,
      count: documents.filter((d) => d.category_id === c.id).length,
    })),
    rows,
  };
  return {
    catalog,
    report,
    private_review: { decisions, moves, source_documents: manifest.documents },
  };
}
if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const [manifestPath, decisionsPath, movesPath, outPath] =
    process.argv.slice(2);
  if (!outPath)
    throw new Error(
      "Usage: node scripts/import-franchise-library.mjs manifest decisions moves output",
    );
  const json = async (p) =>
    JSON.parse((await readFile(p, "utf8")).replace(/^\uFEFF/, ""));
  const result = importLibrary(
    await json(manifestPath),
    await json(decisionsPath),
    (await readFile(movesPath, "utf8"))
      .replace(/^\uFEFF/, "")
      .trim()
      .split(/\r?\n/)
      .filter(Boolean)
      .map(JSON.parse),
  );
  await mkdir(resolve(outPath, ".."), { recursive: true });
  await writeFile(outPath, JSON.stringify(result, null, 2) + "\n", {
    mode: 0o600,
  });
  console.log(JSON.stringify({ ...result.report, rows: undefined }, null, 2));
}
