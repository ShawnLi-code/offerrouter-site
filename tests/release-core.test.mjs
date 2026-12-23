import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const core = require("../release-core.js");
const sync = require("../scripts/sync-release.js");
const realRelease = require("./fixtures/release-v1.2.6.json");

const REPO = "ShawnLi-code/OfferRouter";
const ALL_PLATFORMS = ["windows-x64", "linux-x64", "macos-arm64", "macos-x64"];
const PLATFORM_KEYS = {
  "windows-x64": ["win-setup", "win-msi", "win-portable", "win-ai"],
  "linux-x64": ["linux-appimage", "linux-deb", "linux-cli", "linux-ai"],
  "macos-arm64": ["mac-arm", "mac-arm-ai"],
  "macos-x64": ["mac-intel", "mac-intel-ai"],
};

const ASSET_NAME = {
  "win-setup": (v) => `OfferRouter_${v}_x64-setup.exe`,
  "win-msi": (v) => `OfferRouter_${v}_x64_en-US.msi`,
  "win-portable": () => "OfferRouter-portable-x64.exe",
  "win-ai": () => "OfferRouter-AI-x86_64-pc-windows-msvc.tar.gz",
  "linux-appimage": (v) => `OfferRouter_${v}_amd64.AppImage`,
  "linux-deb": (v) => `OfferRouter_${v}_amd64.deb`,
  "linux-cli": () => "OfferRouter-linux-x64",
  "linux-ai": () => "OfferRouter-AI-x86_64-unknown-linux-gnu.tar.gz",
  "mac-arm": (v) => `OfferRouter_${v}_aarch64.dmg`,
  "mac-arm-ai": () => "OfferRouter-AI-aarch64-apple-darwin.tar.gz",
  "mac-intel": (v) => `OfferRouter_${v}_x64.dmg`,
  "mac-intel-ai": () => `OfferRouter-AI-x86_64-apple-darwin.tar.gz`,
};

function fakeSha(tag, key) {
  return crypto.createHash("sha256").update(`${tag}:${key}`).digest("hex");
}

function makeAsset(tag, key, overrides = {}) {
  const version = tag.replace(/^v/i, "");
  const name = ASSET_NAME[key](version);
  const url = `https://github.com/${REPO}/releases/download/${tag}/${name}`;
  return {
    name,
    size: 1_000_000 + key.length * 1024,
    url,
    browser_download_url: url,
    sha256: fakeSha(tag, key),
    ...overrides,
  };
}

function makeManifest(tag, platformIds, options = {}) {
  const version = tag.replace(/^v/i, "");
  const assets = [];
  for (const pid of platformIds) {
    for (const key of PLATFORM_KEYS[pid]) {
      if (options.omit && options.omit.includes(key)) continue;
      assets.push(makeAsset(tag, key, options.assetOverrides?.[key]));
    }
  }
  const manifest = {
    tag,
    name: `OfferRouter ${tag}`,
    published_at: "2026-12-24T00:00:00Z",
    html_url: `https://github.com/${REPO}/releases/tag/${tag}`,
    body: `Release ${tag}`,
    assets: options.assets ? assets.concat(options.assets) : assets,
  };
  if (options.noTag) delete manifest.tag;
  if (options.versionOnly) {
    delete manifest.tag;
    manifest.version = version;
  }
  return manifest;
}

function baseState() {
  return core.normalizeSiteState(realRelease);
}

function merge(prev, manifest, meta = {}) {
  const candidate = core.normalizeManifest(manifest);
  return core.mergeReleaseState(prev, candidate, {
    releaseMeta: {
      tag: candidate.ok ? candidate.tag : "",
      manifestUrl: candidate.ok
        ? `https://github.com/${REPO}/releases/download/${candidate.tag}/latest.json`
        : "",
      ...meta,
    },
  });
}

function assertAllUrlsTrusted(state) {
  for (const [pid, platform] of Object.entries(state.platforms)) {
    for (const [key, asset] of Object.entries(platform.assets)) {
      assert.ok(
        core.isTrustedDownloadUrl(asset.url, platform.tag, REPO, asset.name),
        `untrusted URL for ${pid}/${key}: ${asset.url}`
      );
    }
  }
}

