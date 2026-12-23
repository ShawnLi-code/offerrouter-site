/**
 * OfferRouter Standalone Website Interactivity
 * - Zero backend / zero external JS dependencies
 * - Black-Gold Obsidian default theme + Warm Platinum Light toggle (<meta name="color-scheme"> + storage sync)
 * - Hero stage screenshot theme sync & Multi-view workflow showcase tabs
 * - OS-aware download CTA & GitHub Releases / release.json live hydration (graceful fallback)
 * - Live Company Intel & Match Router Simulator (3 tracks x 2 company intel modes)
 * - Accessible FAQ expand/collapse all & one-click command copy
 */

const REPO = "ShawnLi-code/OfferRouter";
const RELEASES_FALLBACK = `https://github.com/${REPO}/releases/latest`;
const THEME_STORAGE_KEY = "offerrouter-site-theme";
const ReleaseCore = window.OfferRouterRelease;
if (!ReleaseCore) {
  throw new Error("OfferRouter release-core.js failed to load");
}

/* Bilingual copy for the strings app.js injects into the DOM. */
const IS_EN = document.documentElement.lang === "en";
const UI = IS_EN
  ? {
      themeDark: "Obsidian Black theme is active. Click to switch to Warm Platinum",
      themeLight: "Warm Platinum theme is active. Click to switch to Obsidian Black",
      osDownload: {
        windows: "Download for Windows",
        macos: "Download for macOS",
        linux: "Download for Linux",
      },
      downloadLatest: "Download the latest desktop app",
      heroMeta: (mb) =>
        `Windows x64, macOS (Apple Silicon / Intel) and Linux · installers from ${mb} · MIT licensed`,
      winSetupCta: (mb) => `Download installer (.exe · ${mb})`,
      specSize: (mb, portable) => `(about ${mb}${portable ? ", no install" : ""})`,
      heroOsCta: (osName, tag, isFallback) =>
        tag
          ? isFallback
            ? `Download ${osName} (${tag} · last available)`
            : `Download ${osName} (${tag})`
          : `Download ${osName} latest`,
      downloadLead: (tag, hasFallback) =>
        `Every release is built automatically from public source by GitHub Actions; the latest release tag is ${tag}.${
          hasFallback
            ? " Some platform builds are still rolling out per platform; those platforms keep their last available version and are clearly marked below."
            : ""
        } Have an Ego Lite browser ready on your machine before running (you can also try offline mode without it).`,
      platformFallback: (tag, latest) =>
        `Last available version ${tag} · ${latest} is still rolling out for this platform`,
      platformUnavailable: (fallbackTag, latest) =>
        `No build for the newest release yet · keeping last available ${fallbackTag}${
          latest ? ` (latest tag ${latest})` : ""
        }`,
      offlineNote: (tag) =>
        `Couldn't refresh release info; showing the last available version ${tag}.`,
      closeCta: (tag) => `Download ${tag} on GitHub Releases`,
      copied: "Copied",
      copyFailed: "Copy manually",
      matchChip: (score, risk, advice) => `Match ${score} · Risk ${risk} · ${advice}`,
      metricMatch: "Match score",
      metricRisk: "Risk score",
      metricAdvice: "Routing advice",
      evidenceTitle: "Due diligence and routing evidence",
      skillsTitle: (skills) => `Matched core skills: ${skills}`,
    }
  : {
      themeDark: "当前为黑金曜石主题，点击切换为暖铂浅色",
      themeLight: "当前为暖铂浅色主题，点击切换为黑金曜石",
      osDownload: {
        windows: "下载 Windows 最新版",
        macos: "下载 macOS 最新版",
        linux: "下载 Linux 最新版",
      },
      downloadLatest: "下载最新桌面版",
      heroMeta: (mb) =>
        `支持 Windows x64、macOS（Apple Silicon / Intel）与 Linux · 安装包轻至 ${mb} · MIT 开源协议`,
      winSetupCta: (mb) => `下载安装包 (.exe · ${mb})`,
      specSize: (mb, portable) => `（${mb}${portable ? "，免安装" : ""}）`,
      heroOsCta: (osName, tag, isFallback) =>
        tag
          ? isFallback
            ? `下载 ${osName} 版 (${tag} · 上一可用版)`
            : `下载 ${osName} 版 (${tag})`
          : `下载 ${osName} 最新版`,
      downloadLead: (tag, hasFallback) =>
        `所有发行包均由 GitHub Actions 从公开源码自动编译构建，当前最新发行标签 ${tag}。${
          hasFallback
            ? "部分平台的最新构建仍在分平台发布中，对应平台保留上一可用版本并已在下方明确标注。"
            : ""
        }运行前请在本机准备好 Ego Lite 浏览器（未安装也可先体验离线模式）。`,
      platformFallback: (tag, latest) =>
        `上一可用版 ${tag} · ${latest} 该平台构建仍在发布中`,
      platformUnavailable: (fallbackTag, latest) =>
        `最新版暂未提供该平台构建 · 保留上一可用版 ${fallbackTag}${
          latest ? `（最新标签 ${latest}）` : ""
        }`,
      offlineNote: (tag) =>
        `无法刷新发布信息，当前显示上次可用版本 ${tag}。`,
      closeCta: (tag) => `前往 GitHub Releases 下载 ${tag}`,
      copied: "已复制",
      copyFailed: "请手动复制",
      matchChip: (score, risk, advice) => `匹配 ${score} 分 · 风险 ${risk} · ${advice}`,
      metricMatch: "综合匹配分",
      metricRisk: "背调预警分",
      metricAdvice: "路由建议",
      evidenceTitle: "当前企业背调与路由依据",
      skillsTitle: (skills) => `命中核心能力：${skills}`,
    };

/* --------------------------------------------------------------------------
   1. Theme Toggle: Black-Gold Obsidian (default "dark") <-> Warm Platinum ("light")
   -------------------------------------------------------------------------- */
function initThemeToggle() {
  const meta = document.querySelector('meta[name="color-scheme"]');
  const btn = document.getElementById("theme-toggle");
  if (!meta || !btn) return;

  const getCurrentTheme = () =>
    document.documentElement.dataset.theme === "light" ? "light" : "dark";

  const applyTheme = (theme, persist = false) => {
    const normalized = theme === "light" ? "light" : "dark";
    document.documentElement.dataset.theme = normalized;
    meta.content = normalized;
    btn.setAttribute(
      "aria-label",
      normalized === "dark" ? UI.themeDark : UI.themeLight
    );
    if (persist) {
      try {
        localStorage.setItem(THEME_STORAGE_KEY, normalized);
      } catch {}
    }

    // Sync hero stage preview unless visitor explicitly picked a screenshot theme
    const stageMedia = document.getElementById("hero-stage-media");
    if (stageMedia && stageMedia.dataset.userPicked !== "true") {
      setStageShot(normalized, false);
    }
  };

  // Sync initial button label & stage media with resolved theme from anti-FOUC inline script
  applyTheme(getCurrentTheme(), false);

  btn.addEventListener("click", () => {
    const next = getCurrentTheme() === "dark" ? "light" : "dark";
    applyTheme(next, true);
  });

  window.addEventListener("storage", (e) => {
    if (e.key === THEME_STORAGE_KEY) {
      applyTheme(e.newValue === "light" ? "light" : "dark", false);
    }
  });
}

