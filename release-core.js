/**
 * OfferRouter release manifest core (browser + Node shared, zero dependencies).
 *
 * Trust rules:
 * - Only a complete platform group is accepted (Windows x64, Linux x64,
 *   macOS Apple Silicon, macOS Intel); partial groups are never exposed.
 * - Every download URL must be an https GitHub release download URL for the
 *   exact tag and asset name of this repository.
 * - Checksums (sha256 / digest) are preserved, never invented.
 * - Per-platform versions only move forward; a stale/older manifest can never
 *   roll a platform or the global release tag back.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.OfferRouterRelease = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const REPO = "ShawnLi-code/OfferRouter";
  const RELEASES_FALLBACK = `https://github.com/${REPO}/releases/latest`;

  const PLATFORM_DEFS = [
    {
      id: "windows-x64",
      os: "windows",
      required: ["win-setup", "win-msi", "win-portable", "win-ai"],
      primary: "win-setup",
    },
    {
      id: "linux-x64",
      os: "linux",
      required: ["linux-appimage", "linux-deb", "linux-cli", "linux-ai"],
      primary: "linux-appimage",
    },
    {
      id: "macos-arm64",
      os: "macos",
      required: ["mac-arm", "mac-arm-ai"],
      primary: "mac-arm",
    },
    {
      id: "macos-x64",
      os: "macos",
      required: ["mac-intel", "mac-intel-ai"],
      primary: "mac-intel",
    },
  ];

  const PLATFORMS = PLATFORM_DEFS.map((p) => ({
    id: p.id,
    os: p.os,
    required: p.required.slice(),
    primary: p.primary,
  }));

  const PLATFORM_BY_ID = {};
  const ASSET_PLATFORM = {};
  for (const p of PLATFORMS) {
    PLATFORM_BY_ID[p.id] = p;
    for (const key of p.required) ASSET_PLATFORM[key] = p.id;
  }

  const OS_DEFAULT_PLATFORM = {
    windows: "windows-x64",
    linux: "linux-x64",
    macos: "macos-arm64",
  };

  function isPlainObject(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function normalizeTag(raw) {
    if (raw === null || raw === undefined) return "";
    let s = String(raw).trim();
    if (!s) return "";
    if (/^\d/.test(s)) s = `v${s}`;
    return s;
  }

  function isValidTag(tag) {
    return /^v\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.test(String(tag || ""));
  }

  function parseTag(tag) {
    const s = String(tag || "").trim().replace(/^v/i, "");
    const m = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(s);
    if (!m) return null;
    return {
      nums: [Number(m[1]), Number(m[2]), Number(m[3])],
      pre: m[4] ? m[4].split(".") : [],
    };
  }

  function compareSemverTag(a = "0.0.0", b = "0.0.0") {
    const pa = parseTag(a) || { nums: [0, 0, 0], pre: [] };
    const pb = parseTag(b) || { nums: [0, 0, 0], pre: [] };
    for (let i = 0; i < 3; i += 1) {
      if (pa.nums[i] !== pb.nums[i]) return pa.nums[i] - pb.nums[i];
    }
    if (pa.pre.length === 0 && pb.pre.length === 0) return 0;
    if (pa.pre.length === 0) return 1;
    if (pb.pre.length === 0) return -1;
    const len = Math.max(pa.pre.length, pb.pre.length);
    for (let i = 0; i < len; i += 1) {
      const ai = pa.pre[i];
      const bi = pb.pre[i];
      if (ai === undefined) return -1;
      if (bi === undefined) return 1;
      if (ai === bi) continue;
      const an = /^\d+$/.test(ai);
      const bn = /^\d+$/.test(bi);
      if (an && bn) return Number(ai) - Number(bi);
      if (an) return -1;
      if (bn) return 1;
      return ai < bi ? -1 : 1;
    }
    return 0;
  }

  function formatSizeMb(bytes) {
    if (!bytes || bytes <= 0) return "";
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  /** Map a release asset filename to its stable asset key (or null). */
  function classifyAsset(name) {
    if (typeof name !== "string") return null;
    const n = name.trim();
    if (!n) return null;
    if (/^OfferRouter-AI-aarch64-apple-darwin\.tar\.gz$/i.test(n)) return "mac-arm-ai";
    if (/^OfferRouter-AI-x86_64-apple-darwin\.tar\.gz$/i.test(n)) return "mac-intel-ai";
    if (/^OfferRouter-AI-x86_64-pc-windows-msvc\.tar\.gz$/i.test(n)) return "win-ai";
    if (/^OfferRouter-AI-x86_64-unknown-linux-gnu\.tar\.gz$/i.test(n)) return "linux-ai";
    if (/setup\.exe$/i.test(n)) return "win-setup";
    if (/\.msi$/i.test(n)) return "win-msi";
    if (/portable.*\.exe$/i.test(n)) return "win-portable";
    if (/\.dmg$/i.test(n)) {
      if (/(?:aarch64|arm64)/i.test(n)) return "mac-arm";
      if (/x64|x86_64/i.test(n)) return "mac-intel";
      return null;
    }
    if (/\.AppImage$/i.test(n)) return "linux-appimage";
    if (/\.deb$/i.test(n)) return "linux-deb";
    if (/^OfferRouter-linux-x64$/i.test(n)) return "linux-cli";
    return null;
  }

  function normalizeSha(raw) {
    if (typeof raw !== "string") return "";
    let s = raw.trim();
    if (/^sha256:/i.test(s)) s = s.slice(7).trim();
    if (/^[a-f0-9]{64}$/i.test(s)) return s.toLowerCase();
    return "";
  }

  function isTrustedDownloadUrl(rawUrl, tag, repo, assetName) {
    if (typeof rawUrl !== "string" || !rawUrl) return false;
    let u;
    try {
      u = new URL(rawUrl);
    } catch {
      return false;
    }
    if (u.protocol !== "https:" || u.hostname !== "github.com" || u.port || u.username || u.password) {
      return false;
    }
    const prefix = `/${repo || REPO}/releases/download/`;
    if (!u.pathname.startsWith(prefix)) return false;
    const rest = u.pathname.slice(prefix.length);
    const slash = rest.indexOf("/");
    if (slash <= 0 || slash === rest.length - 1) return false;
    let urlTag;
    let urlName;
    try {
      urlTag = decodeURIComponent(rest.slice(0, slash));
      urlName = decodeURIComponent(rest.slice(slash + 1));
    } catch {
      return false;
    }
    const normalizedUrlTag = normalizeTag(urlTag);
    if (!isValidTag(normalizedUrlTag)) return false;
    if (tag && normalizedUrlTag !== normalizeTag(tag)) return false;
    if (assetName && urlName !== assetName) return false;
    return true;
  }

  function isTrustedManifestUrl(rawUrl, tag, repo) {
    if (typeof rawUrl !== "string" || !rawUrl) return false;
    if (!isTrustedDownloadUrl(rawUrl, tag, repo, "latest.json")) return false;
    return true;
  }

  function isTrustedReleasePageUrl(rawUrl, tag, repo) {
    if (typeof rawUrl !== "string" || !rawUrl) return false;
    let u;
    try {
      u = new URL(rawUrl);
    } catch {
      return false;
    }
    if (u.protocol !== "https:" || u.hostname !== "github.com" || u.port || u.username || u.password) {
      return false;
    }
    const base = `/${repo || REPO}/releases/`;
    if (!u.pathname.startsWith(base)) return false;
    const tail = u.pathname.slice(base.length);
    if (tail === "latest") return true;
    if (!tail.startsWith("tag/")) return false;
    const pageTag = tail.slice(4);
    if (tag && pageTag !== normalizeTag(tag)) return false;
    return isValidTag(normalizeTag(pageTag));
  }

  function normalizeAsset(raw, tag) {
    if (!isPlainObject(raw)) return null;
    const name = typeof raw.name === "string" ? raw.name.trim() : "";
    if (!name || name === "latest.json") return null;
    const key = classifyAsset(name);
    if (!key) return null;
    const rawUrl =
      typeof raw.browser_download_url === "string"
        ? raw.browser_download_url
        : typeof raw.url === "string"
          ? raw.url
          : "";
    const url = rawUrl.trim();
    if (!isTrustedDownloadUrl(url, tag, REPO, name)) return null;
    const sizeNum = Number(raw.size);
    const size = Number.isFinite(sizeNum) && sizeNum > 0 ? sizeNum : 0;
    const sha = normalizeSha(raw.sha256) || normalizeSha(raw.digest);
    const asset = { name, size, url, browser_download_url: url };
    if (sha) asset.sha256 = sha;
    return { key, asset };
  }

  function collectRawAssets(raw) {
    let list = [];
    if (Array.isArray(raw.assets)) list = list.concat(raw.assets);
    if (Array.isArray(raw.files)) list = list.concat(raw.files);
    const groups = isPlainObject(raw.groups) ? raw.groups : isPlainObject(raw.platforms) ? raw.platforms : null;
    if (groups) {
      for (const value of Object.values(groups)) {
        if (Array.isArray(value)) {
          list = list.concat(value);
        } else if (isPlainObject(value)) {
          if (Array.isArray(value.assets)) list = list.concat(value.assets);
          else if (isPlainObject(value.assets)) list = list.concat(Object.values(value.assets));
          if (Array.isArray(value.files)) list = list.concat(value.files);
        }
      }
    }
    return list.filter(isPlainObject);
  }

  function extractTag(raw) {
    if (!isPlainObject(raw)) return "";
    if (raw.tag !== undefined && raw.tag !== null && raw.tag !== "") return normalizeTag(raw.tag);
    if (raw.tag_name !== undefined && raw.tag_name !== null && raw.tag_name !== "") return normalizeTag(raw.tag_name);
    if (raw.version !== undefined && raw.version !== null && raw.version !== "") {
      return normalizeTag(`v${String(raw.version).replace(/^v/i, "")}`);
    }
    return "";
  }

  function groupAssets(byKey, tag) {
    const groups = {};
    for (const p of PLATFORMS) {
      const assets = {};
      const missing = [];
      for (const key of p.required) {
        if (byKey[key]) assets[key] = clone(byKey[key]);
        else missing.push(key);
      }
      groups[p.id] =
        missing.length === 0
          ? { complete: true, tag, version: tag.replace(/^v/i, ""), assets }
          : { complete: false, tag, version: tag.replace(/^v/i, ""), missing };
    }
    return groups;
  }

  /**
   * Normalize a trusted latest.json manifest (the only source allowed to
   * introduce/update packages). Raw GitHub API asset lists are NOT manifests.
   */
  function normalizeManifest(raw, opts = {}) {
    if (!isPlainObject(raw)) return { ok: false, reason: "invalid-manifest" };
    const tag = extractTag(raw);
    if (!isValidTag(tag)) return { ok: false, reason: "invalid-tag" };
    if (opts.expectedTag && normalizeTag(opts.expectedTag) !== tag) {
      return { ok: false, reason: "tag-mismatch", tag };
    }
    const byKey = {};
    const rejected = [];
    for (const rawAsset of collectRawAssets(raw)) {
      const normalized = normalizeAsset(rawAsset, tag);
      if (!normalized) {
        const nm = rawAsset && typeof rawAsset.name === "string" ? rawAsset.name : "";
        if (nm && nm !== "latest.json" && classifyAsset(nm)) rejected.push(nm);
        continue;
      }
      if (!byKey[normalized.key]) byKey[normalized.key] = normalized.asset;
    }
    const groups = groupAssets(byKey, tag);
    const completeCount = PLATFORMS.filter((p) => groups[p.id].complete).length;
    return {
      ok: true,
      tag,
      version: tag.replace(/^v/i, ""),
      name: typeof raw.name === "string" && raw.name ? raw.name : `OfferRouter ${tag}`,
      published_at: typeof raw.published_at === "string" ? raw.published_at : "",
      html_url: typeof raw.html_url === "string" ? raw.html_url : "",
      body: typeof raw.body === "string" ? raw.body.slice(0, 4000) : "",
      stars: typeof raw.stars === "number" && Number.isFinite(raw.stars) ? raw.stars : null,
      groups,
      rejected,
      completeCount,
    };
  }

  function orderPlatforms(platforms) {
    const out = {};
    for (const p of PLATFORMS) {
      const rec = platforms[p.id];
      if (!rec || !rec.complete || !isPlainObject(rec.assets)) continue;
      const assets = {};
      for (const key of p.required) {
        if (rec.assets[key]) assets[key] = clone(rec.assets[key]);
      }
      out[p.id] = {
        tag: normalizeTag(rec.tag),
        version: normalizeTag(rec.tag).replace(/^v/i, ""),
        complete: true,
        assets,
      };
    }
    return out;
  }

  /**
   * Legacy top-level `assets` is read by old site clients. It must only ever
   * contain complete platform groups whose version equals the global tag, so
   * an old package from a lagging platform can never masquerade as the new
   * release. Older platform versions stay available under `platforms`.
   */
  function flattenAssets(platforms, globalTag) {
    const flat = [];
    for (const p of PLATFORMS) {
      const rec = platforms[p.id];
      if (!rec || !rec.complete || !rec.assets) continue;
      if (normalizeTag(rec.tag) !== normalizeTag(globalTag)) continue;
      for (const key of p.required) {
        const asset = rec.assets[key];
        if (asset) flat.push(clone(asset));
      }
    }
    return flat;
  }

  /**
   * Normalize the same-origin release.json (new per-platform schema) or a
   * legacy flat release.json (migrated to per-platform records when complete).
   */
  function normalizeSiteState(raw) {
    if (!isPlainObject(raw)) return null;
    const tag = extractTag(raw);
    if (!isValidTag(tag)) return null;
    const platforms = {};
    if (isPlainObject(raw.platforms)) {
      for (const p of PLATFORMS) {
        const rp = raw.platforms[p.id];
        if (!isPlainObject(rp) || rp.complete === false) continue;
        const ptag = normalizeTag(rp.tag !== undefined ? rp.tag : rp.version !== undefined ? rp.version : "");
        if (!isValidTag(ptag)) continue;
        if (compareSemverTag(ptag, tag) > 0) continue;
        const rawAssets = isPlainObject(rp.assets)
          ? Object.values(rp.assets)
          : Array.isArray(rp.assets)
            ? rp.assets
            : [];
        const byKey = {};
        for (const ra of rawAssets) {
          const normalized = normalizeAsset(ra, ptag);
          if (normalized && !byKey[normalized.key]) byKey[normalized.key] = normalized.asset;
        }
        if (!p.required.every((key) => byKey[key])) continue;
        const assets = {};
        for (const key of p.required) assets[key] = clone(byKey[key]);
        platforms[p.id] = { tag: ptag, version: ptag.replace(/^v/i, ""), complete: true, assets };
      }
    } else if (Array.isArray(raw.assets)) {
      const byKey = {};
      for (const ra of raw.assets) {
        const normalized = normalizeAsset(ra, tag);
        if (normalized && !byKey[normalized.key]) byKey[normalized.key] = normalized.asset;
      }
      for (const p of PLATFORMS) {
        if (!p.required.every((key) => byKey[key])) continue;
        const assets = {};
        for (const key of p.required) assets[key] = clone(byKey[key]);
        platforms[p.id] = { tag, version: tag.replace(/^v/i, ""), complete: true, assets };
      }
    } else {
      return null;
    }
    if (Object.keys(platforms).length === 0) return null;

    const htmlUrl = isTrustedReleasePageUrl(raw.html_url, tag)
      ? raw.html_url
      : `https://github.com/${REPO}/releases/tag/${tag}`;
    const state = {
      repo: REPO,
      tag,
      version: tag.replace(/^v/i, ""),
      name: typeof raw.name === "string" && raw.name ? raw.name : `OfferRouter ${tag}`,
      published_at: typeof raw.published_at === "string" ? raw.published_at : "",
      html_url: htmlUrl,
      stars: typeof raw.stars === "number" && Number.isFinite(raw.stars) ? raw.stars : null,
      body: typeof raw.body === "string" ? raw.body.slice(0, 4000) : "",
    };
    if (isTrustedManifestUrl(raw.manifest_url, tag)) state.manifest_url = raw.manifest_url;
    state.platforms = orderPlatforms(platforms);
    state.assets = flattenAssets(state.platforms, state.tag);
    return state;
  }

  function pickMeta(candidate, releaseMeta, previous, cmp) {
    const rm = isPlainObject(releaseMeta) ? releaseMeta : {};
    const rmTag = normalizeTag(rm.tag || "");
    const useRm = Boolean(rmTag && rmTag === candidate.tag);
    const prev = cmp === 0 && previous ? previous : null;
    const pickString = (key, fallback) => {
      if (useRm && typeof rm[key] === "string" && rm[key]) return rm[key];
      if (typeof candidate[key] === "string" && candidate[key]) return candidate[key];
      if (prev && typeof prev[key] === "string" && prev[key]) return prev[key];
      return fallback;
    };
    const htmlRaw = pickString("html_url", "");
    const htmlUrl = isTrustedReleasePageUrl(htmlRaw, candidate.tag)
      ? htmlRaw
      : `https://github.com/${REPO}/releases/tag/${candidate.tag}`;
    let stars = null;
    if (useRm && typeof rm.stars === "number" && Number.isFinite(rm.stars)) stars = rm.stars;
    else if (previous && typeof previous.stars === "number" && Number.isFinite(previous.stars)) stars = previous.stars;
    else if (typeof candidate.stars === "number" && Number.isFinite(candidate.stars)) stars = candidate.stars;
    return {
      tag: candidate.tag,
      name: pickString("name", `OfferRouter ${candidate.tag}`),
      published_at: pickString("published_at", ""),
      html_url: htmlUrl,
      stars,
      body: pickString("body", "").slice(0, 4000),
      manifestUrl: useRm && isTrustedManifestUrl(rm.manifestUrl, candidate.tag) ? rm.manifestUrl : "",
    };
  }

  /**
   * Merge a trusted manifest into the previous site state.
   * - Rejects stale/older tags (global rollback protection).
   * - Rejects manifests with zero complete platform groups.
   * - Incomplete groups are ignored; previous platform records are kept.
   * - Equal-tag manifests can add newly completed groups or refresh checksums.
   */
  function mergeReleaseState(previousState, candidateInput, opts = {}) {
    const prev =
      previousState && isPlainObject(previousState) && isPlainObject(previousState.platforms)
        ? previousState
        : previousState
          ? normalizeSiteState(previousState)
          : null;
    const candidate =
      candidateInput && candidateInput.ok === true && isPlainObject(candidateInput.groups)
        ? candidateInput
        : normalizeManifest(candidateInput);
    if (!candidate || !candidate.ok) {
      return { ok: false, changed: false, reason: (candidate && candidate.reason) || "invalid-manifest", state: prev };
    }
    if (candidate.completeCount === 0) {
      return { ok: false, changed: false, reason: "no-complete-platform", state: prev };
    }
    const prevTag = prev ? prev.tag : "";
    const cmp = prevTag ? compareSemverTag(candidate.tag, prevTag) : 1;
    if (cmp < 0) {
      return { ok: false, changed: false, reason: "rollback-tag", state: prev };
    }

    const meta = pickMeta(candidate, opts.releaseMeta, prev, cmp);
    const platforms = {};
    for (const p of PLATFORMS) {
      const prevP = prev && prev.platforms ? prev.platforms[p.id] : null;
      const cg = candidate.groups[p.id];
      let nextP = prevP || null;
      if (cg && cg.complete) {
        const cgTag = normalizeTag(cg.tag || candidate.tag);
        const cgValid = isValidTag(cgTag) && compareSemverTag(cgTag, candidate.tag) <= 0;
        if (cgValid && (!prevP || compareSemverTag(cgTag, prevP.tag) >= 0)) {
          nextP = {
            tag: cgTag,
            version: cgTag.replace(/^v/i, ""),
            complete: true,
            assets: {},
          };
          for (const key of p.required) nextP.assets[key] = clone(cg.assets[key]);
        }
      }
      if (nextP) platforms[p.id] = nextP;
    }

    const state = {
      repo: REPO,
      tag: candidate.tag,
      version: candidate.tag.replace(/^v/i, ""),
      name: meta.name,
      published_at: meta.published_at,
      html_url: meta.html_url,
      stars: meta.stars,
      body: meta.body,
    };
    if (meta.manifestUrl) state.manifest_url = meta.manifestUrl;
    else if (prev && prev.manifest_url && isTrustedManifestUrl(prev.manifest_url, candidate.tag)) {
      state.manifest_url = prev.manifest_url;
    }
    state.platforms = orderPlatforms(platforms);
    state.assets = flattenAssets(state.platforms, state.tag);

    const before = prev ? JSON.stringify(prev) : "";
    const after = JSON.stringify(state);
    return {
      ok: true,
      changed: before !== after,
      reason: before !== after ? "updated" : "unchanged",
      state,
    };
  }

  /** Merge an already-normalized site state (e.g. cached or same-origin release.json). */
  function mergeSiteState(previousState, incomingState) {
    const incoming = incomingState && isPlainObject(incomingState.platforms)
      ? normalizeSiteState(incomingState)
      : normalizeSiteState(incomingState);
    if (!incoming) return { ok: false, changed: false, reason: "invalid-state", state: previousState || null };
    const candidate = {
      ok: true,
      tag: incoming.tag,
      version: incoming.version,
      name: incoming.name,
      published_at: incoming.published_at,
      html_url: incoming.html_url,
      body: incoming.body,
      stars: incoming.stars,
      groups: {},
      completeCount: 0,
    };
    for (const p of PLATFORMS) {
      const rec = incoming.platforms[p.id];
      if (rec && rec.complete) {
        candidate.groups[p.id] = { complete: true, tag: rec.tag, version: rec.version, assets: clone(rec.assets) };
        candidate.completeCount += 1;
      } else {
        candidate.groups[p.id] = { complete: false, tag: incoming.tag, missing: p.required.slice() };
      }
    }
    return mergeReleaseState(previousState, candidate, {
      releaseMeta: {
        tag: incoming.tag,
        name: incoming.name,
        published_at: incoming.published_at,
        html_url: incoming.html_url,
        body: incoming.body,
        stars: incoming.stars,
        manifestUrl: incoming.manifest_url || "",
      },
    });
  }

  function getPlatform(platformId) {
    return PLATFORM_BY_ID[platformId] || null;
  }

  function getPlatformForAssetKey(assetKey) {
    return ASSET_PLATFORM[assetKey] || null;
  }

  function getPlatformForOs(osKey) {
    return OS_DEFAULT_PLATFORM[osKey] || OS_DEFAULT_PLATFORM.windows;
  }

  function getAsset(state, assetKey) {
    if (!state || !isPlainObject(state.platforms)) return null;
    const pid = getPlatformForAssetKey(assetKey);
    const platform = pid ? state.platforms[pid] : null;
    if (!platform || !platform.assets) return null;
    return platform.assets[assetKey] || null;
  }

  return {
    REPO,
    RELEASES_FALLBACK,
    PLATFORMS,
    OS_DEFAULT_PLATFORM,
    classifyAsset,
    normalizeTag,
    isValidTag,
    compareSemverTag,
    formatSizeMb,
    normalizeSha,
    isTrustedDownloadUrl,
    isTrustedManifestUrl,
    isTrustedReleasePageUrl,
    normalizeManifest,
    normalizeSiteState,
    mergeReleaseState,
    mergeSiteState,
    getPlatform,
    getPlatformForAssetKey,
    getPlatformForOs,
    getAsset,
  };
});