function countPlatformAssets(state) {
  return Object.values(state.platforms).reduce((n, p) => n + Object.keys(p.assets).length, 0);
}

function assertTopLevelMatchesGlobalTag(state) {
  const expectedKeys = [];
  for (const pid of ALL_PLATFORMS) {
    const p = state.platforms[pid];
    if (p && p.tag === state.tag) expectedKeys.push(...PLATFORM_KEYS[pid]);
  }
  assert.equal(state.assets.length, expectedKeys.length, "top-level assets count must match global-tag groups");
  for (const asset of state.assets) {
    assert.ok(
      core.isTrustedDownloadUrl(asset.url, state.tag, REPO, asset.name),
      `top-level asset must belong to global tag ${state.tag}: ${asset.url}`
    );
  }
  const topNames = new Set(state.assets.map((a) => a.name));
  for (const [pid, p] of Object.entries(state.platforms)) {
    if (p.tag !== state.tag) {
      for (const asset of Object.values(p.assets)) {
        assert.equal(topNames.has(asset.name), false, `${pid} old asset ${asset.name} leaked into top-level assets`);
      }
    }
  }
}

function jsonResponse(status, body, headers = {}) {
  const text = typeof body === "string" ? body : JSON.stringify(body);
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (name) => headers[String(name).toLowerCase()] ?? null },
    json: async () => JSON.parse(text),
    text: async () => text,
  };
}

async function runSync(prevState, fetchImpl) {
  let written = null;
  const prevText =
    prevState === null ? "" : typeof prevState === "string" ? prevState : `${JSON.stringify(prevState, null, 2)}\n`;
  const result = await sync.syncRelease({
    token: "",
    releasePath: "release.json",
    readFile: () => prevText,
    writeFile: (_path, data) => {
      written = data;
    },
    fetchImpl,
    sleep: async () => {},
    attempts: 1,
  });
  return { result, written, prevText };
}

test("legacy flat release.json migrates to four complete platform groups with 12 verified assets", () => {
  const legacy = { ...realRelease };
  delete legacy.platforms;
  const state = core.normalizeSiteState(legacy);
  assert.ok(state);
  assert.equal(state.tag, "v1.2.6");
  assert.deepEqual(Object.keys(state.platforms), ALL_PLATFORMS);
  assert.equal(state.assets.length, 12);
  const originalSha = new Map(realRelease.assets.map((a) => [a.name, a.sha256]));
  for (const asset of state.assets) {
    assert.equal(asset.sha256, originalSha.get(asset.name), `sha mismatch for ${asset.name}`);
  }
  for (const platform of Object.values(state.platforms)) {
    assert.equal(platform.tag, "v1.2.6");
    assert.equal(platform.complete, true);
  }
  assertAllUrlsTrusted(state);
});

test("classifyAsset recognizes all 12 platform assets and rejects unknown files", () => {
  const tag = "v1.2.6";
  const keys = ALL_PLATFORMS.flatMap((pid) => PLATFORM_KEYS[pid]);
  for (const key of keys) {
    const name = ASSET_NAME[key]("1.2.6");
    assert.equal(core.classifyAsset(name), key, name);
  }
  assert.equal(core.classifyAsset("latest.json"), null);
  assert.equal(core.classifyAsset("OfferRouter_1.2.6_x64-setup.exe.blockmap"), null);
  assert.equal(core.classifyAsset("source.tar.gz"), null);
  assert.equal(core.classifyAsset("OfferRouter-AI-riscv64-unknown-linux-gnu.tar.gz"), null);
  assert.ok(tag);
});