/* --------------------------------------------------------------------------
   2. Hero Stage Black-Gold / Warm Platinum Screenshot Switcher
   -------------------------------------------------------------------------- */
function setStageShot(shot, userPicked = true) {
  const stageMedia = document.getElementById("hero-stage-media");
  if (!stageMedia) return;
  const normalized = shot === "light" ? "light" : "dark";
  stageMedia.dataset.activeShot = normalized;
  if (userPicked) stageMedia.dataset.userPicked = "true";
  document.querySelectorAll("[data-stage-shot]").forEach((b) => {
    b.classList.toggle("is-active", b.dataset.stageShot === normalized);
  });
}

function initHeroStageSwitcher() {
  document.querySelectorAll("[data-stage-shot]").forEach((btn) => {
    btn.addEventListener("click", () => {
      setStageShot(btn.dataset.stageShot, true);
    });
  });
}

/* --------------------------------------------------------------------------
   2.5 Full Workflow Multi-View Showcase Switcher (Deliveries / Resumes / Funnel)
   -------------------------------------------------------------------------- */
function initWorkflowShowcase() {
  const stage = document.getElementById("workflow-stage");
  const tabs = [...document.querySelectorAll("[data-wf-view]")];
  const panels = [...document.querySelectorAll("[data-wf-panel]")];
  if (!stage || !tabs.length || !panels.length) return;

  const activate = (viewKey) => {
    stage.dataset.activeView = viewKey;
    tabs.forEach((tab) => {
      const active = tab.dataset.wfView === viewKey;
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-selected", String(active));
    });
    panels.forEach((panel) => {
      const active = panel.dataset.wfPanel === viewKey;
      panel.hidden = !active;
      panel.classList.toggle("is-active", active);
    });
  };

  tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      activate(tab.dataset.wfView);
    });
  });
}

/* --------------------------------------------------------------------------
   3. OS Detection + Live GitHub Releases / Stars Hydration
   -------------------------------------------------------------------------- */
function detectVisitorOs() {
  const ua = (navigator.userAgent || "").toLowerCase();
  const plat = (navigator.platform || "").toLowerCase();
  if (ua.includes("win") || plat.includes("win")) return "windows";
  if (ua.includes("mac") || plat.includes("mac")) return "macos";
  if (ua.includes("linux") || plat.includes("linux")) return "linux";
  return "windows";
}

function highlightDetectedOs(osKey) {
  document.querySelectorAll("[data-os-card]").forEach((el) => {
    el.classList.toggle("is-detected", el.dataset.osCard === osKey);
  });
  const heroBtn = document.getElementById("hero-os-download");
  if (!heroBtn) return;
  heroBtn.textContent = UI.osDownload[osKey] || UI.downloadLatest;
}

const RELEASE_STATE_CACHE_KEY = "offerrouter_release_state_v3";
const RELEASE_API_CACHE_KEY = "offerrouter_release_api_v3";
const API_CACHE_TTL_MS = 5 * 60 * 1000;
const API_FAILURE_BACKOFF_MS = 10 * 60 * 1000;
const RELEASE_REFRESH_INTERVAL_MS = 5 * 60 * 1000;
const RELEASE_FETCH_TIMEOUT_MS = 7000;

let currentReleaseState = null;
let releaseRefreshTimer = null;

function getStaticFallbackTag() {
  const card = document.querySelector("[data-platform][data-fallback-tag]");
  return card?.dataset.fallbackTag || "v1.2.6";
}

function markStaticFallbackLinks() {
  document.querySelectorAll("[data-asset-key]").forEach((a) => {
    if (a.dataset.assetVersion) return;
    const card = a.closest("[data-fallback-tag]");
    if (card && card.dataset.fallbackTag) a.dataset.assetVersion = card.dataset.fallbackTag;
  });
  const heroBtn = document.getElementById("hero-os-download");
  if (heroBtn && !heroBtn.dataset.assetVersion && heroBtn.dataset.fallbackTag) {
    heroBtn.dataset.assetVersion = heroBtn.dataset.fallbackTag;
  }
}

function setSyncNote(message) {
  const note = document.getElementById("download-sync-note");
  if (!note) return;
  if (message) {
    note.hidden = false;
    note.textContent = message;
  } else {
    note.hidden = true;
    note.textContent = "";
  }
}

function readCachedReleaseState() {
  try {
    const cached = JSON.parse(localStorage.getItem(RELEASE_STATE_CACHE_KEY) || "null");
    if (!cached || typeof cached.ts !== "number") return null;
    if (Date.now() - cached.ts > 7 * 24 * 60 * 60 * 1000) return null;
    return ReleaseCore.normalizeSiteState(cached.state);
  } catch {
    return null;
  }
}

function cacheReleaseState(state) {
  try {
    localStorage.setItem(RELEASE_STATE_CACHE_KEY, JSON.stringify({ ts: Date.now(), state }));
  } catch {}
}

function readApiCache() {
  try {
    const cached = JSON.parse(sessionStorage.getItem(RELEASE_API_CACHE_KEY) || "null");
    return cached && typeof cached === "object" ? cached : null;
  } catch {
    return null;
  }
}

function writeApiCache(entry) {
  try {
    sessionStorage.setItem(RELEASE_API_CACHE_KEY, JSON.stringify(entry));
  } catch {}
}

function trustedAssetFor(state, assetKey) {
  const asset = ReleaseCore.getAsset(state, assetKey);
  if (!asset) return null;
  const pid = ReleaseCore.getPlatformForAssetKey(assetKey);
  const platform = pid && state.platforms ? state.platforms[pid] : null;
  if (!platform || !platform.tag) return null;
  if (!ReleaseCore.isTrustedDownloadUrl(asset.url, platform.tag, state.repo || ReleaseCore.REPO, asset.name)) {
    return null;
  }
  return { asset, platform, pid };
}

