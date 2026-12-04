# OfferRouter 官网（GitHub Pages）

OfferRouter 独立产品官网，纯静态单页，零后端、零数据库、零构建依赖。

- **线上地址**：https://shawnli-code.github.io/offerrouter-site/
- **源码仓库**：https://github.com/ShawnLi-code/OfferRouter
- **发布方式**：推送到 `main` 分支即由 GitHub Pages 自动发布，无需构建。

## 目录结构

```text
.
├── index.html                   # 官网主页面（暖白编辑台默认，自动支持深色切换）
├── styles.css                   # 响应式排版、色彩 Token 与交互样式
├── app.js                       # OS 自动探测、GitHub Releases/Stars 实时联动、互动风控路由器
├── assets/
│   ├── logo.png                # 品牌 Logo（与应用图标、README 同一份原版 Logo）
│   └── images/*.webp            # 100% 虚构示例数据渲染的 OfferRouter 实机界面图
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

## 绑定自定义域名（可选）

1. 在仓库 **Settings → Pages → Custom domain** 填入你的域名并保存。
2. 到域名服务商（Cloudflare）添加一条 `CNAME` 记录指向 `shawnli-code.github.io`。
3. 等 GitHub 自动签发 HTTPS 证书（勾选 **Enforce HTTPS**）。

## 隐私与安全

站内不包含任何真实简历、密钥或个人信息；界面图均为虚构示例数据。