test("complete new manifest updates all four platforms and preserves checksums", () => {
  const prev = baseState();
  const manifest = makeManifest("v1.2.7", ALL_PLATFORMS);
  const merged = merge(prev, manifest);
  assert.equal(merged.ok, true);
  assert.equal(merged.changed, true);
  const state = merged.state;
  assert.equal(state.tag, "v1.2.7");
  assert.equal(state.assets.length, 12);
  assertTopLevelMatchesGlobalTag(state);
  for (const pid of ALL_PLATFORMS) {
    assert.equal(state.platforms[pid].tag, "v1.2.7");
    for (const key of PLATFORM_KEYS[pid]) {
      const asset = state.platforms[pid].assets[key];
      assert.equal(asset.sha256, fakeSha("v1.2.7", key));
      assert.match(asset.url, /\/releases\/download\/v1\.2\.7\//);
    }
  }
  assert.match(state.manifest_url, /\/releases\/download\/v1\.2\.7\/latest\.json$/);
  assertAllUrlsTrusted(state);
});

test("partial rollout keeps missing platforms on the last available version with old links and checksums", () => {
  const prev = baseState();
  const manifest = makeManifest("v1.2.7", ["windows-x64", "linux-x64"]);
  const merged = merge(prev, manifest);
  assert.equal(merged.ok, true);
  const state = merged.state;
  assert.equal(state.tag, "v1.2.7");
  assert.equal(state.platforms["windows-x64"].tag, "v1.2.7");
  assert.equal(state.platforms["linux-x64"].tag, "v1.2.7");
  assert.equal(state.platforms["macos-arm64"].tag, "v1.2.6");
  assert.equal(state.platforms["macos-x64"].tag, "v1.2.6");
  // Legacy top-level assets only expose complete groups matching the global tag.
  assert.equal(state.assets.length, 8);
  assert.equal(countPlatformAssets(state), 12);
  assertTopLevelMatchesGlobalTag(state);
  assert.equal(state.platforms["macos-arm64"].assets["mac-arm"].sha256, prev.platforms["macos-arm64"].assets["mac-arm"].sha256);
  assert.equal(state.platforms["macos-x64"].assets["mac-intel-ai"].sha256, prev.platforms["macos-x64"].assets["mac-intel-ai"].sha256);
  assert.match(state.platforms["macos-arm64"].assets["mac-arm"].url, /v1\.2\.6\/OfferRouter_1\.2\.6_aarch64\.dmg$/);
  assert.doesNotMatch(JSON.stringify(state.platforms["macos-arm64"]), /v1\.2\.7/);
  assert.doesNotMatch(JSON.stringify(state.platforms["macos-x64"]), /v1\.2\.7/);
  assertAllUrlsTrusted(state);
});

test("incomplete platform group is rejected as a whole, never exposing partial packages", () => {
  const prev = baseState();
  const manifest = makeManifest("v1.2.8", ["windows-x64", "linux-x64", "macos-arm64", "macos-x64"], {
    omit: ["win-ai"],
  });
  const candidate = core.normalizeManifest(manifest);
  assert.equal(candidate.ok, true);
  assert.equal(candidate.groups["windows-x64"].complete, false);
  assert.deepEqual(candidate.groups["windows-x64"].missing, ["win-ai"]);
  const merged = core.mergeReleaseState(prev, candidate, {
    releaseMeta: { tag: "v1.2.8", manifestUrl: sync.manifestUrlForTag("v1.2.8") },
  });
  assert.equal(merged.ok, true);
  const state = merged.state;
  assert.equal(state.tag, "v1.2.8");
  assert.equal(state.platforms["windows-x64"].tag, "v1.2.6");
  assert.equal(state.platforms["windows-x64"].assets["win-setup"].url, prev.platforms["windows-x64"].assets["win-setup"].url);
  assert.equal(state.platforms["windows-x64"].assets["win-setup"].sha256, prev.platforms["windows-x64"].assets["win-setup"].sha256);
  assert.doesNotMatch(JSON.stringify(state.platforms["windows-x64"]), /v1\.2\.8/);
  for (const pid of ["linux-x64", "macos-arm64", "macos-x64"]) {
    assert.equal(state.platforms[pid].tag, "v1.2.8");
  }
  assert.equal(state.assets.length, 8);
  assert.equal(countPlatformAssets(state), 12);
  assertTopLevelMatchesGlobalTag(state);
  assertAllUrlsTrusted(state);
});

test("out-of-order staged updates never roll back global tag or any platform", () => {
  let state = baseState();

  let merged = merge(state, makeManifest("v1.2.7", ALL_PLATFORMS));
  assert.equal(merged.ok, true);
  state = merged.state;
  for (const pid of ALL_PLATFORMS) assert.equal(state.platforms[pid].tag, "v1.2.7");

  merged = merge(state, makeManifest("v1.2.8", ["windows-x64"]));
  assert.equal(merged.ok, true);
  state = merged.state;
  assert.equal(state.tag, "v1.2.8");
  assert.equal(state.platforms["windows-x64"].tag, "v1.2.8");
  assert.equal(state.platforms["linux-x64"].tag, "v1.2.7");
  assert.equal(state.platforms["macos-arm64"].tag, "v1.2.7");
  assert.equal(state.platforms["macos-x64"].tag, "v1.2.7");

  const beforeStale = JSON.stringify(state);
  merged = merge(state, makeManifest("v1.2.7", ALL_PLATFORMS));
  assert.equal(merged.ok, false);
  assert.equal(merged.reason, "rollback-tag");
  assert.equal(JSON.stringify(merged.state), beforeStale);

  merged = merge(state, makeManifest("v1.2.8", ["macos-arm64"]));
  assert.equal(merged.ok, true);
  state = merged.state;
  assert.equal(state.platforms["windows-x64"].tag, "v1.2.8");
  assert.equal(state.platforms["macos-arm64"].tag, "v1.2.8");
  assert.equal(state.platforms["linux-x64"].tag, "v1.2.7");
  assert.equal(state.platforms["macos-x64"].tag, "v1.2.7");

  merged = merge(state, makeManifest("v1.2.9", ["macos-x64"]));
  assert.equal(merged.ok, true);
  state = merged.state;
  assert.equal(state.tag, "v1.2.9");
  assert.equal(state.platforms["windows-x64"].tag, "v1.2.8");
  assert.equal(state.platforms["linux-x64"].tag, "v1.2.7");
  assert.equal(state.platforms["macos-arm64"].tag, "v1.2.8");
  assert.equal(state.platforms["macos-x64"].tag, "v1.2.9");
  assert.equal(state.assets.length, 2);
  assert.equal(countPlatformAssets(state), 12);
  assertTopLevelMatchesGlobalTag(state);
  assertAllUrlsTrusted(state);

  const beforeOld = JSON.stringify(state);
  merged = merge(state, makeManifest("v1.2.8", ALL_PLATFORMS));
  assert.equal(merged.ok, false);
  assert.equal(merged.reason, "rollback-tag");
  assert.equal(JSON.stringify(merged.state), beforeOld);
});

test("same-tag manifest updates can add groups but never remove or downgrade existing groups", () => {
  let state = baseState();
  state = merge(state, makeManifest("v1.2.8", ["windows-x64"])).state;
  assert.equal(state.platforms["windows-x64"].tag, "v1.2.8");
  assert.equal(state.platforms["macos-arm64"].tag, "v1.2.6");

  state = merge(state, makeManifest("v1.2.8", ["windows-x64", "macos-arm64"])).state;
  assert.equal(state.platforms["macos-arm64"].tag, "v1.2.8");

  // A later partial latest.json update for the same tag omits macos-arm64.
  state = merge(state, makeManifest("v1.2.8", ["linux-x64"])).state;
  assert.equal(state.platforms["windows-x64"].tag, "v1.2.8");
  assert.equal(state.platforms["macos-arm64"].tag, "v1.2.8");
  assert.equal(state.platforms["linux-x64"].tag, "v1.2.8");
  assert.equal(state.platforms["macos-x64"].tag, "v1.2.6");
  assert.equal(state.assets.length, 10);
  assert.equal(countPlatformAssets(state), 12);
  assertTopLevelMatchesGlobalTag(state);
});

test("manifest with zero complete groups is rejected and does not advance the global tag", () => {
  const prev = baseState();
  const manifest = makeManifest("v1.2.9", ["windows-x64"], { omit: ["win-ai"] });
  const candidate = core.normalizeManifest(manifest);
  assert.equal(candidate.completeCount, 0);
  const merged = core.mergeReleaseState(prev, candidate, { releaseMeta: { tag: "v1.2.9" } });
  assert.equal(merged.ok, false);
  assert.equal(merged.reason, "no-complete-platform");
  assert.equal(merged.state.tag, "v1.2.6");
  assert.equal(merged.state.platforms["windows-x64"].tag, "v1.2.6");
});

test("untrusted URLs, tag mismatches and malformed manifests are rejected", () => {
  const prev = baseState();
  const tag = "v1.2.9";
  const goodUrl = `https://github.com/${REPO}/releases/download/${tag}/OfferRouter_1.2.9_x64-setup.exe`;
  const name = "OfferRouter_1.2.9_x64-setup.exe";
  assert.equal(core.isTrustedDownloadUrl(goodUrl, tag, REPO, name), true);
  assert.equal(core.isTrustedDownloadUrl(goodUrl.replace("https://", "http://"), tag, REPO, name), false);
  assert.equal(core.isTrustedDownloadUrl(goodUrl.replace("github.com", "raw.githubusercontent.com"), tag, REPO, name), false);
  assert.equal(core.isTrustedDownloadUrl(goodUrl.replace(REPO, "Other/Repo"), tag, REPO, name), false);
  assert.equal(core.isTrustedDownloadUrl(goodUrl.replace("/v1.2.9/", "/v1.2.6/"), tag, REPO, name), false);
  assert.equal(core.isTrustedDownloadUrl(goodUrl.replace(name, "other.exe"), tag, REPO, name), false);
  assert.equal(core.isTrustedDownloadUrl("javascript:alert(1)", tag, REPO, name), false);
  assert.equal(core.isTrustedDownloadUrl("https://github.com.evil.test/ShawnLi-code/OfferRouter/releases/download/v1.2.9/x", tag, REPO), false);

  const mismatched = core.normalizeManifest(makeManifest("v1.2.8", ALL_PLATFORMS), { expectedTag: "v1.2.9" });
  assert.equal(mismatched.ok, false);
  assert.equal(mismatched.reason, "tag-mismatch");

  const poisoned = makeManifest("v1.2.9", ALL_PLATFORMS, {
    assetOverrides: {
      "win-setup": { url: "javascript:alert(1)", browser_download_url: "javascript:alert(1)" },
      "mac-arm": {
        url: "https://raw.githubusercontent.com/ShawnLi-code/OfferRouter/main/OfferRouter_1.2.9_aarch64.dmg",
        browser_download_url: "https://raw.githubusercontent.com/ShawnLi-code/OfferRouter/main/OfferRouter_1.2.9_aarch64.dmg",
      },
    },
  });
  const cand = core.normalizeManifest(poisoned);
  assert.equal(cand.ok, true);
  assert.equal(cand.groups["windows-x64"].complete, false);
  assert.equal(cand.groups["macos-arm64"].complete, false);
  const merged = core.mergeReleaseState(prev, cand, { releaseMeta: { tag: "v1.2.9" } });
  assert.equal(merged.ok, true);
  assert.equal(merged.state.platforms["windows-x64"].tag, "v1.2.6");
  assert.equal(merged.state.platforms["macos-arm64"].tag, "v1.2.6");
  assert.equal(merged.state.platforms["linux-x64"].tag, "v1.2.9");
  assert.doesNotMatch(JSON.stringify(merged.state), /javascript:|raw\.githubusercontent/);

  const badManifest = core.mergeReleaseState(prev, { tag: "" }, {});
  assert.equal(badManifest.ok, false);
  assert.equal(badManifest.state.tag, "v1.2.6");

  const badHtml = core.normalizeSiteState({
    ...realRelease,
    html_url: "javascript:alert(1)",
  });
  assert.equal(badHtml.html_url, `https://github.com/${REPO}/releases/tag/v1.2.6`);
});

test("checksum information is preserved from sha256/digest and never fabricated", () => {
  const digestHex = fakeSha("v1.2.9", "win-ai");
  const manifest = makeManifest("v1.2.9", ["windows-x64"]);
  for (const asset of manifest.assets) {
    if (asset.name.endsWith("x64-setup.exe")) {
      delete asset.sha256;
      asset.digest = `sha256:${fakeSha("v1.2.9", "win-setup").toUpperCase()}`;
    }
    if (asset.name.includes("portable")) {
      delete asset.sha256;
    }
    if (asset.name.includes("windows-msvc")) {
      asset.sha256 = digestHex;
    }
  }
  const cand = core.normalizeManifest(manifest);
  assert.equal(cand.ok, true);
  const assets = cand.groups["windows-x64"].assets;
  assert.equal(assets["win-setup"].sha256, fakeSha("v1.2.9", "win-setup"));
  assert.equal(assets["win-ai"].sha256, digestHex);
  assert.equal(Object.prototype.hasOwnProperty.call(assets["win-portable"], "sha256"), false);
  assert.equal(core.normalizeSha("not-a-sha"), "");
});

test("normalizeSiteState drops incomplete/invalid platform records", () => {
  const raw = JSON.parse(JSON.stringify(realRelease));
  raw.tag = "v1.2.7";
  raw.platforms["windows-x64"].tag = "v1.2.7";
  for (const asset of Object.values(raw.platforms["windows-x64"].assets)) {
    asset.url = asset.url.replace("/v1.2.6/", "/v1.2.7/");
    asset.browser_download_url = asset.url;
  }
  delete raw.platforms["windows-x64"].assets["win-ai"];
  raw.platforms["macos-arm64"].tag = "v1.2.8"; // newer than global tag -> invalid
  const state = core.normalizeSiteState(raw);
  assert.ok(state);
  assert.equal(state.platforms["windows-x64"], undefined);
  assert.equal(state.platforms["macos-arm64"], undefined);
  assert.equal(state.platforms["linux-x64"].tag, "v1.2.6");
  assert.equal(state.platforms["macos-x64"].tag, "v1.2.6");
});

test("mergeSiteState never downgrades a platform or global tag from a lagging same-tag payload", () => {
  const prev = merge(baseState(), makeManifest("v1.2.7", ALL_PLATFORMS)).state;
  const lagging = JSON.parse(JSON.stringify(prev));
  // Simulate a same-global-tag payload where a platform is still on the old version.
  const oldMac = baseState().platforms["macos-arm64"];
  lagging.platforms["macos-arm64"] = oldMac;
  const merged = core.mergeSiteState(prev, lagging);
  assert.equal(merged.ok, true);
  assert.equal(merged.state.tag, "v1.2.7");
  assert.equal(merged.state.platforms["macos-arm64"].tag, "v1.2.7");

  const older = merge(baseState(), makeManifest("v1.2.7", ALL_PLATFORMS)).state;
  const rollback = JSON.parse(JSON.stringify(baseState()));
  const rejected = core.mergeSiteState(older, rollback);
  assert.equal(rejected.ok, false);
  assert.equal(rejected.reason, "rollback-tag");
  assert.equal(rejected.state.tag, "v1.2.7");
  assert.equal(rejected.state.platforms["windows-x64"].tag, "v1.2.7");
});

test("sync script: API rate limit falls back to trusted latest.json redirect (no raw assets)", async () => {
  const prev = baseState();
  const manifest = makeManifest("v1.2.7", ["windows-x64", "linux-x64"]);
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(url);
    if (url.includes("api.github.com")) {
      return jsonResponse(403, { message: "API rate limit exceeded" }, { "x-ratelimit-reset": "9999999999" });
    }
    if (url === sync.LATEST_MANIFEST_REDIRECT) return jsonResponse(200, manifest);
    throw new Error(`unexpected fetch ${url}`);
  };
  const { result, written } = await runSync(prev, fetchImpl);
  assert.equal(result.status, "updated");
  assert.ok(written);
  const next = JSON.parse(written);
  assert.equal(next.tag, "v1.2.7");
  assert.equal(next.platforms["windows-x64"].tag, "v1.2.7");
  assert.equal(next.platforms["linux-x64"].tag, "v1.2.7");
  assert.equal(next.platforms["macos-arm64"].tag, "v1.2.6");
  assert.equal(next.platforms["macos-x64"].tag, "v1.2.6");
  assert.equal(next.assets.length, 8);
  assert.equal(countPlatformAssets(next), 12);
  assertTopLevelMatchesGlobalTag(next);
  assert.ok(calls.includes(sync.LATEST_MANIFEST_REDIRECT));
});

