import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const core = require("../release-core.js");
const realRelease = require("./fixtures/release-v1.2.6.json");

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const REPO = "ShawnLi-code/OfferRouter";

let chromium = null;
try {
  ({ chromium } = require("playwright"));
} catch {
  chromium = null;
}

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
};

let server;
let browser;
let baseUrl;

before(async () => {
  server = http.createServer((req, res) => {
    try {
      const urlPath = decodeURIComponent(new URL(req.url, "http://127.0.0.1").pathname);
      const rel = urlPath === "/" ? "index.html" : urlPath.replace(/^\/+/, "");
      const filePath = path.resolve(ROOT, rel);
      if (!filePath.startsWith(ROOT + path.sep) && filePath !== ROOT) {
        res.writeHead(403);
        res.end("forbidden");
        return;
      }
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        res.writeHead(404);
        res.end("not found");
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
      fs.createReadStream(filePath).pipe(res);
    } catch {
      res.writeHead(500);
      res.end("error");
    }
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}`;
  if (chromium) {
    browser = await chromium.launch({ headless: true });
  }
});

after(async () => {
  if (browser) await browser.close();
  if (server) await new Promise((resolve) => server.close(resolve));
});

function assetName(key, version) {
  const names = {
    "win-setup": `OfferRouter_${version}_x64-setup.exe`,
    "win-msi": `OfferRouter_${version}_x64_en-US.msi`,
    "win-portable": "OfferRouter-portable-x64.exe",
    "win-ai": "OfferRouter-AI-x86_64-pc-windows-msvc.tar.gz",
    "linux-appimage": `OfferRouter_${version}_amd64.AppImage`,
    "linux-deb": `OfferRouter_${version}_amd64.deb`,
    "linux-cli": "OfferRouter-linux-x64",
    "linux-ai": "OfferRouter-AI-x86_64-unknown-linux-gnu.tar.gz",
    "mac-arm": `OfferRouter_${version}_aarch64.dmg`,
    "mac-arm-ai": "OfferRouter-AI-aarch64-apple-darwin.tar.gz",
    "mac-intel": `OfferRouter_${version}_x64.dmg`,
    "mac-intel-ai": "OfferRouter-AI-x86_64-apple-darwin.tar.gz",
  };
  return names[key];
}

const PLATFORM_KEYS = {
  "windows-x64": ["win-setup", "win-msi", "win-portable", "win-ai"],
  "linux-x64": ["linux-appimage", "linux-deb", "linux-cli", "linux-ai"],
  "macos-arm64": ["mac-arm", "mac-arm-ai"],
  "macos-x64": ["mac-intel", "mac-intel-ai"],
};

function sha(tag, key) {
  return require("node:crypto").createHash("sha256").update(`${tag}:${key}`).digest("hex");
}

function makeManifest(tag, platformIds) {
  const version = tag.replace(/^v/i, "");
  const assets = [];
  for (const pid of platformIds) {
    for (const key of PLATFORM_KEYS[pid]) {
      const name = assetName(key, version);
      const url = `https://github.com/${REPO}/releases/download/${tag}/${name}`;
      assets.push({
        name,
        size: 1_000_000 + key.length * 1024,
        url,
        browser_download_url: url,
        sha256: sha(tag, key),
      });
    }
  }
  return {
    tag,
    name: `OfferRouter ${tag}`,
    published_at: "2026-12-24T00:00:00Z",
    html_url: `https://github.com/${REPO}/releases/tag/${tag}`,
    body: `Release ${tag}`,
    assets,
  };
}

function makeState(tag, platformIds) {
  const candidate = core.normalizeManifest(makeManifest(tag, platformIds));
  const merged = core.mergeReleaseState(core.normalizeSiteState(realRelease), candidate, {
    releaseMeta: {
      tag,
      manifestUrl: `https://github.com/${REPO}/releases/download/${tag}/latest.json`,
    },
  });
  assert.equal(merged.ok, true);
  return merged.state;
}

