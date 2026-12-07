import { chromium } from "playwright";
import axe from "axe-core";
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { startWorkspacePreview } from "./workspace-preview.mjs";
import { inspectContrast } from "./contrast-check.mjs";
const output = resolve(
  process.env.FRCHAT_QA_OUTPUT ?? ".local/qa/franchise-library",
);
await mkdir(output, { recursive: true });
const { server, url } = await startWorkspacePreview(4195);
const browser = await chromium.launch({
  headless: true,
  ...(process.platform === "win32" ? { channel: "msedge" } : {}),
});
const report = [],
  errors = [];
async function count(page, n) {
  await page.waitForFunction(
    (n) => document.querySelectorAll(".library-card").length === n,
    n,
  );
}
async function inspect(page, name) {
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    ),
    false,
    name + " overflow",
  );
  assert.equal(await page.locator(".main-content h1").count(), 1);
  const contrast = await page.evaluate(inspectContrast);
  assert.deepEqual(
    contrast.failures,
    [],
    name + " contrast " + JSON.stringify(contrast.failures),
  );
  await page.addScriptTag({ content: axe.source });
  const accessibility = await page.evaluate(() =>
    window.axe.run(document, {
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa"] },
    }),
  );
  assert.deepEqual(
    accessibility.violations.map((v) => ({
      id: v.id,
      nodes: v.nodes.map((n) => n.target),
    })),
    [],
    name + " accessibility",
  );
  report.push({ name, minContrast: contrast.minRatio });
}
try {
  for (const width of [390, 430, 1280])
    for (const colorScheme of ["light", "dark"]) {
      const context = await browser.newContext({
        viewport: { width, height: 900 },
        colorScheme,
        bypassCSP: true,
      });
      const page = await context.newPage();
      page.setDefaultTimeout(15000);
      page.on("pageerror", (e) => errors.push(e.message));
      try {
        await page.goto(url + "#/franchise-library/example-contract");
        assert.equal(
          await page.locator(".library-card").count(),
          0,
          "login gate",
        );
        await page.locator("#account-login").selectOption("user1");
        await page.locator("#access-code").fill("qa-reader-password-only");
        await page.getByRole("button", { name: "Открыть FRchat" }).click();
        await page
          .getByRole("heading", {
            name: "Учебный договор с покупателем",
            exact: true,
          })
          .waitFor();
        const original = page.getByRole("link", {
          name: "Открыть оригинал ↗",
          exact: true,
        });
        assert.equal(
          await original.getAttribute("href"),
          "https://example.org/library/example-contract",
        );
        await context.route("https://example.org/**", (r) =>
          r.fulfill({
            contentType: "text/html",
            body: "<title>Synthetic original</title>Original document preview",
          }),
        );
        const popupPromise = page.waitForEvent("popup");
        await original.click();
        const popup = await popupPromise;
        await popup.waitForLoadState();
        assert.match(popup.url(), /example-contract$/);
        await popup.close();
        await page.getByRole("link", { name: "← Во франшизную папку" }).click();
        await count(page, 4);
        assert.equal(
          await page
            .locator(
              'a[href="#/franchise-library"][aria-current="page"]:visible',
            )
            .count(),
          1,
        );
        await inspect(page, `${width}-${colorScheme}-catalog`);
        await page.screenshot({
          path: resolve(output, `${width}-${colorScheme}-catalog.png`),
        });
        await page
          .getByRole("button", { name: "Договоры и шаблоны 2", exact: true })
          .click();
        await count(page, 2);
        assert.match(page.url(), /category=contracts/);
        await page
          .getByRole("searchbox", { name: "Поиск по библиотеке" })
          .fill("видео");
        await count(page, 1);
        await page.reload();
        await count(page, 1);
        assert.equal(
          await page
            .getByRole("searchbox", { name: "Поиск по библиотеке" })
            .inputValue(),
          "видео",
        );
        await page
          .getByRole("searchbox", { name: "Поиск по библиотеке" })
          .fill("несуществующий запрос");
        await count(page, 0);
        await page.getByRole("button", { name: "Сбросить фильтры" }).click();
        await count(page, 4);
        await page
          .locator(".library-card")
          .first()
          .getByRole("button", { name: "Добавить в избранное" })
          .click();
        await page
          .getByRole("button", { name: "Избранное", exact: true })
          .click();
        await count(page, 1);
        await page.reload();
        await count(page, 1);
        await page.locator("#workspace-search").fill("с покупателем");
        await page.getByRole("button", { name: "Найти", exact: true }).click();
        // The favorite view also has one card. Wait for navigation, otherwise a
        // fast browser can satisfy count(1) against that previous screen.
        await page.waitForURL(/#\/feed\?q=/);
        await page
          .getByRole("heading", { name: "Результаты поиска", exact: true })
          .waitFor();
        await count(page, 1);
        assert.match(
          await page.locator(".library-card").innerText(),
          /договор с покупателем/,
        );
        await page.goto(url + "#/documents/instruction/registration");
        await page.locator(".instruction-view").waitFor();
        await page.goto(url + "#/franchise-library/missing");
        await page
          .getByRole("heading", { name: "Документ не найден" })
          .waitFor();
        await page.goto(url + "#/franchise-library");
        await count(page, 4);
        await page
          .getByRole("button", { name: "Забыть код и выйти" })
          .filter({ visible: true })
          .click();
        await page.locator("#access-code").waitFor();
        assert.equal(await page.locator(".library-card").count(), 0);
      } finally {
        await context.close();
      }
    }
  // Failure is visible and retryable; other workspace sections remain usable.
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.route("**/franchise-library/manifest.json", (r) =>
    r.fulfill({ status: 503, body: "Unavailable" }),
  );
  await page.goto(url + "#/franchise-library");
  await page.locator("#access-code").fill("qa-reader-password-only");
  await page.getByRole("button", { name: "Открыть FRchat" }).click();
  await page.getByRole("button", { name: "Повторить загрузку" }).waitFor();
  await page.unroute("**/franchise-library/manifest.json");
  await page.getByRole("button", { name: "Повторить загрузку" }).click();
  await count(page, 4);
  await context.close();
  assert.deepEqual(errors, []);
  await writeFile(
    resolve(output, "report.json"),
    JSON.stringify(
      {
        synthetic: true,
        screens: report,
        errors,
        checks: [
          "anonymous gate",
          "deep link",
          "original popup",
          "category counts",
          "category URL",
          "search",
          "reload",
          "empty results",
          "favorites",
          "global search",
          "existing instruction",
          "missing document",
          "logout",
          "failure and retry",
        ],
      },
      null,
      2,
    ),
  );
  console.log(
    `Library browser QA: ${report.length} desktop/mobile/theme cases; all checks passed.`,
  );
} finally {
  await browser.close();
  await new Promise((r) => server.close(r));
}
