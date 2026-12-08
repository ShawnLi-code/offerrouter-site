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
      normalized === "dark"
        ? "当前为黑金曜石主题，点击切换为暖铂浅色"
        : "当前为暖铂浅色主题，点击切换为黑金曜石"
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
  const labels = {
    windows: "下载 Windows 最新版",
    macos: "下载 macOS 最新版",
    linux: "下载 Linux 最新版",
  };
  heroBtn.textContent = labels[osKey] || "下载最新桌面版";
}

function compareSemverTag(a = "0.0.0", b = "0.0.0") {
  const parse = (s) =>
    String(s || "")
      .trim()
      .replace(/^v/i, "")
      .split("-")[0]
      .split(".")
      .map((n) => Number.parseInt(n, 10) || 0);
  const pa = parse(a);
  const pb = parse(b);
  for (let i = 0; i < 3; i += 1) {
    if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
  }
  return 0;
}

function formatSizeMb(bytes) {
  if (!bytes || bytes <= 0) return "";
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function applyReleasePayload(payload, osKey) {
  if (!payload) return;

  if (typeof payload.stars === "number") {
    const starEl = document.getElementById("github-star-count");
    if (starEl) starEl.textContent = `${payload.stars} Stars`;
  }

  const tag = payload.tag || "";
  const navBadge = document.getElementById("nav-version-badge");
  if (navBadge && tag) {
    navBadge.textContent = tag;
  }

  const assets = Array.isArray(payload.assets) ? payload.assets : [];
  const findAssetObj = (re) => assets.find((a) => a && re.test(a.name || "")) || null;
  const fallbackUrl = payload.htmlUrl || payload.html_url || RELEASES_FALLBACK;

  const matched = {
    "win-setup": findAssetObj(/setup\.exe$/i),
    "win-portable": findAssetObj(/portable.*\.exe$/i),
    "win-msi": findAssetObj(/\.msi$/i),
    "mac-arm": findAssetObj(/aarch64\.dmg$/i),
    "mac-intel": findAssetObj(/x64\.dmg$/i),
    "linux-appimage": findAssetObj(/\.AppImage$/i),
    "linux-deb": findAssetObj(/\.deb$/i),
  };

  if (matched["win-setup"]?.size) {
    const mb = formatSizeMb(matched["win-setup"].size);
    const factSize = document.getElementById("fact-size-val");
    if (factSize) factSize.textContent = mb;
    const heroMeta = document.getElementById("hero-release-meta");
    if (heroMeta) {
      heroMeta.textContent = `支持 Windows x64、macOS（Apple Silicon / Intel）与 Linux · 安装包轻至 ${mb} · MIT 开源协议`;
    }
  }

  document.querySelectorAll("[data-asset-key]").forEach((a) => {
    const item = matched[a.dataset.assetKey];
    a.href = item?.url || item?.browser_download_url || fallbackUrl;
    if (a.dataset.assetKey === "win-setup" && item?.size) {
      a.textContent = `下载安装包 (.exe · ${formatSizeMb(item.size)})`;
    }
  });

  document.querySelectorAll("[data-spec-name]").forEach((el) => {
    const item = matched[el.dataset.specName];
    if (item?.name) el.textContent = item.name;
  });

  document.querySelectorAll("[data-spec-size]").forEach((el) => {
    const item = matched[el.dataset.specSize];
    if (item?.size) {
      const suffix = el.dataset.specSize === "win-portable" ? "，免安装" : "";
      el.textContent = `（${formatSizeMb(item.size)}${suffix}）`;
    }
  });

  const heroBtn = document.getElementById("hero-os-download");
  if (heroBtn) {
    const osItem =
      osKey === "macos"
        ? matched["mac-arm"]
        : osKey === "linux"
          ? matched["linux-appimage"]
          : matched["win-setup"];
    const osName = osKey === "macos" ? "macOS" : osKey === "linux" ? "Linux" : "Windows";
    heroBtn.href = osItem?.url || osItem?.browser_download_url || fallbackUrl;
    heroBtn.textContent = tag ? `下载 ${osName} 版 (${tag})` : `下载 ${osName} 最新版`;
  }

  const lead = document.getElementById("download-version-lead");
  if (lead && tag) {
    lead.textContent = `所有发行包均由 GitHub Actions 从公开源码自动编译构建，当前最新版本 ${tag}。运行前请在本机准备好 Ego Lite 浏览器（未安装也可先体验离线模式）。`;
  }

  const closeCta = document.getElementById("close-release-cta");
  if (closeCta) {
    closeCta.href = fallbackUrl;
    if (tag) closeCta.textContent = `前往 GitHub Releases 下载 ${tag}`;
  }
}

async function hydrateGitHubData(osKey) {
  let manifestPayload = null;

  // 1. Primary: same-origin release.json (synced automatically by GitHub Actions; zero API rate limits / zero CORS)
  try {
    const localRes = await fetch("./release.json", { cache: "no-cache" });
    if (localRes.ok) {
      const data = await localRes.json();
      manifestPayload = {
        stars: typeof data.stars === "number" ? data.stars : null,
        tag: data.tag || (data.version ? `v${data.version}` : ""),
        htmlUrl: data.html_url || RELEASES_FALLBACK,
        assets: Array.isArray(data.assets) ? data.assets : [],
      };
      applyReleasePayload(manifestPayload, osKey);
    }
  } catch {}

  // 2. Opportunistic live refresh via GitHub REST API (gracefully ignored on HTTP 403 rate limit)
  const CACHE_KEY = "offerrouter_gh_cache_v2";
  let livePayload = null;
  try {
    const cached = JSON.parse(sessionStorage.getItem(CACHE_KEY) || "null");
    if (cached && Date.now() - cached.ts < 10 * 60 * 1000) {
      livePayload = cached.data;
    }
  } catch {}

  if (!livePayload) {
    try {
      const [repoRes, relRes] = await Promise.all([
        fetch(`https://api.github.com/repos/${REPO}`, { headers: { Accept: "application/vnd.github+json" } }),
        fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { Accept: "application/vnd.github+json" } }),
      ]);
      const repoJson = repoRes.ok ? await repoRes.json() : null;
      const relJson = relRes.ok ? await relRes.json() : null;
      if (repoJson || relJson) {
        livePayload = {
          stars: typeof repoJson?.stargazers_count === "number" ? repoJson.stargazers_count : null,
          tag: relJson?.tag_name || "",
          htmlUrl: relJson?.html_url || "",
          assets: Array.isArray(relJson?.assets)
            ? relJson.assets.map((a) => ({ name: a.name, size: a.size, url: a.browser_download_url }))
            : [],
        };
        try {
          sessionStorage.setItem(CACHE_KEY, JSON.stringify({ ts: Date.now(), data: livePayload }));
        } catch {}
      }
    } catch {
      return;
    }
  }

  if (!livePayload) return;

  const merged = {
    stars: typeof livePayload.stars === "number" ? livePayload.stars : manifestPayload?.stars ?? null,
    tag: manifestPayload?.tag || "",
    htmlUrl: manifestPayload?.htmlUrl || RELEASES_FALLBACK,
    assets: manifestPayload?.assets || [],
  };

  if (livePayload.tag && (!merged.tag || compareSemverTag(livePayload.tag, merged.tag) >= 0)) {
    merged.tag = livePayload.tag;
    merged.htmlUrl = livePayload.htmlUrl || merged.htmlUrl;
    if (livePayload.assets.length > 0) merged.assets = livePayload.assets;
  }

  applyReleasePayload(merged, osKey);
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