const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };

async function newPage(viewport = { width: 1280, height: 900 }) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  return { context, page };
}

async function routeNoApi(page) {
  await page.route("https://api.github.com/**", (route) =>
    route.fulfill({
      status: 403,
      contentType: "application/json",
      headers: { ...CORS, "x-ratelimit-reset": String(Math.floor(Date.now() / 1000) + 600) },
      body: JSON.stringify({ message: "API rate limit exceeded" }),
    })
  );
}

async function waitForHeroTag(page, tag) {
  await page.waitForFunction(
    (expected) => {
      const el = document.getElementById("hero-os-download");
      return Boolean(el && el.textContent && el.textContent.includes(expected));
    },
    tag,
    { timeout: 5000 }
  );
}

test("browser tests require Playwright (global or local)", { skip: !chromium }, async (t) => {
  assert.ok(browser, "Chromium should be launched");
});

test("baseline v1.2.6 exposes all 12 verified assets in zh/en", { skip: !chromium }, async () => {
  for (const file of ["index.html", "en.html"]) {
    const { context, page } = await newPage();
    try {
      await routeNoApi(page);
      await page.goto(`${baseUrl}/${file}`, { waitUntil: "load" });
      await waitForHeroTag(page, "v1.2.6");

      const summary = await page.evaluate(() => {
        const cards = [...document.querySelectorAll("[data-platform]")].map((card) => ({
          id: card.dataset.platform,
          state: card.dataset.releaseState,
          version: card.querySelector("[data-platform-version]")?.textContent.trim(),
          statusHidden: card.querySelector("[data-platform-status]")?.hidden,
        }));
        const links = [...document.querySelectorAll("[data-asset-key]")].map((a) => ({
          key: a.dataset.assetKey,
          href: a.href,
          version: a.dataset.assetVersion,
          sha: a.dataset.sha256 || "",
        }));
        const specs = [...document.querySelectorAll("[data-spec-name]")].map((el) => ({
          key: el.dataset.specName,
          text: el.textContent.trim(),
        }));
        return {
          cards,
          links,
          specs,
          badge: document.getElementById("nav-version-badge")?.textContent.trim(),
          noteHidden: document.getElementById("download-sync-note")?.hidden,
          bodyText: document.body.innerText,
        };
      });

      assert.equal(summary.badge, "v1.2.6", file);
      assert.equal(summary.noteHidden, true, file);
      assert.equal(summary.cards.length, 4, file);
      for (const card of summary.cards) {
        assert.equal(card.state, "latest", `${file} ${card.id}`);
        assert.equal(card.version, "v1.2.6", `${file} ${card.id}`);
        assert.equal(card.statusHidden, true, `${file} ${card.id}`);
      }
      assert.equal(summary.links.length, 12, file);
      const realSha = new Map(realRelease.assets.map((a) => [a.name, a.sha256]));
      for (const link of summary.links) {
        assert.equal(link.version, "v1.2.6", `${file} ${link.key}`);
        assert.match(link.href, /^https:\/\/github\.com\/ShawnLi-code\/OfferRouter\/releases\/download\/v1\.2\.6\//, `${file} ${link.key}`);
        assert.equal(link.sha.length, 64, `${file} ${link.key}`);
        const name = decodeURIComponent(link.href.split("/").pop());
        assert.equal(link.sha, realSha.get(name), `${file} ${link.key}`);
      }
      const winSetupSpec = summary.specs.find((s) => s.key === "win-setup");
      assert.equal(winSetupSpec.text, "OfferRouter_1.2.6_x64-setup.exe", file);
      assert.equal(summary.bodyText.includes("undefined"), false, file);
    } finally {
      await context.close();
    }
  }
});

test("partial rollout shows real per-platform versions and clear fallback labels in zh/en", { skip: !chromium }, async () => {
  const state = makeState("v1.2.7", ["windows-x64", "linux-x64"]);
  for (const [file, lang] of [
    ["index.html", "zh"],
    ["en.html", "en"],
  ]) {
    const { context, page } = await newPage();
    try {
      await routeNoApi(page);
      await page.route("**/release.json", (route) =>
        route.fulfill({ status: 200, contentType: "application/json", headers: CORS, body: JSON.stringify(state) })
      );
      await page.goto(`${baseUrl}/${file}`, { waitUntil: "load" });
      await waitForHeroTag(page, "v1.2.7");

      const data = await page.evaluate(() => {
        const cards = {};
        for (const card of document.querySelectorAll("[data-platform]")) {
          cards[card.dataset.platform] = {
            state: card.dataset.releaseState,
            version: card.querySelector("[data-platform-version]")?.textContent.trim(),
            statusHidden: card.querySelector("[data-platform-status]")?.hidden,
            statusText: card.querySelector("[data-platform-status]")?.textContent.trim(),
            fallbackClass: card.classList.contains("is-fallback"),
            links: [...card.querySelectorAll("[data-asset-key]")].map((a) => ({
              key: a.dataset.assetKey,
              href: a.href,
              version: a.dataset.assetVersion,
            })),
          };
        }
        return {
          cards,
          heroText: document.getElementById("hero-os-download")?.textContent.trim(),
          heroHref: document.getElementById("hero-os-download")?.href,
          lead: document.getElementById("download-version-lead")?.textContent.trim(),
          winSetupSpec: document.querySelector('[data-spec-name="win-setup"]')?.textContent.trim(),
          winSetupSize: document.querySelector('[data-spec-size="win-setup"]')?.textContent.trim(),
        };
      });

      assert.equal(data.cards["windows-x64"].state, "latest", file);
      assert.equal(data.cards["windows-x64"].version, "v1.2.7", file);
      assert.equal(data.cards["windows-x64"].statusHidden, true, file);
      assert.equal(data.cards["linux-x64"].state, "latest", file);
      assert.equal(data.cards["linux-x64"].version, "v1.2.7", file);
      for (const pid of ["macos-arm64", "macos-x64"]) {
        const card = data.cards[pid];
        assert.equal(card.state, "fallback", `${file} ${pid}`);
        assert.equal(card.version, "v1.2.6", `${file} ${pid}`);
        assert.equal(card.fallbackClass, true, `${file} ${pid}`);
        assert.equal(card.statusHidden, false, `${file} ${pid}`);
        assert.match(card.statusText, lang === "zh" ? /上一可用版 v1\.2\.6/ : /Last available version v1\.2\.6/, `${file} ${pid}`);
        assert.match(card.statusText, lang === "zh" ? /v1\.2\.7/ : /v1\.2\.7/, `${file} ${pid}`);
        for (const link of card.links) {
          assert.equal(link.version, "v1.2.6", `${file} ${pid}/${link.key}`);
          assert.match(link.href, /\/releases\/download\/v1\.2\.6\//, `${file} ${pid}/${link.key}`);
          assert.doesNotMatch(link.href, /v1\.2\.7/, `${file} ${pid}/${link.key}`);
        }
      }
      for (const pid of ["windows-x64", "linux-x64"]) {
        for (const link of data.cards[pid].links) {
          assert.equal(link.version, "v1.2.7", `${file} ${pid}/${link.key}`);
          assert.match(link.href, /\/releases\/download\/v1\.2\.7\//, `${file} ${pid}/${link.key}`);
        }
      }
      assert.match(data.lead, lang === "zh" ? /分平台发布中/ : /rolling out per platform/, file);
      assert.equal(data.winSetupSpec, "OfferRouter_1.2.7_x64-setup.exe", file);
      assert.match(data.winSetupSize, /1\.0 MB|1\.1 MB/, file);
      assert.equal(data.heroHref, `https://github.com/${REPO}/releases/download/v1.2.7/OfferRouter_1.2.7_x64-setup.exe`, file);
      assert.match(data.heroText, lang === "zh" ? /下载 Windows 版 \(v1\.2\.7\)/ : /Download Windows \(v1\.2\.7\)/, file);
    } finally {
      await context.close();
    }
  }
});

test("API immediate refresh reads only trusted latest.json and ignores raw API assets", { skip: !chromium }, async () => {
  const rawApiAssets = makeManifest("v1.2.7", Object.keys(PLATFORM_KEYS)).assets.map((a) => ({
    name: a.name,
    size: a.size,
    browser_download_url: a.browser_download_url,
  }));
  const latestJsonUrl = `https://github.com/${REPO}/releases/download/v1.2.7/latest.json`;
  const trustedManifest = makeManifest("v1.2.7", ["windows-x64", "linux-x64"]);

  const { context, page } = await newPage();
  try {
    await page.route("**/release.json", (route) =>
      route.fulfill({ status: 200, contentType: "application/json", headers: CORS, body: JSON.stringify(realRelease) })
    );
    await page.route("https://api.github.com/**", (route) => {
      const url = route.request().url();
      if (url.endsWith(`/repos/${REPO}/releases/latest`)) {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          headers: CORS,
          body: JSON.stringify({
            tag_name: "v1.2.7",
            name: "OfferRouter v1.2.7",
            published_at: "2026-12-24T00:00:00Z",
            html_url: `https://github.com/${REPO}/releases/tag/v1.2.7`,
            body: "Release v1.2.7",
            assets: [
              { name: "latest.json", size: 1000, browser_download_url: latestJsonUrl },
              ...rawApiAssets,
            ],
          }),
        });
      }
      if (url.endsWith(`/repos/${REPO}`)) {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          headers: CORS,
          body: JSON.stringify({ stargazers_count: 7 }),
        });
      }
      return route.fulfill({ status: 404, contentType: "application/json", headers: CORS, body: "{}" });
    });
    await page.route(latestJsonUrl, (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        headers: CORS,
        body: JSON.stringify(trustedManifest),
      })
    );

    await page.goto(`${baseUrl}/en.html`, { waitUntil: "load" });
    await waitForHeroTag(page, "v1.2.7");

    const data = await page.evaluate(() => ({
      badge: document.getElementById("nav-version-badge")?.textContent.trim(),
      stars: document.getElementById("github-star-count")?.textContent.trim(),
      links: [...document.querySelectorAll("[data-asset-key]")].map((a) => ({
        key: a.dataset.assetKey,
        href: a.href,
        version: a.dataset.assetVersion,
      })),
      cards: Object.fromEntries(
        [...document.querySelectorAll("[data-platform]")].map((card) => [
          card.dataset.platform,
          {
            state: card.dataset.releaseState,
            version: card.querySelector("[data-platform-version]")?.textContent.trim(),
            statusHidden: card.querySelector("[data-platform-status]")?.hidden,
          },
        ])
      ),
      apiCache: sessionStorage.getItem("offerrouter_release_api_v3"),
    }));

    assert.equal(data.badge, "v1.2.7");
    assert.equal(data.stars, "7 Stars");
    assert.equal(data.cards["windows-x64"].version, "v1.2.7");
    assert.equal(data.cards["linux-x64"].version, "v1.2.7");
    assert.equal(data.cards["macos-arm64"].version, "v1.2.6");
    assert.equal(data.cards["macos-arm64"].state, "fallback");
    assert.equal(data.cards["macos-arm64"].statusHidden, false);
    assert.equal(data.cards["macos-x64"].version, "v1.2.6");
    assert.equal(data.cards["macos-x64"].state, "fallback");
    for (const link of data.links) {
      const isMac = link.key.startsWith("mac-");
      assert.equal(link.version, isMac ? "v1.2.6" : "v1.2.7", link.key);
      assert.match(link.href, isMac ? /\/download\/v1\.2\.6\// : /\/download\/v1\.2\.7\//, link.key);
      assert.doesNotMatch(link.href, /OfferRouter_1\.2\.7_aarch64\.dmg|OfferRouter_1\.2\.7_x64\.dmg|OfferRouter_1\.2\.7_.*\.dmg/, link.key);
    }
    assert.ok(data.apiCache, "API cache should be written for rate-limit protection");
    assert.doesNotMatch(data.apiCache, /v1\.2\.7_aarch64\.dmg/);
  } finally {
    await context.close();
  }
});