test("sync script: raw API assets are ignored when latest.json is missing", async () => {
  const prev = baseState();
  const relJson = {
    tag_name: "v1.2.7",
    name: "OfferRouter v1.2.7",
    published_at: "2026-12-24T00:00:00Z",
    html_url: `https://github.com/${REPO}/releases/tag/v1.2.7`,
    body: "raw release",
    // Raw API asset list contains unfinished/untrusted packages; must not be used.
    assets: makeManifest("v1.2.7", ALL_PLATFORMS).assets,
  };
  const fetchImpl = async (url) => {
    if (url.endsWith(`/repos/${REPO}`)) return jsonResponse(200, { stargazers_count: 9 });
    if (url.endsWith(`/repos/${REPO}/releases/latest`)) return jsonResponse(200, relJson);
    if (url === sync.manifestUrlForTag("v1.2.7")) return jsonResponse(404, { message: "Not Found" });
    throw new Error(`unexpected fetch ${url}`);
  };
  const { result, written } = await runSync(prev, fetchImpl);
  assert.equal(result.status, "skipped");
  assert.equal(written, null);
  assert.equal(result.state.tag, "v1.2.6");
  assert.equal(result.state.platforms["windows-x64"].tag, "v1.2.6");
});

test("sync script: tag mismatch, rollback, network failure and invalid previous JSON leave release.json untouched", async () => {
  const prev = baseState();
  const mismatchFetch = async (url) => {
    if (url.endsWith(`/repos/${REPO}`)) return jsonResponse(200, { stargazers_count: 9 });
    if (url.endsWith(`/repos/${REPO}/releases/latest`)) {
      return jsonResponse(200, { tag_name: "v1.2.7", assets: [] });
    }
    if (url === sync.manifestUrlForTag("v1.2.7")) {
      return jsonResponse(200, makeManifest("v1.2.6", ALL_PLATFORMS));
    }
    throw new Error(`unexpected fetch ${url}`);
  };
  let run = await runSync(prev, mismatchFetch);
  assert.equal(run.result.status, "rejected");
  assert.match(run.result.reason, /tag-mismatch/);
  assert.equal(run.written, null);

  const newerPrev = merge(prev, makeManifest("v1.2.8", ALL_PLATFORMS)).state;
  const staleFetch = async (url) => {
    if (url.endsWith(`/repos/${REPO}`)) return jsonResponse(200, { stargazers_count: 9 });
    if (url.endsWith(`/repos/${REPO}/releases/latest`)) {
      return jsonResponse(200, { tag_name: "v1.2.7", assets: [] });
    }
    if (url === sync.manifestUrlForTag("v1.2.7")) {
      return jsonResponse(200, makeManifest("v1.2.7", ALL_PLATFORMS));
    }
    throw new Error(`unexpected fetch ${url}`);
  };
  run = await runSync(newerPrev, staleFetch);
  assert.equal(run.result.status, "rejected");
  assert.equal(run.result.reason, "rollback-tag");
  assert.equal(run.written, null);
  assert.equal(run.result.state.tag, "v1.2.8");

  const networkFetch = async () => {
    throw new Error("offline");
  };
  run = await runSync(prev, networkFetch);
  assert.equal(run.result.status, "skipped");
  assert.equal(run.written, null);

  await assert.rejects(() => runSync("{not-json", mismatchFetch), /refusing to overwrite/);
});

