# 盘析 Panxi · 官网（GitHub Pages）

纯静态官网，零外部依赖：无 CDN、无字体外链、无统计脚本。构建只用 Node 内置模块。

## 本地预览

```bash
node build.mjs
# 产物在 _site/，用任意静态服务器打开即可，例如：
python3 -m http.server 8080 --directory _site
```

## 部署

推送到 `main` 分支即触发 `.github/workflows/pages.yml`：构建 `_site` → 上传 → 部署到 GitHub Pages。
页面地址：`https://linmingshun688.github.io/panxi-kline/`

## 目录

- `index.html` — 中文首页（功能、反转点口径、纸面对照、下载与校验值、定价、激活、FAQ）
- `en.html` — English landing page
- `changelog.html` — 更新日志
- `assets/style.css`、`assets/site.js` — 样式与交互（首屏示意K线、定价渠道切换、复制校验值）
- `legal/*.md` — 法务原文，`build.mjs` 在构建时转成 `legal/*.html`
- `404.html` — 404 页（项目站点路径写死为 `/panxi-kline/`，绑定独立域名时改成 `/`）

## 更新版本时改哪里

1. `index.html` / `en.html` 的版本号、下载区 SHA-256（来源于 `release/<version>/release-manifest.json`）。
2. `changelog.html` 追加一段。
3. `legal/*.md` 从主项目 `legal/` 同步。