function applyReleaseState(state, osKey) {
  if (!state) return;
  currentReleaseState = state;

  if (typeof state.stars === "number") {
    const starEl = document.getElementById("github-star-count");
    if (starEl) starEl.textContent = `${state.stars} Stars`;
  }

  const tag = state.tag || "";
  const navBadge = document.getElementById("nav-version-badge");
  if (navBadge && tag) navBadge.textContent = tag;

  const platforms = state.platforms || {};
  let anyFallback = false;

  const winSetup = trustedAssetFor(state, "win-setup");
  if (winSetup && winSetup.asset.size) {
    const mb = ReleaseCore.formatSizeMb(winSetup.asset.size);
    const factSize = document.getElementById("fact-size-val");
    if (factSize) factSize.textContent = mb;
    const heroMeta = document.getElementById("hero-release-meta");
    if (heroMeta) heroMeta.textContent = UI.heroMeta(mb);
  }

  document.querySelectorAll("[data-platform]").forEach((card) => {
    const pid = card.dataset.platform;
    const platform = platforms[pid];
    const fallbackTag = card.dataset.fallbackTag || getStaticFallbackTag();
    const versionEl = card.querySelector("[data-platform-version]");
    const statusEl = card.querySelector("[data-platform-status]");

    if (platform && platform.tag) {
      const isFallback = Boolean(tag && ReleaseCore.compareSemverTag(platform.tag, tag) < 0);
      card.dataset.releaseState = isFallback ? "fallback" : "latest";
      card.classList.toggle("is-fallback", isFallback);
      if (versionEl) versionEl.textContent = platform.tag;
      if (statusEl) {
        statusEl.hidden = !isFallback;
        statusEl.textContent = isFallback ? UI.platformFallback(platform.tag, tag) : "";
      }
      if (isFallback) anyFallback = true;
    } else {
      card.dataset.releaseState = "fallback";
      card.classList.add("is-fallback");
      if (versionEl && fallbackTag) versionEl.textContent = fallbackTag;
      if (statusEl) {
        statusEl.hidden = false;
        statusEl.textContent = UI.platformUnavailable(fallbackTag, tag);
      }
      anyFallback = true;
    }
  });

  document.querySelectorAll("[data-asset-key]").forEach((a) => {
    const resolved = trustedAssetFor(state, a.dataset.assetKey);
    if (resolved) {
      a.href = resolved.asset.url;
      a.dataset.assetVersion = resolved.platform.tag;
      if (resolved.asset.sha256) a.dataset.sha256 = resolved.asset.sha256;
      else delete a.dataset.sha256;
      a.removeAttribute("aria-disabled");
      a.classList.remove("is-unavailable");
    } else {
      const card = a.closest("[data-fallback-tag]");
      if (card && card.dataset.fallbackTag) a.dataset.assetVersion = card.dataset.fallbackTag;
    }
  });

  document.querySelectorAll("[data-spec-name]").forEach((el) => {
    const resolved = trustedAssetFor(state, el.dataset.specName);
    if (resolved && resolved.asset.name) el.textContent = resolved.asset.name;
  });

  document.querySelectorAll("[data-spec-size]").forEach((el) => {
    const key = el.dataset.specSize;
    const resolved = trustedAssetFor(state, key);
    if (resolved && resolved.asset.size) {
      el.textContent = UI.specSize(ReleaseCore.formatSizeMb(resolved.asset.size), key === "win-portable");
    }
  });

  const heroBtn = document.getElementById("hero-os-download");
  if (heroBtn) {
    const pid = ReleaseCore.getPlatformForOs(osKey);
    const def = ReleaseCore.getPlatform(pid);
    const platform = platforms[pid];
    const resolved = platform && def ? trustedAssetFor(state, def.primary) : null;
    const osName = osKey === "macos" ? "macOS" : osKey === "linux" ? "Linux" : "Windows";
    const fallbackTag = heroBtn.dataset.fallbackTag || getStaticFallbackTag();
    if (platform && platform.tag && resolved) {
      const isFallback = Boolean(tag && ReleaseCore.compareSemverTag(platform.tag, tag) < 0);
      heroBtn.href = resolved.asset.url;
      heroBtn.textContent = UI.heroOsCta(osName, platform.tag, isFallback);
      heroBtn.dataset.assetVersion = platform.tag;
      heroBtn.dataset.releaseState = isFallback ? "fallback" : "latest";
      heroBtn.classList.toggle("is-fallback", isFallback);
    } else {
      heroBtn.textContent = UI.heroOsCta(osName, fallbackTag, true);
      heroBtn.dataset.assetVersion = fallbackTag;
      heroBtn.dataset.releaseState = "fallback";
      heroBtn.classList.add("is-fallback");
    }
  }

  const lead = document.getElementById("download-version-lead");
  if (lead && tag) lead.textContent = UI.downloadLead(tag, anyFallback);

  const repo = state.repo || ReleaseCore.REPO;
  const trustedHtmlUrl =
    state.html_url && ReleaseCore.isTrustedReleasePageUrl(state.html_url, tag, repo)
      ? state.html_url
      : ReleaseCore.RELEASES_FALLBACK;

  const closeCta = document.getElementById("close-release-cta");
  if (closeCta) {
    closeCta.href = trustedHtmlUrl;
    if (tag) closeCta.textContent = UI.closeCta(tag);
  }

  document.querySelectorAll("[data-release-tag-link]").forEach((a) => {
    a.href = trustedHtmlUrl;
  });
}

function acceptReleaseState(incoming, osKey) {
  if (!incoming) return false;
  let nextState = incoming;
  if (currentReleaseState) {
    const merged = ReleaseCore.mergeSiteState(currentReleaseState, incoming);
    if (!merged.ok) return false;
    nextState = merged.state;
    if (merged.changed) applyReleaseState(nextState, osKey);
  } else {
    applyReleaseState(nextState, osKey);
  }
  currentReleaseState = nextState;
  cacheReleaseState(nextState);
  setSyncNote("");
  return true;
}

async function fetchSameOriginRelease() {
  try {
    const res = await fetch("./release.json", { cache: "no-cache", credentials: "same-origin" });
    if (!res.ok) return null;
    const data = await res.json();
    return ReleaseCore.normalizeSiteState(data);
  } catch {
    return null;
  }
}