test("sync script: partial trusted manifest updates only completed platforms and keeps old checksums", async () => {
  const prev = baseState();
  const manifest = makeManifest("v1.2.7", ["macos-arm64"]);
  const fetchImpl = async (url) => {
    if (url.endsWith(`/repos/${REPO}`)) return jsonResponse(200, { stargazers_count: 12 });
    if (url.endsWith(`/repos/${REPO}/releases/latest`)) {
      return jsonResponse(200, {
        tag_name: "v1.2.7",
        name: "OfferRouter v1.2.7",
        html_url: `https://github.com/${REPO}/releases/tag/v1.2.7`,
        assets: makeManifest("v1.2.7", ALL_PLATFORMS).assets,
      });
    }
    if (url === sync.manifestUrlForTag("v1.2.7")) return jsonResponse(200, manifest);
    throw new Error(`unexpected fetch ${url}`);
  };
  const { result, written } = await runSync(prev, fetchImpl);
  assert.equal(result.status, "updated");
  const next = JSON.parse(written);
  assert.equal(next.tag, "v1.2.7");
  assert.equal(next.stars, 12);
  assert.equal(next.platforms["macos-arm64"].tag, "v1.2.7");
  assert.equal(next.platforms["macos-x64"].tag, "v1.2.6");
  assert.equal(next.platforms["windows-x64"].tag, "v1.2.6");
  assert.equal(next.platforms["linux-x64"].tag, "v1.2.6");
  assert.equal(
    next.platforms["windows-x64"].assets["win-setup"].sha256,
    prev.platforms["windows-x64"].assets["win-setup"].sha256
  );
  assert.equal(next.assets.length, 2);
  assert.equal(countPlatformAssets(next), 12);
  assertTopLevelMatchesGlobalTag(next);
});

