# CI/CD 自動化部署設定指南

本專案採 **GitHub Actions** 全自動測試與部署，設定完成後只要 push 至 `main` 分支即自動完成驗證與上線：

* `.github/workflows/ci.yml`：PR / Push 自動執行後端 Gradle + Embedded PostgreSQL 測試與前端 TypeScript 建置。
* `.github/workflows/deploy.yml`：Push 至 `main`（或手動觸發）驗證通過後，自動觸發 **Render** 部署後端並透過 Wrangler 將前端推送至 **Cloudflare Pages**。
* `.github/workflows/db-init.yml`：手動觸發一次，將 `database/schema.sql`（及可選 `seed.sql`）套用至 **Neon PostgreSQL**。

---

## 1. 各平台一次性設定

### A. Neon（PostgreSQL）

1. 建立免費專案（PostgreSQL 16）。
2. 於 **Connection Details** 取得以下資訊備用：
    * 標準連線字串（供 GitHub Action `NEON_DATABASE_URL`）：`postgresql://<user>:<password>@<host>/<dbname>?sslmode=require`
    * JDBC 連線字串（供 Render `DATABASE_URL`）：`jdbc:postgresql://<host>/<dbname>?sslmode=require`
    * 使用者與密碼（`DATABASE_USER`、`DATABASE_PASSWORD`）

---

### B. Render（Ktor 後端）

1. 建立 **Web Service** 並連結本 GitHub Repository，設定如下：
    * **Root Directory**：`apps/api`
    * **Language / Runtime**：`Docker`
    * **Instance Type**：`Free`
    * **Health Check Path**：`/api/health`
    * **Auto-Deploy**：設為 **Off**（改由 GitHub Actions 在測試通過後透過 Deploy Hook 觸發）
2. 於 Render **Environment** 設定環境變數：

| Key | 填寫內容 |
| --- | --- |
| `PORT` | `8080` |
| `DATABASE_URL` | `jdbc:postgresql://<neon-host>/<dbname>?sslmode=require` |
| `DATABASE_USER` | Neon 資料庫帳號 |
| `DATABASE_PASSWORD` | Neon 資料庫密碼 |
| `JWT_SECRET` | 32 字元以上的隨機高強度字串 |
| `CORS_ORIGINS` | Cloudflare Pages 前端網址（例如 `https://gametrade-web.pages.dev`） |

3. 於 Render **Settings → Deploy Hook** 複製 **Deploy Hook URL**，並記下服務網址（例如 `https://gametrade-api.onrender.com`）。

> 免費方案閒置 15 分鐘會自動休眠，收到前端第一個 HTTP 請求時會自動喚醒（冷啟動約 20–40 秒）。

---

### C. Cloudflare Pages（React 前端）

1. 前往 **Workers & Pages → Create → Pages → Direct Upload**，建立一個空專案（例如名稱填 `gametrade-web`），不必連結 Git（由 GitHub Actions 直接推送建置結果）。
2. 記下專案名稱與 **Account ID**（Cloudflare Dashboard 右側欄）。
3. 前往 **My Profile → API Tokens → Create Token → Create Custom Token**：
    * **Permissions**：`Account` → `Cloudflare Pages` → `Edit`
    * 建立並複製 **API Token**。

---

## 2. GitHub Actions Secrets 設定清單

前往 GitHub Repository：**Settings → Secrets and variables → Actions → Repository secrets**，新增以下 6 個 Secrets：

| Secret 名稱 | 填寫來源與範例 | 使用 Workflow |
| --- | --- | --- |
| `CLOUDFLARE_API_TOKEN` | Cloudflare 自訂 Token（具 `Cloudflare Pages: Edit` 權限） | `deploy.yml` |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare Account ID | `deploy.yml` |
| `CLOUDFLARE_PAGES_PROJECT` | Cloudflare Pages 專案名稱（例：`gametrade-web`） | `deploy.yml` |
| `VITE_API_BASE_URL` | Render 後端網址（例：`https://gametrade-api.onrender.com`，**結尾勿加 `/`**） | `deploy.yml` |
| `RENDER_DEPLOY_HOOK_URL` | Render Web Service 的 Deploy Hook URL | `deploy.yml` |
| `NEON_DATABASE_URL` | Neon `postgresql://...` 連線字串（含 `?sslmode=require`） | `db-init.yml` |

---

## 3. 首次上線順序

1. 完成第 1 節三個平台設定與第 2 節 6 個 GitHub Secrets。
2. 到 GitHub **Actions → Database Init (Manual) → Run workflow**，輸入 `INIT_DB` 初始化 Neon 資料表與測試資料（僅首次執行一次）。
3. Push 至 `main`（或手動執行 **Deploy** workflow），即可自動完成測試、部署 Render 後端與發佈 Cloudflare Pages 前端。