async function fetchWithTimeout(url, opts = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), RELEASE_FETCH_TIMEOUT_MS);
  try {
    return await fetch(url, { ...opts, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function refreshFromGitHubApi(osKey) {
  const cache = readApiCache();
  if (cache) {
    if (typeof cache.backoffUntil === "number" && cache.backoffUntil > Date.now()) return false;
    if (cache.data && typeof cache.ts === "number" && Date.now() - cache.ts < API_CACHE_TTL_MS) {
      const cachedCandidate = ReleaseCore.normalizeManifest(cache.data.manifest, {
        expectedTag: cache.data.tag,
      });
      if (cachedCandidate.ok) {
        const merged = ReleaseCore.mergeReleaseState(currentReleaseState, cachedCandidate, {
          releaseMeta: cache.data.releaseMeta,
        });
        if (merged.ok) {
          if (merged.changed) applyReleaseState(merged.state, osKey);
          currentReleaseState = merged.state;
          cacheReleaseState(merged.state);
          setSyncNote("");
          return true;
        }
      }
    }
  }

  let relRes;
  let repoRes = null;
  try {
    const [rel, repo] = await Promise.all([
      fetchWithTimeout(`https://api.github.com/repos/${ReleaseCore.REPO}/releases/latest`, {
        headers: { Accept: "application/vnd.github+json" },
        credentials: "omit",
        cache: "no-store",
      }),
      fetchWithTimeout(`https://api.github.com/repos/${ReleaseCore.REPO}`, {
        headers: { Accept: "application/vnd.github+json" },
        credentials: "omit",
        cache: "no-store",
      }).catch(() => null),
    ]);
    relRes = rel;
    repoRes = repo;
  } catch {
    writeApiCache({ ts: 0, data: null, backoffUntil: Date.now() + API_FAILURE_BACKOFF_MS });
    return false;
  }

  if (!relRes || !relRes.ok) {
    let backoffMs = API_FAILURE_BACKOFF_MS;
    const reset = Number(relRes?.headers?.get("x-ratelimit-reset"));
    if (Number.isFinite(reset) && reset > 0) {
      backoffMs = Math.min(Math.max(reset * 1000 - Date.now(), 60 * 1000), 30 * 60 * 1000);
    }
    writeApiCache({ ts: 0, data: null, backoffUntil: Date.now() + backoffMs });
    return false;
  }

  let relJson;
  try {
    relJson = await relRes.json();
  } catch {
    return false;
  }
  const tag = ReleaseCore.normalizeTag(relJson?.tag_name || relJson?.tag || "");
  if (!ReleaseCore.isValidTag(tag)) return false;

  // The public API is only used to locate the release-published latest.json.
  // Its raw asset list must never populate or overwrite download links.
  const manifestAsset = Array.isArray(relJson.assets)
    ? relJson.assets.find((a) => a && a.name === "latest.json")
    : null;
  const manifestUrl = manifestAsset?.browser_download_url || "";
  if (!ReleaseCore.isTrustedManifestUrl(manifestUrl, tag, ReleaseCore.REPO)) {
    writeApiCache({ ts: Date.now(), data: null, backoffUntil: Date.now() + 2 * 60 * 1000 });
    return false;
  }

  let manifestRaw;
  try {
    const manifestRes = await fetchWithTimeout(manifestUrl, {
      headers: { Accept: "application/json" },
      credentials: "omit",
      cache: "no-store",
    });
    if (!manifestRes.ok) return false;
    manifestRaw = await manifestRes.json();
  } catch {
    // CORS/network failure: same-origin release.json + scheduled workflow compensate.
    writeApiCache({ ts: 0, data: null, backoffUntil: Date.now() + API_FAILURE_BACKOFF_MS });
    return false;
  }

  const candidate = ReleaseCore.normalizeManifest(manifestRaw, { expectedTag: tag });
  if (!candidate.ok) return false;

  let repoJson = null;
  if (repoRes && repoRes.ok) {
    try {
      repoJson = await repoRes.json();
    } catch {}
  }
  const releaseMeta = {
    tag: candidate.tag,
    name: relJson.name || candidate.name,
    published_at: relJson.published_at || candidate.published_at,
    html_url:
      relJson.html_url || candidate.html_url || `https://github.com/${ReleaseCore.REPO}/releases/tag/${candidate.tag}`,
    body: typeof relJson.body === "string" ? relJson.body.slice(0, 4000) : candidate.body,
    stars:
      typeof repoJson?.stargazers_count === "number"
        ? repoJson.stargazers_count
        : currentReleaseState?.stars ?? candidate.stars,
    manifestUrl,
  };

  const merged = ReleaseCore.mergeReleaseState(currentReleaseState, candidate, { releaseMeta });
  if (!merged.ok) return false;

  writeApiCache({
    ts: Date.now(),
    data: { tag: candidate.tag, manifest: manifestRaw, releaseMeta },
    backoffUntil: 0,
  });
  if (merged.changed) applyReleaseState(merged.state, osKey);
  currentReleaseState = merged.state;
  cacheReleaseState(merged.state);
  setSyncNote("");
  return true;
}

async function refreshReleaseData(osKey) {
  if (document.visibilityState && document.visibilityState !== "visible") return;
  if (typeof navigator.onLine === "boolean" && !navigator.onLine) return;
  const localState = await fetchSameOriginRelease();
  if (localState) acceptReleaseState(localState, osKey);
  await refreshFromGitHubApi(osKey);
}

function startReleaseBackgroundRefresh(osKey) {
  if (releaseRefreshTimer) return;
  releaseRefreshTimer = setInterval(() => {
    refreshReleaseData(osKey);
  }, RELEASE_REFRESH_INTERVAL_MS);
  window.addEventListener("online", () => {
    refreshReleaseData(osKey);
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") refreshReleaseData(osKey);
  });
}

async function hydrateReleaseData(osKey) {
  const cached = readCachedReleaseState();
  if (cached) {
    currentReleaseState = cached;
    applyReleaseState(cached, osKey);
  }

  const localState = await fetchSameOriginRelease();
  const localAccepted = localState ? acceptReleaseState(localState, osKey) : false;
  if (!localAccepted) {
    setSyncNote(UI.offlineNote(currentReleaseState?.tag || getStaticFallbackTag()));
  }

  await refreshFromGitHubApi(osKey);
  startReleaseBackgroundRefresh(osKey);
}

/* --------------------------------------------------------------------------
   4. Live Interactive Risk & Match Router Simulator (3 tracks x 2 company intel modes)
   -------------------------------------------------------------------------- */
const SIM_DATA = {
  ai_algo: [
    {
      id: "ai-1",
      title: "AI Agent 应用研发工程师",
      company: "青屿云数科技（示例）",
      meta: "上海 · 徐汇区 · C轮 · 500-999人 · 技术负责人直招",
      salary: "28-42K·15薪",
      matchScore: 94,
      advice: "推荐沟通",
      skills: ["LLM Agent", "RAG 混合检索", "Python / Rust", "评测闭环"],
      greeting: "陈总您好，看到贵司在招 AI Agent 应用研发。我过去两年主要在做企业知识库 RAG 架构与多工具 Agent 编排，对检索召回和坏例评测闭环比较熟，方便发份简历进一步沟通岗位侧重吗？",
      modes: {
        balanced: {
          zone: "GREEN",
          label: "绿区 · 常规直投",
          riskScore: 10,
          evidence: ["业务技术负责人直招，无外包与收费实训特征", "C轮 500-999 人成长型自研团队，工商参保与披露一致", "JD 与候选人 Agent / RAG 核心经历高度吻合"],
        },
        big_tech: {
          zone: "GREEN",
          label: "绿区 · 稳健优先",
          riskScore: 8,
          evidence: ["C轮中大规模规范融资企业，稳健模式正向加分", "核心研发自研岗位，无驻场或人力外派标识", "技术栈与目标薪资区间完全命中"],
        },
      },
    },
    {
      id: "ai-2",
      title: "大模型工程效能与评测工程师",
      company: "启明云动网络（示例）",
      meta: "上海 · 徐汇区 · 已上市 · 1000-9999人 · HRBP",
      salary: "24-36K·15薪",
      matchScore: 88,
      advice: "匹配良好",
      skills: ["模型评测集", "幻觉检测", "Prompt 调优", "Docker"],
      greeting: "陆女士您好，看到贵司大模型评测平台岗位。我之前搭过离线/在线 RAG 评测集和坏例回流工具，平时 Python 和工程自动化用得比较多，方便先看下简历聊聊具体业务场景吗？",
      modes: {
        balanced: {
          zone: "GREEN",
          label: "绿区 · 常规直投",
          riskScore: 14,
          evidence: ["上市公司与 HRBP 在通用背调模式下中性展示，无外包信号", "岗位职责清晰，无画饼或培训引流特征", "评测与工程效能方向匹配良好"],
        },
        big_tech: {
          zone: "GREEN",
          label: "绿区 · 大厂优先",
          riskScore: 5,
          evidence: ["已上市千人以上规模企业，命中大厂稳健优先加分规则", "业务线稳定，技术团队建制规范", "推荐作为稳健梯队优先沟通"],
        },
      },
    },
    {
      id: "ai-3",
      title: "大模型驻场开发工程师（客户项目组）",
      company: "远帆软件外包服务（示例）",
      meta: "上海 · 浦东新区 · 不需要融资 · 驻场外包 · 招聘顾问",
      salary: "18-24K",
      matchScore: 64,
      advice: "匹配偏低",
      skills: ["Python 接口", "驻场联调"],
      greeting: "您好，看到该岗位标注为驻场项目组形式，想先确认一下劳动合同主体与日常办公安排，方便的话再进一步交换简历。",
      modes: {
        balanced: {
          zone: "RED",
          label: "红区 · 外包预警",
          riskScore: 86,
          evidence: ["JD 明确出现「外包驻场」与人力服务特征", "合同主体与实际用工方分离，列表直接标出外包预警微标", "薪资位于期望下沿，建议慎重决定是否沟通"],
        },
        big_tech: {
          zone: "RED",
          label: "红区 · 外包拦截",
          riskScore: 90,
          evidence: ["非自研主体 + 驻场外包，在稳健模式下触发高风险预警", "企业无规范融资信息，职业成长路径受限", "批量快捷选岗默认跳过，支持一键拉黑"],
        },
      },
    },
  ],
  qa_ai: [
    {
      id: "qa-1",
      title: "AI 应用测试与语音评测工程师",
      company: "声域智能科技（示例）",
      meta: "广州 · 天河区 · B轮 · 100-499人 · 测试负责人",
      salary: "16-24K·14薪",
      matchScore: 93,
      advice: "推荐沟通",
      skills: ["大模型评测", "语音交互", "Python / Pytest", "接口自动化"],
      greeting: "您好，看到贵司在招 AI 应用与语音交互评测。我平时主要做大模型问答效果评估、坏例归因和 Python 接口自动化，对对话质量指标和回归脚本比较熟，方便发份简历看看吗？",
      modes: {
        balanced: {
          zone: "GREEN",
          label: "绿区 · 常规直投",
          riskScore: 9,
          evidence: ["命中「语音/AI 评测」智能专题标签", "B轮 100-499 人自研团队，测试负责人直招", "无外包、培训或画饼特征，推荐优先直投"],
        },
        big_tech: {
          zone: "YELLOW",
          label: "黄区 · 规模核对",
          riskScore: 32,
          evidence: ["B轮中小型团队，技术贴合度极高但规模未达千人上市公司门槛", "大厂稳健模式下提示核对业务现金流与团队稳定性", "建议面中重点了解核心产品商业化进展"],
        },
      },
    },
    {
      id: "qa-2",
      title: "软件测试工程师（金融核心业务）",
      company: "华信金服科技（示例）",
      meta: "深圳 · 福田区 · 已上市 · 1000-9999人 · HRBP",
      salary: "18-24K",
      matchScore: 79,
      advice: "匹配良好",
      skills: ["功能测试", "接口测试", "SQL 校验", "缺陷管理"],
      greeting: "您好，看到贵司金融业务测试岗位。我具备完整的功能回归、接口自动化和数据库校验经验，想先了解一下岗位是自研编制还是项目驻场形式，方便的话发份简历给您看下。",
      modes: {
        balanced: {
          zone: "YELLOW",
          label: "黄区 · 探底确认",
          riskScore: 44,
          evidence: ["金融核心业务通常伴随较严合规审计与排期压力", "无明确外包字样，但建议先确认合同归属与加班节奏", "核心测试能力匹配良好"],
        },
        big_tech: {
          zone: "GREEN",
          label: "绿区 · 稳健平台",
          riskScore: 18,
          evidence: ["已上市千人以上规模金融科技公司，组织规范度高", "在稳健优先模式下风险权重下调", "适合看重平台稳定性的候选人"],
        },
      },
    },
    {
      id: "qa-3",
      title: "零基础 AI 测试实训生（岗前培训）",
      company: "优才实训中心（示例）",
      meta: "广州 · 白云区 · 0-20人 · 招聘专员",
      salary: "8-14K",
      matchScore: 26,
      advice: "匹配偏低",
      skills: ["未命中核心技术栈"],
      greeting: "该岗位已触发反诈/培训引流闸门，系统已自动过滤出待看列表，不建议发起沟通。",
      modes: {
        balanced: {
          zone: "RED",
          label: "红区 · 培训引流拦截",
          riskScore: 95,
          evidence: ["命中「零基础 + 岗前培训」高危培训贷/招转培特征", "所有背调模式下均强制拦截，保护求职者免踩坑", "已自动过滤出待沟通队列"],
        },
        big_tech: {
          zone: "RED",
          label: "红区 · 培训引流拦截",
          riskScore: 96,
          evidence: ["命中招转培反诈闸门 + 极小微无融资主体", "强制标红并禁止批量自动打招呼", "建议直接拉黑同主体公司"],
        },
      },
    },
  ],
  backend: [
    {
      id: "be-1",
      title: "Rust / Go 高并发服务端开发工程师",
      company: "云帆基础软件（示例）",
      meta: "杭州 · 滨江区 · C轮 · 500-999人 · 架构师直招",
      salary: "30-45K·15薪",
      matchScore: 96,
      advice: "推荐沟通",
      skills: ["Rust / Go", "高并发微服务", "PostgreSQL", "Redis / K8s"],
      greeting: "您好，看到贵司 Rust / Go 服务端岗位。我最近三年主要负责高并发微服务和存储引擎研发，对 PostgreSQL 调优和线上性能排查比较有经验，方便发份简历细聊架构方向吗？",
      modes: {
        balanced: {
          zone: "GREEN",
          label: "绿区 · 常规直投",
          riskScore: 8,
          evidence: ["架构师直招基础软件自研岗位，技术含量高", "命中「高并发/微服务」智能标签，核心栈 100% 覆盖", "无外包与不良口碑信号"],
        },
        big_tech: {
          zone: "GREEN",
          label: "绿区 · 稳健优先",
          riskScore: 6,
          evidence: ["C轮 500+ 人基础软件企业，研发投入稳定", "理想薪资高亮区间内，匹配分 96", "推荐置顶收藏并优先沟通"],
        },
      },
    },
    {
      id: "be-2",
      title: "Java 后端开发（电商中台）",
      company: "星驰零售集团（示例）",
      meta: "上海 · 长宁区 · 已上市 · 10000人以上 · HRBP",
      salary: "24-35K·15薪",
      matchScore: 84,
      advice: "匹配良好",
      skills: ["Java / Spring", "分布式事务", "MySQL", "Kafka"],
      greeting: "您好，看到贵司电商中台后端岗位。我有三年高并发交易链路与消息队列优化经验，对分布式事务和稳定性治理比较熟悉，方便先发份简历给业务团队看下吗？",
      modes: {
        balanced: {
          zone: "GREEN",
          label: "绿区 · 常规直投",
          riskScore: 12,
          evidence: ["万人上市公司中性展示，无异常负面标签", "核心中台业务明确，薪资符合预期", "可直接投递沟通"],
        },
        big_tech: {
          zone: "GREEN",
          label: "绿区 · 大厂首选",
          riskScore: 4,
          evidence: ["万人已上市头部平台，命中大厂稳健优先最高加分档", "简历背书与规范度俱佳", "优先推荐投递"],
        },
      },
    },
    {
      id: "be-3",
      title: "后端驻场开发（某大厂外包团队）",
      company: "示例数科外包服务",
      meta: "深圳 · 南山区 · 1000-9999人 · 驻场外包 · 招聘顾问",
      salary: "16-22K",
      matchScore: 66,
      advice: "匹配偏低",
      skills: ["Go / Java", "需求迭代"],
      greeting: "您好，看到该岗位为驻场外包模式，想先了解下驻场周期、转正机制和薪资结构，再决定是否推进面试。",
      modes: {
        balanced: {
          zone: "RED",
          label: "红区 · 外包预警",
          riskScore: 84,
          evidence: ["命中大厂驻场外包 + 人力服务商特征", "通用背调模式下已标红提示风险", "不建议优先消耗每日沟通额度"],
        },
        big_tech: {
          zone: "RED",
          label: "红区 · 外包拦截",
          riskScore: 90,
          evidence: ["外包驻场不符合自研稳健优先标准", "已自动区分于大厂正式编制岗位", "批量投递默认跳过"],
        },
      },
    },
  ],
};

const SIM_DATA_EN = {
  ai_algo: [
    {
      id: "ai-1",
      title: "AI Agent Application Engineer",
      company: "Qingyu Cloud Data (sample)",
      meta: "Shanghai · Xuhui · Series C · 500-999 staff · hiring manager",
      salary: "¥28-42K · 15 mo",
      matchScore: 94,
      advice: "Recommended",
      skills: ["LLM Agents", "Hybrid RAG", "Python / Rust", "Eval loops"],
      greeting: "Hi, I saw you're hiring for AI Agent application engineering. For the past two years I've focused on enterprise knowledge-base RAG architecture and multi-tool agent orchestration, and I'm comfortable with retrieval recall and bad-case evaluation loops. Could I send over my resume to talk about where the role is headed?",
      modes: {
        balanced: {
          zone: "GREEN",
          label: "Green · apply directly",
          riskScore: 10,
          evidence: ["Posted by the engineering lead, no outsourcing or paid-training signals", "Series C team of 500-999, registry and social-insurance data match the listing", "JD lines up closely with the candidate's agent / RAG experience"],
        },
        big_tech: {
          zone: "GREEN",
          label: "Green · stability first",
          riskScore: 8,
          evidence: ["Series C, mid-to-large, well-funded company — a positive in stability mode", "Core R&D role with no on-site placement or staffing-agency markers", "Tech stack and salary band both hit the target"],
        },
      },
    },
    {
      id: "ai-2",
      title: "LLM Engineering Productivity & Evaluation Engineer",
      company: "Qiming Cloud Motion (sample)",
      meta: "Shanghai · Xuhui · Publicly listed · 1,000-9,999 staff · HRBP",
      salary: "¥24-36K · 15 mo",
      matchScore: 88,
      advice: "Strong match",
      skills: ["Model eval sets", "Hallucination detection", "Prompt tuning", "Docker"],
      greeting: "Hi, I'm reaching out about the LLM evaluation platform role. I've built offline and online RAG evaluation sets and bad-case feedback tooling, and I use Python and engineering automation heavily day to day. Would you be open to a quick look at my resume and a chat about the actual business scenarios?",
      modes: {
        balanced: {
          zone: "GREEN",
          label: "Green · apply directly",
          riskScore: 14,
          evidence: ["Listed company with an HRBP contact, shown neutrally in general mode — no outsourcing signals", "Clear responsibilities, no vague promises or training-funnel markers", "Evaluation and engineering productivity are a solid fit"],
        },
        big_tech: {
          zone: "GREEN",
          label: "Green · big tech preferred",
          riskScore: 5,
          evidence: ["Listed company with 1,000+ staff, earns the big-tech stability bonus", "Stable business line with a properly structured engineering team", "Recommended as a priority in the stability tier"],
        },
      },
    },
    {
      id: "ai-3",
      title: "LLM On-site Developer (client project team)",
      company: "Yuanfan Software Outsourcing (sample)",
      meta: "Shanghai · Pudong · no funding · on-site outsourcing · recruiter",
      salary: "¥18-24K",
      matchScore: 64,
      advice: "Weak match",
      skills: ["Python APIs", "On-site integration"],
      greeting: "Hi, I see this role is described as an on-site project team. Before going further, could you confirm who the employment contract is with and what day-to-day working arrangements look like? Happy to exchange resumes after that.",
      modes: {
        balanced: {
          zone: "RED",
          label: "Red · outsourcing alert",
          riskScore: 86,
          evidence: ["The JD explicitly mentions \"on-site outsourcing\" and staffing services", "Contracting entity differs from the actual employer; the listing carries an outsourcing badge", "Salary sits at the bottom of the target range — think carefully before applying"],
        },
        big_tech: {
          zone: "RED",
          label: "Red · outsourcing blocked",
          riskScore: 90,
          evidence: ["Non-product entity plus on-site outsourcing trips a high-risk alert in stability mode", "No funding information and a limited career path", "Skipped by default in batch selection, with one-click blocking"],
        },
      },
    },
  ],
  qa_ai: [
    {
      id: "qa-1",
      title: "AI Application & Voice Evaluation Engineer",
      company: "Shengyu Intelligent Tech (sample)",
      meta: "Guangzhou · Tianhe · Series B · 100-499 staff · QA lead",
      salary: "¥16-24K · 14 mo",
      matchScore: 93,
      advice: "Recommended",
      skills: ["LLM evaluation", "Voice interaction", "Python / Pytest", "API automation"],
      greeting: "Hi, I saw the opening for AI application and voice-interaction evaluation. I mostly work on LLM Q&A quality assessment, bad-case attribution and Python API automation, and I'm familiar with dialogue-quality metrics and regression scripts. Could I send my resume over?",
      modes: {
        balanced: {
          zone: "GREEN",
          label: "Green · apply directly",
          riskScore: 9,
          evidence: ["Matches the \"voice / AI evaluation\" smart tag", "Series B team of 100-499, posted directly by the QA lead", "No outsourcing, training or vague-promise signals — apply first"],
        },
        big_tech: {
          zone: "YELLOW",
          label: "Yellow · check scale",
          riskScore: 32,
          evidence: ["Series B mid-size team: great technical fit, but below the 1,000+ listed-company bar", "Stability mode flags cash flow and team stability for review", "Ask about core-product commercialisation in the interview"],
        },
      },
    },
    {
      id: "qa-2",
      title: "Software QA Engineer (core financial systems)",
      company: "Huaxin Financial Tech (sample)",
      meta: "Shenzhen · Futian · Publicly listed · 1,000-9,999 staff · HRBP",
      salary: "¥18-24K",
      matchScore: 79,
      advice: "Strong match",
      skills: ["Functional testing", "API testing", "SQL validation", "Defect management"],
      greeting: "Hi, I'm interested in the financial-systems QA role. I have full functional regression, API automation and database-validation experience. Could you tell me whether this is an in-house headcount or a project on-site role? Happy to send my resume either way.",
      modes: {
        balanced: {
          zone: "YELLOW",
          label: "Yellow · verify details",
          riskScore: 44,
          evidence: ["Core financial systems usually come with strict compliance audits and schedule pressure", "No outsourcing wording, but confirm the contracting entity and overtime rhythm", "Core testing skills are a good match"],
        },
        big_tech: {
          zone: "GREEN",
          label: "Green · stable platform",
          riskScore: 18,
          evidence: ["Listed financial-tech company with 1,000+ staff and strong organisational maturity", "Risk weighting is reduced in stability-first mode", "Well suited to candidates who value platform stability"],
        },
      },
    },
    {
      id: "qa-3",
      title: "Entry-level AI Testing Trainee (pre-employment training)",
      company: "Youcai Training Centre (sample)",
      meta: "Guangzhou · Baiyun · 0-20 staff · recruiter",
      salary: "¥8-14K",
      matchScore: 26,
      advice: "Weak match",
      skills: ["Core stack not matched"],
      greeting: "This listing has tripped the anti-fraud / training-funnel gate. The system has already filtered it out of your queue, and outreach is not recommended.",
      modes: {
        balanced: {
          zone: "RED",
          label: "Red · training funnel blocked",
          riskScore: 95,
          evidence: ["Matches the high-risk \"entry-level + pre-employment training\" pattern (training loans / recruit-to-train)", "Blocked in every due-diligence mode to keep job seekers safe", "Already filtered out of the outreach queue"],
        },
        big_tech: {
          zone: "RED",
          label: "Red · training funnel blocked",
          riskScore: 96,
          evidence: ["Anti-fraud gate plus a tiny unfunded entity", "Force-flagged red and barred from batch automated outreach", "Recommend blocking all companies under the same entity"],
        },
      },
    },
  ],
  backend: [
    {
      id: "be-1",
      title: "Rust / Go High-Concurrency Backend Engineer",
      company: "Yunfan Infrastructure Software (sample)",
      meta: "Hangzhou · Binjiang · Series C · 500-999 staff · architect",
      salary: "¥30-45K · 15 mo",
      matchScore: 96,
      advice: "Recommended",
      skills: ["Rust / Go", "High-concurrency microservices", "PostgreSQL", "Redis / K8s"],
      greeting: "Hi, I saw the Rust / Go backend role. For the last three years I've led high-concurrency microservices and storage-engine work, and I'm experienced with PostgreSQL tuning and production performance debugging. Could I send my resume to talk architecture?",
      modes: {
        balanced: {
          zone: "GREEN",
          label: "Green · apply directly",
          riskScore: 8,
          evidence: ["Posted by the architect for a core infrastructure role — high technical depth", "Matches the \"high-concurrency / microservices\" tag with 100% core-stack coverage", "No outsourcing or negative-reputation signals"],
        },
        big_tech: {
          zone: "GREEN",
          label: "Green · stability first",
          riskScore: 6,
          evidence: ["Series C infrastructure company with 500+ staff and steady R&D investment", "Salary sits in the highlighted ideal band; match score 96", "Pin it and reach out first"],
        },
      },
    },
    {
      id: "be-2",
      title: "Java Backend Developer (e-commerce platform)",
      company: "Xingchi Retail Group (sample)",
      meta: "Shanghai · Changning · Publicly listed · 10,000+ staff · HRBP",
      salary: "¥24-35K · 15 mo",
      matchScore: 84,
      advice: "Strong match",
      skills: ["Java / Spring", "Distributed transactions", "MySQL", "Kafka"],
      greeting: "Hi, I'm interested in the e-commerce platform backend role. I have three years of high-concurrency transaction-path and message-queue optimisation experience, and I'm comfortable with distributed transactions and stability engineering. Could I send my resume to the team?",
      modes: {
        balanced: {
          zone: "GREEN",
          label: "Green · apply directly",
          riskScore: 12,
          evidence: ["A 10,000+ listed company shown neutrally, with no abnormal negative tags", "Clear core platform business and salary in line with expectations", "Safe to apply directly"],
        },
        big_tech: {
          zone: "GREEN",
          label: "Green · big tech top pick",
          riskScore: 4,
          evidence: ["Top-tier listed platform with 10,000+ staff, earning the highest stability bonus tier", "Strong resume backing and organisational maturity", "Top recommendation to apply"],
        },
      },
    },
    {
      id: "be-3",
      title: "Backend On-site Developer (big-tech outsourcing team)",
      company: "Sample Digital Outsourcing (sample)",
      meta: "Shenzhen · Nanshan · 1,000-9,999 staff · on-site outsourcing · recruiter",
      salary: "¥16-22K",
      matchScore: 66,
      advice: "Weak match",
      skills: ["Go / Java", "Requirement iteration"],
      greeting: "Hi, I see this is an on-site outsourcing role. Could you share the on-site duration, conversion-to-permanent policy and salary structure before I decide whether to proceed?",
      modes: {
        balanced: {
          zone: "RED",
          label: "Red · outsourcing alert",
          riskScore: 84,
          evidence: ["Matches the big-tech on-site outsourcing + staffing-vendor pattern", "Flagged red in general due-diligence mode", "Not worth spending your daily outreach quota on"],
        },
        big_tech: {
          zone: "RED",
          label: "Red · outsourcing blocked",
          riskScore: 90,
          evidence: ["On-site outsourcing does not meet the in-house stability-first bar", "Automatically separated from official big-tech headcount roles", "Skipped by default in batch applications"],
        },
      },
    },
  ],
};

const SIM_DATA_ACTIVE = IS_EN ? SIM_DATA_EN : SIM_DATA;

function initRouterSimulator() {
  const listEl = document.getElementById("sim-job-list");
  const inspEl = document.getElementById("sim-inspector");
  const trackBox = document.getElementById("sim-track-group");
  const riskBox = document.getElementById("sim-risk-group");
  if (!listEl || !inspEl || !trackBox || !riskBox) return;

  let activeTrack = "ai_algo";
  let activeRisk = "balanced";
  let selectedId = SIM_DATA_ACTIVE[activeTrack][0].id;

  const esc = (s) =>
    String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  function render() {
    const jobs = SIM_DATA_ACTIVE[activeTrack];
    if (!jobs.some((j) => j.id === selectedId)) {
      selectedId = jobs[0].id;
    }

    listEl.innerHTML = jobs
      .map((j) => {
        const m = j.modes[activeRisk];
        const isSel = j.id === selectedId;
        return `
          <button
            type="button"
            class="sim-job-btn ${isSel ? "is-selected" : ""}"
            role="option"
            aria-selected="${isSel}"
            data-job-id="${esc(j.id)}"
          >
            <div class="sim-job-top">
              <span class="sim-job-title">${esc(j.title)}</span>
              <span class="sim-job-salary">${esc(j.salary)}</span>
            </div>
            <div class="sim-job-company">${esc(j.company)} · ${esc(j.meta)}</div>
            <div class="sim-job-tags">
              <span class="zone-chip zone-${esc(m.zone)}">${esc(m.label)}</span>
              <span class="match-chip">${esc(UI.matchChip(j.matchScore, m.riskScore, j.advice))}</span>
            </div>
          </button>
        `;
      })
      .join("");

    const activeJob = jobs.find((j) => j.id === selectedId) || jobs[0];
    const m = activeJob.modes[activeRisk];
    inspEl.innerHTML = `
      <div class="insp-head">
        <h3>${esc(activeJob.title)}</h3>
        <p class="insp-sub">${esc(activeJob.company)} · ${esc(activeJob.meta)}</p>
      </div>
      <div class="insp-metrics">
        <div class="insp-metric">
          <span>${UI.metricMatch}</span>
          <strong>${activeJob.matchScore} / 100</strong>
        </div>
        <div class="insp-metric">
          <span>${UI.metricRisk}</span>
          <strong>${m.riskScore} / 100</strong>
        </div>
        <div class="insp-metric">
          <span>${UI.metricAdvice}</span>
          <strong>${esc(activeJob.advice)}</strong>
        </div>
      </div>
      <div class="insp-block">
        <h4>${UI.evidenceTitle}</h4>
        <ul class="insp-evidence">
          ${m.evidence.map((line) => `<li>${esc(line)}</li>`).join("")}
        </ul>
      </div>
      <div class="insp-block">
        <h4>${esc(UI.skillsTitle(activeJob.skills.join(" / ")))}</h4>
        <p class="insp-greeting">${esc(activeJob.greeting)}</p>
      </div>
    `;
  }

  listEl.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-job-id]");
    if (!btn) return;
    selectedId = btn.dataset.jobId;
    render();
  });

  trackBox.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-track]");
    if (!btn) return;
    activeTrack = btn.dataset.track;
    selectedId = SIM_DATA_ACTIVE[activeTrack][0].id;
    trackBox.querySelectorAll("[data-track]").forEach((b) => {
      const on = b === btn;
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-pressed", String(on));
    });
    render();
  });

  riskBox.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-risk]");
    if (!btn) return;
    activeRisk = btn.dataset.risk;
    riskBox.querySelectorAll("[data-risk]").forEach((b) => {
      const on = b === btn;
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-pressed", String(on));
    });
    render();
  });

  render();
}