test("normalizeSiteState strips polluted top-level assets while keeping old platforms downloadable", () => {
  const partial = merge(baseState(), makeManifest("v1.2.7", ["windows-x64", "linux-x64"])).state;
  const polluted = JSON.parse(JSON.stringify(partial));
  polluted.assets = makeManifest("v1.2.7", ALL_PLATFORMS).assets;
  const cleaned = core.normalizeSiteState(polluted);
  assert.ok(cleaned);
  assert.equal(cleaned.platforms["macos-arm64"].tag, "v1.2.6");
  assert.equal(cleaned.platforms["macos-x64"].tag, "v1.2.6");
  assert.equal(cleaned.assets.length, 8);
  assert.equal(countPlatformAssets(cleaned), 12);
  assertTopLevelMatchesGlobalTag(cleaned);
});

test("sync script: repeated sync with unchanged upstream is byte-identical and never rewrites", async () => {
  const prev = baseState();
  const manifest = makeManifest("v1.2.7", ["windows-x64", "linux-x64"]);
  const fetchImpl = async (url) => {
    if (url.endsWith(`/repos/${REPO}`)) return jsonResponse(200, { stargazers_count: 12 });
    if (url.endsWith(`/repos/${REPO}/releases/latest`)) {
      return jsonResponse(200, {
        tag_name: "v1.2.7",
        name: "OfferRouter v1.2.7",
        html_url: `https://github.com/${REPO}/releases/tag/v1.2.7`,
        assets: makeManifest("v1.2.7", ALL_PLATFORMS).assets,
      });
    }
    if (url === sync.manifestUrlForTag("v1.2.7")) return jsonResponse(200, manifest);
    throw new Error(`unexpected fetch ${url}`);
  };

  const first = await runSync(prev, fetchImpl);
  assert.equal(first.result.status, "updated");
  assert.ok(first.written);
  const firstJson = first.written;
  assert.equal(JSON.parse(firstJson).assets.length, 8);

  const second = await runSync(firstJson, fetchImpl);
  assert.equal(second.result.status, "unchanged");
  assert.equal(second.written, null);
  assert.equal(`${JSON.stringify(second.result.state, null, 2)}\n`, firstJson);

  const third = await runSync(second.result.state, fetchImpl);
  assert.equal(third.result.status, "unchanged");
  assert.equal(third.written, null);
  assert.equal(`${JSON.stringify(third.result.state, null, 2)}\n`, firstJson);
});