test("API manifest tag mismatch or missing latest.json never overrides same-origin release.json", { skip: !chromium }, async () => {
  const latestJsonUrl = `https://github.com/${REPO}/releases/download/v1.2.7/latest.json`;
  const { context, page } = await newPage();
  try {
    await page.route("**/release.json", (route) =>
      route.fulfill({ status: 200, contentType: "application/json", headers: CORS, body: JSON.stringify(realRelease) })
    );
    await page.route("https://api.github.com/**", (route) => {
      const url = route.request().url();
      if (url.endsWith(`/repos/${REPO}/releases/latest`)) {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          headers: CORS,
          body: JSON.stringify({
            tag_name: "v1.2.7",
            html_url: `https://github.com/${REPO}/releases/tag/v1.2.7`,
            assets: [
              { name: "latest.json", size: 1000, browser_download_url: latestJsonUrl },
              ...makeManifest("v1.2.7", Object.keys(PLATFORM_KEYS)).assets,
            ],
          }),
        });
      }
      return route.fulfill({ status: 200, contentType: "application/json", headers: CORS, body: "{}" });
    });
    await page.route(latestJsonUrl, (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        headers: CORS,
        body: JSON.stringify(makeManifest("v1.2.6", Object.keys(PLATFORM_KEYS))),
      })
    );

    await page.goto(`${baseUrl}/index.html`, { waitUntil: "load" });
    await waitForHeroTag(page, "v1.2.6");
    await page.waitForTimeout(250);

    const data = await page.evaluate(() => ({
      badge: document.getElementById("nav-version-badge")?.textContent.trim(),
      links: [...document.querySelectorAll("[data-asset-key]")].map((a) => a.href),
      hero: document.getElementById("hero-os-download")?.textContent.trim(),
    }));
    assert.equal(data.badge, "v1.2.6");
    assert.match(data.hero, /v1\.2\.6/);
    assert.equal(data.links.length, 12);
    for (const href of data.links) assert.match(href, /\/download\/v1\.2\.6\//);
  } finally {
    await context.close();
  }
});

