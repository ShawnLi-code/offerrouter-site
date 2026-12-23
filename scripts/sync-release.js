#!/usr/bin/env node
"use strict";

/**
 * Sync release.json for the OfferRouter static site.
 *
 * Trusted source: the release-published `latest.json` asset in the main repo
 * (only complete platform groups are published there). The GitHub REST API is
 * used for release metadata / discovering the latest tag only — its raw asset
 * list is NEVER used to populate download links.
 */

const fs = require("node:fs");
const path = require("node:path");
const core = require("../release-core.js");

const REPO = core.REPO;
const API = "https://api.github.com";
const USER_AGENT = "offerrouter-site-sync/2.0";

function manifestUrlForTag(tag) {
  return `https://github.com/${REPO}/releases/download/${encodeURIComponent(tag)}/latest.json`;
}

const LATEST_MANIFEST_REDIRECT = `https://github.com/${REPO}/releases/latest/download/latest.json`;

function apiHeaders(token) {
  const headers = {
    Accept: "application/vnd.github+json",
    "User-Agent": USER_AGENT,
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

function manifestHeaders() {
  return {
    Accept: "application/json, text/plain, */*",
    "User-Agent": USER_AGENT,
  };
}

async function fetchWithRetry(fetchImpl, url, opts, options = {}) {
  const attempts = options.attempts || 3;
  const sleep = options.sleep || ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  let lastRes = null;
  let lastErr = null;
  for (let i = 0; i < attempts; i += 1) {
    try {
      const res = await fetchImpl(url, opts);
      if (res.ok || (res.status < 500 && res.status !== 429)) return res;
      lastRes = res;
    } catch (err) {
      lastErr = err;
    }
    if (i < attempts - 1) await sleep(1000 * (i + 1));
  }
  if (lastRes) return lastRes;
  throw lastErr || new Error(`Failed to fetch ${url}`);
}

async function readJson(res) {
  try {
    return await res.json();
  } catch {
    return null;
  }
}

async function syncRelease(options = {}) {
  const {
    token = process.env.GH_TOKEN || "",
    fetchImpl = globalThis.fetch,
    readFile = (filePath) => fs.readFileSync(filePath, "utf8"),
    writeFile = (filePath, data) => fs.writeFileSync(filePath, data, "utf8"),
    releasePath = path.resolve(__dirname, "..", "release.json"),
    sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    attempts = 3,
  } = options;

  let prevText = "";
  try {
    prevText = readFile(releasePath);
  } catch (err) {
    if (err && err.code !== "ENOENT") throw err;
  }

  let prevState = null;
  if (prevText) {
    let prevRaw;
    try {
      prevRaw = JSON.parse(prevText);
    } catch {
      throw new Error("release.json is not valid JSON; refusing to overwrite trusted state");
    }
    prevState = core.normalizeSiteState(prevRaw);
  }

  const retryOpts = { attempts, sleep };

  // 1. Public API: stars + latest release tag/metadata only.
  let repoJson = null;
  let relJson = null;
  let apiError = "";
  try {
    const [repoRes, relRes] = await Promise.all([
      fetchWithRetry(fetchImpl, `${API}/repos/${REPO}`, { headers: apiHeaders(token) }, retryOpts),
      fetchWithRetry(
        fetchImpl,
        `${API}/repos/${REPO}/releases/latest`,
        { headers: apiHeaders(token) },
        retryOpts
      ),
    ]);
    if (repoRes.ok) repoJson = await readJson(repoRes);
    if (relRes.ok) relJson = await readJson(relRes);
    else apiError = `releases/latest HTTP ${relRes.status}`;
  } catch (err) {
    apiError = err && err.message ? err.message : String(err);
  }

  let candidate = null;
  let fetchedManifestUrl = "";
  let skipReason = "";
  let skipTransient = true;

  // 2. Trusted manifest: release-published latest.json for the latest tag.
  const apiTag = relJson ? core.normalizeTag(relJson.tag_name || relJson.tag || "") : "";
  if (core.isValidTag(apiTag)) {
    const manifestUrl = manifestUrlForTag(apiTag);
    let manifestRes = null;
    try {
      manifestRes = await fetchWithRetry(fetchImpl, manifestUrl, { headers: manifestHeaders() }, retryOpts);
    } catch (err) {
      skipReason = `manifest fetch failed: ${err && err.message ? err.message : err}`;
    }
    if (manifestRes && manifestRes.ok) {
      const manifestRaw = await readJson(manifestRes);
      const normalized = core.normalizeManifest(manifestRaw, { expectedTag: apiTag });
      if (normalized.ok) {
        candidate = normalized;
        fetchedManifestUrl = manifestUrl;
      } else {
        skipReason = `trusted manifest rejected: ${normalized.reason}`;
        skipTransient = false;
      }
    } else if (manifestRes) {
      skipReason = `trusted manifest unavailable for ${apiTag}: HTTP ${manifestRes.status}`;
    }
  } else if (apiError) {
    // 3. API unavailable/rate limited: fall back to the trusted latest.json redirect.
    let fallbackRes = null;
    try {
      fallbackRes = await fetchWithRetry(
        fetchImpl,
        LATEST_MANIFEST_REDIRECT,
        { headers: manifestHeaders() },
        retryOpts
      );
    } catch (err) {
      skipReason = `API (${apiError}) and trusted manifest fallback failed: ${err && err.message ? err.message : err}`;
    }
    if (fallbackRes && fallbackRes.ok) {
      const manifestRaw = await readJson(fallbackRes);
      const normalized = core.normalizeManifest(manifestRaw);
      if (normalized.ok) {
        candidate = normalized;
        fetchedManifestUrl = manifestUrlForTag(normalized.tag);
      } else {
        skipReason = `trusted manifest rejected: ${normalized.reason}`;
        skipTransient = false;
      }
    } else if (fallbackRes) {
      skipReason = `API (${apiError}) and trusted manifest fallback HTTP ${fallbackRes.status}`;
    }
  } else {
    skipReason = "latest release has no valid tag";
    skipTransient = false;
  }

  if (!candidate) {
    return {
      status: skipTransient ? "skipped" : "rejected",
      reason: skipReason || "trusted manifest unavailable",
      changed: false,
      state: prevState,
    };
  }

  // 4. Release metadata (from API only when its tag matches the trusted manifest).
  const relTag = relJson ? core.normalizeTag(relJson.tag_name || relJson.tag || "") : "";
  const useRel = Boolean(relTag && relTag === candidate.tag);
  const releaseMeta = {
    tag: candidate.tag,
    name: useRel && relJson.name ? relJson.name : candidate.name,
    published_at: useRel && relJson.published_at ? relJson.published_at : candidate.published_at,
    html_url:
      useRel && relJson.html_url
        ? relJson.html_url
        : candidate.html_url || `https://github.com/${REPO}/releases/tag/${candidate.tag}`,
    body:
      useRel && typeof relJson.body === "string"
        ? relJson.body.slice(0, 4000)
        : candidate.body,
    stars:
      typeof repoJson?.stargazers_count === "number"
        ? repoJson.stargazers_count
        : prevState && typeof prevState.stars === "number"
          ? prevState.stars
          : candidate.stars,
    manifestUrl: fetchedManifestUrl || manifestUrlForTag(candidate.tag),
  };

  // 5. Monotonic per-platform merge + completeness validation.
  const merged = core.mergeReleaseState(prevState, candidate, { releaseMeta });
  if (!merged.ok) {
    return {
      status: "rejected",
      reason: merged.reason || "merge rejected",
      changed: false,
      state: prevState,
    };
  }

  const nextJson = `${JSON.stringify(merged.state, null, 2)}\n`;
  const fileChanged = nextJson !== prevText;
  if (fileChanged) writeFile(releasePath, nextJson);

  return {
    status: fileChanged ? "updated" : "unchanged",
    changed: fileChanged,
    reason: fileChanged ? "updated" : "unchanged",
    state: merged.state,
    manifestUrl: releaseMeta.manifestUrl,
  };
}

async function main() {
  const eventName = process.env.EVENT_NAME || "";
  try {
    const result = await syncRelease({ token: process.env.GH_TOKEN || "" });
    if (result.status === "updated") {
      const versions = Object.entries(result.state.platforms || {})
        .map(([id, p]) => `${id}=${p.tag}`)
        .join(", ");
      console.log(`Updated release.json -> ${result.state.tag} (${versions})`);
      return;
    }
    if (result.status === "unchanged") {
      console.log(`release.json already up to date (${result.state?.tag || "unknown"})`);
      return;
    }
    const message = `${result.status}: ${result.reason}`;
    if (eventName === "schedule") {
      console.log(`::warning::Transient/ignored scheduled sync (${message}); skipping this cycle.`);
      return;
    }
    throw new Error(message);
  } catch (err) {
    const message = err && err.message ? err.message : String(err);
    if (eventName === "schedule") {
      console.log(`::warning::Transient scheduled sync error (${message}); skipping this cycle.`);
      return;
    }
    console.error(err);
    process.exitCode = 1;
  }
}

if (require.main === module) {
  main();
}

module.exports = {
  REPO,
  manifestUrlForTag,
  LATEST_MANIFEST_REDIRECT,
  fetchWithRetry,
  syncRelease,
  main,
};