function initRouterSimulator() {
  const listEl = document.getElementById("sim-job-list");
  const inspEl = document.getElementById("sim-inspector");
  const trackBox = document.getElementById("sim-track-group");
  const riskBox = document.getElementById("sim-risk-group");
  if (!listEl || !inspEl || !trackBox || !riskBox) return;

  let activeTrack = "ai_algo";
  let activeRisk = "balanced";
  let selectedId = SIM_DATA[activeTrack][0].id;

  const esc = (s) =>
    String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  function render() {
    const jobs = SIM_DATA[activeTrack];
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
              <span class="match-chip">匹配 ${j.matchScore} 分 · 风险 ${m.riskScore} · ${esc(j.advice)}</span>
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
          <span>综合匹配分</span>
          <strong>${activeJob.matchScore} / 100</strong>
        </div>
        <div class="insp-metric">
          <span>背调预警分</span>
          <strong>${m.riskScore} / 100</strong>
        </div>
        <div class="insp-metric">
          <span>路由建议</span>
          <strong>${esc(activeJob.advice)}</strong>
        </div>
      </div>
      <div class="insp-block">
        <h4>当前企业背调与路由依据</h4>
        <ul class="insp-evidence">
          ${m.evidence.map((line) => `<li>${esc(line)}</li>`).join("")}
        </ul>
      </div>
      <div class="insp-block">
        <h4>命中核心能力：${esc(activeJob.skills.join(" / "))}</h4>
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
    selectedId = SIM_DATA[activeTrack][0].id;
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
        btn.textContent = "已复制";
      } catch {
        btn.textContent = "请手动复制";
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
initRouterSimulator();
initCopyButtons();
initFaqToggleAll();
initScrollReveal();
hydrateGitHubData(osKey);