test("offline/failed refresh keeps static v1.2.6 links and shows a clear bilingual note", { skip: !chromium }, async () => {
  for (const [file, lang] of [
    ["index.html", "zh"],
    ["en.html", "en"],
  ]) {
    const { context, page } = await newPage();
    try {
      await page.route("**/release.json", (route) =>
        route.fulfill({ status: 500, contentType: "text/plain", headers: CORS, body: "error" })
      );
      await page.route("https://api.github.com/**", (route) => route.abort());
      await page.goto(`${baseUrl}/${file}`, { waitUntil: "load" });
      await page.waitForSelector("#download-sync-note:not([hidden])", { timeout: 5000 });

      const data = await page.evaluate(() => ({
        note: document.getElementById("download-sync-note")?.textContent.trim(),
        links: [...document.querySelectorAll("[data-asset-key]")].map((a) => ({
          key: a.dataset.assetKey,
          href: a.href,
          version: a.dataset.assetVersion,
        })),
        cards: [...document.querySelectorAll("[data-platform]")].map((card) => ({
          id: card.dataset.platform,
          version: card.querySelector("[data-platform-version]")?.textContent.trim(),
          state: card.dataset.releaseState,
        })),
      }));
      assert.match(data.note, lang === "zh" ? /无法刷新发布信息.*v1\.2\.6/ : /Couldn't refresh release info.*v1\.2\.6/, file);
      assert.equal(data.links.length, 12, file);
      for (const link of data.links) {
        assert.equal(link.version, "v1.2.6", `${file} ${link.key}`);
        assert.match(link.href, /^https:\/\/github\.com\/ShawnLi-code\/OfferRouter\/releases\/download\/v1\.2\.6\//, `${file} ${link.key}`);
      }
      for (const card of data.cards) {
        assert.equal(card.version, "v1.2.6", `${file} ${card.id}`);
        assert.equal(card.state, "latest", `${file} ${card.id}`);
      }
    } finally {
      await context.close();
    }
  }
});

test("bilingual narrow viewports have no horizontal overflow with fallback badges", { skip: !chromium }, async () => {
  const state = makeState("v1.2.7", ["windows-x64", "linux-x64"]);
  for (const file of ["index.html", "en.html"]) {
    for (const width of [320, 360, 390]) {
      const { context, page } = await newPage({ width, height: 800 });
      try {
        await routeNoApi(page);
        await page.route("**/release.json", (route) =>
          route.fulfill({ status: 200, contentType: "application/json", headers: CORS, body: JSON.stringify(state) })
        );
        await page.goto(`${baseUrl}/${file}`, { waitUntil: "load" });
        await waitForHeroTag(page, "v1.2.7");
        await page.waitForTimeout(100);

        const result = await page.evaluate(() => {
          const viewport = window.innerWidth;
          const docOverflow = document.documentElement.scrollWidth - viewport;
          const section = document.getElementById("download");
          const offenders = [];
          for (const el of section.querySelectorAll("*")) {
            const style = getComputedStyle(el);
            if (style.display === "none" || style.visibility === "hidden") continue;
            const rect = el.getBoundingClientRect();
            if (rect.width === 0 && rect.height === 0) continue;
            if (rect.right > viewport + 1 || rect.left < -1) {
              offenders.push({
                tag: el.tagName,
                cls: el.className,
                id: el.id,
                left: Math.round(rect.left),
                right: Math.round(rect.right),
              });
            }
          }
          const clippedText = [];
          for (const el of section.querySelectorAll(".dl-status, .dl-version, .dl-spec-list code, .dl-links a")) {
            if (el.hidden || getComputedStyle(el).display === "none") continue;
            if (el.scrollWidth > el.clientWidth + 1) {
              clippedText.push({ cls: el.className, key: el.dataset.assetKey || el.dataset.platformVersion || "", text: el.textContent.trim() });
            }
          }
          const visibleLinks = [...section.querySelectorAll("[data-asset-key]")].filter((a) => {
            const r = a.getBoundingClientRect();
            return r.width > 0 && r.height > 0;
          }).length;
          return {
            viewport,
            docOverflow,
            bodyOverflow: document.body.scrollWidth - viewport,
            offenders: offenders.slice(0, 8),
            clippedText,
            visibleLinks,
            statusVisible: [...section.querySelectorAll(".dl-status")].filter((el) => !el.hidden).length,
          };
        });

        assert.ok(result.docOverflow <= 1, `${file}@${width}: doc overflow ${result.docOverflow}px ${JSON.stringify(result.offenders)}`);
        assert.ok(result.bodyOverflow <= 1, `${file}@${width}: body overflow ${result.bodyOverflow}px`);
        assert.deepEqual(result.offenders, [], `${file}@${width}: ${JSON.stringify(result.offenders)}`);
        assert.deepEqual(result.clippedText, [], `${file}@${width}: ${JSON.stringify(result.clippedText)}`);
        assert.equal(result.visibleLinks, 12, `${file}@${width}: all 12 asset links visible`);
        assert.equal(result.statusVisible, 2, `${file}@${width}: two macOS fallback notices visible`);
      } finally {
        await context.close();
      }
    }
  }
});