/* --------------------------------------------------------------------------
   5. Copy Command Buttons & FAQ Expand/Collapse All
   -------------------------------------------------------------------------- */
function initCopyButtons() {
  document.querySelectorAll("[data-copy-target]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const target = document.getElementById(btn.dataset.copyTarget);
      if (!target) return;
      const orig = btn.textContent;
      try {
        await navigator.clipboard.writeText(target.textContent.trim());
        btn.textContent = UI.copied;
      } catch {
        btn.textContent = UI.copyFailed;
      }
      setTimeout(() => {
        btn.textContent = orig;
      }, 1600);
    });
  });
}

function initFaqToggleAll() {
  const btn = document.getElementById("faq-toggle-all");
  const acc = document.getElementById("faq-accordion");
  if (!btn || !acc) return;

  const syncBtn = () => {
    const items = [...acc.querySelectorAll(":scope > details")];
    const allOpen = items.length > 0 && items.every((d) => d.open);
    btn.setAttribute("aria-expanded", String(allOpen));
  };

  btn.addEventListener("click", () => {
    const expand = btn.getAttribute("aria-expanded") !== "true";
    for (const d of acc.querySelectorAll(":scope > details")) {
      d.open = expand;
    }
    syncBtn();
  });

  acc.addEventListener(
    "toggle",
    (e) => {
      if (e.target.matches("#faq-accordion > details")) syncBtn();
    },
    { capture: true }
  );

  syncBtn();
}

/* --------------------------------------------------------------------------
   6. Progressive Scroll Entrance Observer (safe static fallback)
   -------------------------------------------------------------------------- */
function initScrollReveal() {
  const items = [...document.querySelectorAll(".reveal-item")];
  if (!items.length) return;

  if (
    window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
    !("IntersectionObserver" in window)
  ) {
    items.forEach((el) => el.classList.add("is-visible"));
    return;
  }

  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          io.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.08, rootMargin: "0px 0px -30px 0px" }
  );

  items.forEach((el, idx) => {
    el.style.transitionDelay = `${Math.min((idx % 4) * 60, 180)}ms`;
    io.observe(el);
  });
}

/* --------------------------------------------------------------------------
   Boot
   -------------------------------------------------------------------------- */
const osKey = detectVisitorOs();
initThemeToggle();
initHeroStageSwitcher();
initWorkflowShowcase();
highlightDetectedOs(osKey);
markStaticFallbackLinks();
initRouterSimulator();
initCopyButtons();
initFaqToggleAll();
initScrollReveal();
hydrateReleaseData(osKey);
