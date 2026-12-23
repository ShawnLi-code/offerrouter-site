# OfferRouter 官网（GitHub Pages）

OfferRouter 独立产品官网，纯静态单页，零后端、零数据库、零构建依赖，默认采用「黑金曜石 × 香槟钛」高定主题，支持一键切换「暖铂浅色」。

- **线上地址**：https://shawnli-code.github.io/offerrouter-site/
- **源码仓库**：https://github.com/ShawnLi-code/OfferRouter
- **发布方式**：推送到 `main` 分支即由 GitHub Pages 自动发布，无需构建。

## 目录结构

```text
.
├── index.html                   # 官网主页面（黑金曜石默认，支持暖铂浅色一键切换）
├── styles.css                   # 响应式排版、黑金/暖铂双主题 Token 与交互样式
├── app.js                       # OS 自动探测、release.json / 可信 latest.json 联动、互动背调路由器与视图切换
├── release-core.js              # 分平台版本分组、完整性校验、URL 白名单、防回退合并（浏览器与 Node 共用）
├── release.json                 # 由 GitHub Actions 同步的分平台发行版元数据（含校验和）
├── scripts/sync-release.js      # 同步脚本：仅信任主仓发布资产 latest.json，API 只用于发现版本/元数据
├── tests/                       # 离线乱序/部分/失败测试与双语窄屏浏览器验证
├── assets/
│   ├── logo.png                # 品牌原版雨燕 Logo（与应用图标、README 保持一致）
│   └── images/*.webp            # 100% 虚构示例数据渲染的 OfferRouter v1.1 黑金 / 暖铂实机界面图
├── .nojekyll                    # 关闭 Jekyll 处理，按原样发布所有静态文件
├── CNAME                        # 绑定自定义域名后由 GitHub 自动维护（未绑定时不存在）
└── README.md
```

## 本地预览

```bash
# 任意静态服务器即可，例如 Python
python -m http.server 4173
# 访问 http://127.0.0.1:4173
```

## 分平台发布与同步规则

- 平台组共 4 组 12 件：`windows-x64`（setup / msi / portable / AI）、`linux-x64`（deb / AppImage / linux-x64 CLI / AI）、`macos-arm64`（dmg / AI）、`macos-x64`（dmg / AI）。
- 只有主仓对应 tag 发布资产中的 `latest.json` 是可信清单；GitHub REST API 只用于读取最新 tag、星标和定位 `latest.json`，其原始资产列表不会写入下载链接。
- 同步脚本只接受**完整平台组**；某平台组在最新 tag 中缺失或不完整时，保留该平台上一次可用版本及其校验和。全局 tag 与各平台版本均只前进不回退。
- 顶层 `assets` 仅序列化与全局 `tag` 相同的完整平台组，供旧版客户端读取，绝不混入滞后平台的旧 tag 安装包；滞后平台的旧版本仍完整保留在 `platforms` 内供官网安全下载。
- 站点同源 `release.json` 负责首屏与无 API 场景；浏览器在可用时通过公开 API 拉取可信 `latest.json` 即时刷新（含限流退避与 `sessionStorage` 缓存），GitHub Actions 每 20 分钟定时后台补偿。
- 页面静态 HTML 默认保留完整的 `v1.2.6` 下载入口；脚本加载失败、离线或接口失败时不会生成伪造链接。

## 测试

```bash
# 离线逻辑 / 同步失败与乱序测试（无网络依赖）
node --test tests/release-core.test.mjs

# 双语窄屏与浏览器端联动测试（需本机可用 Playwright）
NODE_PATH=$(npm root -g) node --test tests/site-browser.test.mjs
```

## 绑定自定义域名（可选）

1. 在仓库 **Settings → Pages → Custom domain** 填入你的域名并保存。
2. 到域名服务商（Cloudflare）添加一条 `CNAME` 记录指向 `shawnli-code.github.io`。
3. 等 GitHub 自动签发 HTTPS 证书（勾选 **Enforce HTTPS**）。

## 隐私与安全

站内不包含任何真实简历、密钥或个人信息；所有界面图均为 100% 虚构示例数据渲染。
