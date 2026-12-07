import React from "react";
import {
  fileType,
  libraryDocuments,
  libraryFavoriteId,
  visibleLibraryDocuments,
} from "../lib/franchise-library.mjs";

export function LibraryCards({
  library,
  query = "",
  category = "",
  favorites = null,
  favoriteIds,
  toggle,
}: any) {
  const found = libraryDocuments(library, query, category, favorites);
  return (
    <>
      {found.map((d: any) => (
        <article className="document-card library-card" key={d.id}>
          <div className="document-card-top">
            <span className="document-type">{fileType(d)}</span>
            <button
              type="button"
              className={`favorite-button compact ${favoriteIds.includes(libraryFavoriteId(d.id)) ? "selected" : ""}`}
              aria-pressed={favoriteIds.includes(libraryFavoriteId(d.id))}
              aria-label={
                favoriteIds.includes(libraryFavoriteId(d.id))
                  ? "Удалить из избранного"
                  : "Добавить в избранное"
              }
              onClick={() => toggle(libraryFavoriteId(d.id))}
            >
              <svg
                width="21"
                height="21"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                aria-hidden="true"
              >
                <path d="m12 3 2.8 5.7 6.3.9-4.5 4.4 1.1 6.2-5.7-3-5.7 3 1.1-6.2L3 9.6l6.2-.9Z" />
              </svg>
            </button>
          </div>
          <h3>
            <a href={`#/franchise-library/${encodeURIComponent(d.id)}`}>
              {d.title}
            </a>
          </h3>
          <p>
            {library.categories.find((c: any) => c.id === d.category_id)?.name}
          </p>
          {d.outdated && (
            <span className="document-state outdated">Требует обновления</span>
          )}
          {d.archived && (
            <span className="document-state">Архивный материал</span>
          )}
          {d.source_missing_since && (
            <p className="catalog-note">
              Доступность оригинала требует проверки. Ссылка сохранена из
              источника.
            </p>
          )}
          <a
            className="document-open"
            href={d.url}
            target="_blank"
            rel="noopener noreferrer"
            referrerPolicy="no-referrer"
          >
            Открыть оригинал ↗
          </a>
        </article>
      ))}
    </>
  );
}
export function FranchiseLibrary({
  library,
  error,
  retry,
  filters,
  onFilters,
  documentId,
  favoriteIds,
  toggle,
}: any) {
  if (!library)
    return (
      <section className="documents-view">
        <header className="catalog-heading">
          <h1>Франшизная папка</h1>
        </header>
        <p role="status">{error || "Загружаем библиотеку…"}</p>
        {error && (
          <button className="primary" onClick={retry}>
            Повторить загрузку
          </button>
        )}
      </section>
    );
  const all = visibleLibraryDocuments(library),
    found = libraryDocuments(
      library,
      filters.q,
      filters.categories[0] || "",
      filters.favorites ? favoriteIds : null,
    );
  const selected = documentId && all.find((d: any) => d.id === documentId);
  if (documentId)
    return (
      <section className="documents-view">
        <a className="document-open" href="#/franchise-library">
          ← Во франшизную папку
        </a>
        <header className="catalog-heading">
          <h1>{selected ? selected.title : "Документ не найден"}</h1>
        </header>
        {selected ? (
          <>
            <p className="catalog-note">
              {fileType(selected)} ·{" "}
              {
                library.categories.find(
                  (c: any) => c.id === selected.category_id,
                )?.name
              }
            </p>
            <p className="catalog-note">{selected.name}</p>
            {selected.outdated && (
              <p className="notice">
                В ревизии отмечена необходимость обновления.
              </p>
            )}
            {selected.archived && (
              <p className="notice">
                Архивный материал. Актуальность не подтверждена.
              </p>
            )}
            {selected.source_missing_since && (
              <p className="notice">
                Файл отсутствует в публичной папке источника. Ссылка сохранена;
                доступность требует проверки.
              </p>
            )}
            <a
              className="primary library-original"
              href={selected.url}
              target="_blank"
              rel="noopener noreferrer"
              referrerPolicy="no-referrer"
            >
              Открыть оригинал ↗
            </a>
          </>
        ) : (
          <p>Материал скрыт, удалён из каталога или ссылка устарела.</p>
        )}
      </section>
    );
  return (
    <section className="documents-view franchise-library">
      <header className="catalog-heading">
        <span className="eyebrow">БАЗА ЗНАНИЙ ФРАНШИЗЫ</span>
        <h1>Франшизная папка</h1>
        <p>
          Документы, шаблоны и рабочие материалы Домиан — по задачам, без
          вложенных папок.
        </p>
      </header>
      <label className="catalog-search">
        Поиск по библиотеке
        <input
          type="search"
          value={filters.q}
          onChange={(e) => onFilters({ ...filters, q: e.target.value })}
          placeholder="Название, тип файла или рабочее слово"
        />
      </label>
      <nav className="workspace-subnav" aria-label="Вид библиотеки">
        <button
          aria-pressed={!filters.favorites}
          onClick={() => onFilters({ ...filters, favorites: false })}
        >
          Все материалы
        </button>
        <button
          aria-pressed={filters.favorites}
          onClick={() => onFilters({ ...filters, favorites: true })}
        >
          Избранное
        </button>
      </nav>
      <div className="documents-layout">
        <nav
          className="document-categories"
          aria-label="Категории франшизной папки"
        >
          <button
            className={!filters.categories.length ? "selected" : ""}
            aria-pressed={!filters.categories.length}
            onClick={() => onFilters({ ...filters, categories: [] })}
          >
            Все документы <span>{all.length}</span>
          </button>
          {library.categories
            .filter((c: any) => all.some((d: any) => d.category_id === c.id))
            .map((c: any) => (
              <button
                key={c.id}
                className={filters.categories[0] === c.id ? "selected" : ""}
                aria-pressed={filters.categories[0] === c.id}
                onClick={() => onFilters({ ...filters, categories: [c.id] })}
              >
                {c.name}
                <span>
                  {all.filter((d: any) => d.category_id === c.id).length}
                </span>
              </button>
            ))}
        </nav>
        <div className="document-results">
          <div className="section-heading">
            <h2>
              {library.categories.find(
                (c: any) => c.id === filters.categories[0],
              )?.name || "Все документы"}
            </h2>
            <span className="muted" role="status">
              Найдено: {found.length}
            </span>
          </div>
          {found.length ? (
            <LibraryCards
              library={library}
              query={filters.q}
              category={filters.categories[0] || ""}
              favorites={filters.favorites ? favoriteIds : null}
              favoriteIds={favoriteIds}
              toggle={toggle}
            />
          ) : (
            <div className="catalog-empty">
              <h3>Документы не найдены</h3>
              <p>Измените запрос или выберите другую категорию.</p>
              <button
                onClick={() =>
                  onFilters({
                    ...filters,
                    q: "",
                    categories: [],
                    favorites: false,
                  })
                }
              >
                Сбросить фильтры
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