test("live release.json keeps all 12 complete v1.2.6 assets with consistent top-level list", () => {
  const liveRaw = require("../release.json");
  const liveState = core.normalizeSiteState(liveRaw);
  assert.ok(liveState);
  assert.equal(liveState.tag, "v1.2.6");
  assert.equal(Object.keys(liveState.platforms).length, 4);
  assert.equal(liveState.assets.length, 12);
  assert.equal(countPlatformAssets(liveState), 12);
  assertTopLevelMatchesGlobalTag(liveState);
  assertAllUrlsTrusted(liveState);
  const liveSha = new Map(liveRaw.assets.map((a) => [a.name, a.sha256]));
  for (const asset of liveState.assets) assert.equal(asset.sha256, liveSha.get(asset.name));
});

test("version-only manifest is accepted and normalized to a v-prefixed tag", () => {
  const manifest = makeManifest("v1.2.7", ALL_PLATFORMS, { versionOnly: true });
  const cand = core.normalizeManifest(manifest);
  assert.equal(cand.ok, true);
  assert.equal(cand.tag, "v1.2.7");
  assert.equal(core.normalizeManifest(makeManifest("v1.2.7", ALL_PLATFORMS, { noTag: true })).ok, false);
  assert.equal(core.compareSemverTag("v1.2.7", "v1.2.6") > 0, true);
  assert.equal(core.compareSemverTag("v1.2.7-beta.1", "v1.2.7") < 0, true);
  assert.equal(core.formatSizeMb(6831123), "6.5 MB");
});
