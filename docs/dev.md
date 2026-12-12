# 本地開發指南（Development Guide）

本文件說明 `game-trade` Monorepo 的目錄結構、本地啟動步驟、測試帳號與建置驗證方式。

---

## 1. 目錄結構

```text
game-trade/
├── README.md                   # 產品說明
├── docker-compose.yml          # PostgreSQL 16 (+ Ktor API) 容器編排
├── database/
│   ├── schema.sql              # 8 張核心資料表 DDL（PK / FK / UNIQUE / CHECK）
│   ├── seed.sql                # 初始測試資料（統一密碼 password123）
│   └── model.json              # 資料模型契約
├── apps/
│   ├── api/                    # Kotlin 2.1 + Ktor 3.1 + Gradle 8.14.3 後端
│   └── web/                    # React 19 + Vite 6 + TypeScript 前端
└── docs/
    ├── dev.md                  # 本文件（本地開發指南）
    └── deploy.md               # 免費雲端部署指南
```

---

## 2. 環境需求

* **JDK 21**（執行 Ktor 與 Gradle Wrapper，無須另外安裝全域 Gradle）
* **Node.js 20+** 與 **npm**
* **Docker Desktop**（用於一鍵啟動本地 PostgreSQL 16）

---

## 3. 本地啟動步驟

### 方式一：一鍵啟動腳本（推薦，Windows PowerShell）

於專案根目錄執行：

```powershell
.\dev.ps1
```

腳本會自動啟動 PostgreSQL 容器並等待就緒、檢查前端套件，再同時啟動 **Ktor API (`http://localhost:8080`)** 與 **Vite 前端 (`http://localhost:5173`)**；按 `Ctrl+C` 即同時關閉兩者。

常用參數：
* `.\dev.ps1 -ResetDb`：清空資料庫 Volume 並重新匯入 `database/schema.sql` 與 `database/seed.sql` 後啟動。
* `.\dev.ps1 -SkipDocker`：略過 Docker PostgreSQL（改使用 `.env` 或環境變數指定的 `DATABASE_URL`）。

---

### 方式二：手動分開啟動

#### 步驟 1：啟動 PostgreSQL 16（自動匯入 `schema.sql` 與 `seed.sql`）

在專案根目錄執行：

```powershell
docker compose up -d postgres
```

> 若需要清空重建資料庫（重新匯入 `schema.sql` 與 `seed.sql`）：
> ```powershell
> docker compose down -v
> docker compose up -d postgres
> ```

### 步驟 2：啟動 Ktor 後端（`http://localhost:8080`）

預設連線參數已對齊 `docker-compose.yml`（可透過環境變數覆蓋，參考 `apps/api/.env.example`）：

```powershell
cd apps\api
.\gradlew.bat run
```

確認後端健康狀態：開啟 `http://localhost:8080/api/health`，應回傳 `{"status":"ok"}`。

### 步驟 3：啟動 React 前端（`http://localhost:5173`）

```powershell
cd apps\web
npm install
npm run dev
```

Vite 開發伺服器已內建 `/api` 代理至 `http://localhost:8080`，本地開發不需要額外設定 `VITE_API_BASE_URL`。

---

## 4. 內建測試帳號

所有由 `database/seed.sql` 建立的測試帳號，密碼皆為 **`password123`**（前端登入頁也提供一鍵快速填入按鈕）：

| 帳號 | Email | 角色與狀態 | 備註 |
| --- | --- | --- | --- |
| `Admin01` | `admin@gametrade.local` | 管理員（`is_admin = true`） | 可進入管理員後台 |
| `Player01` | `player01@gametrade.local` | 會員 + 已啟用賣家 | 擁有上架與草稿商品，含歷史改價訂單 |
| `Player02` | `player02@gametrade.local` | 會員 + 已啟用賣家 | 含遭管理員強制下架的 `blocked` 商品 |
| `Buyer01` | `buyer01@gametrade.local` | 一般買家 | 含已完成（已評價）與待付款訂單 |
| `Buyer02` | `buyer02@gametrade.local` | 一般買家 | 含待確認完成與已取消訂單 |
| `Suspended1` | `suspended@gametrade.local` | 已停權會員 + 賣家 | 禁止新交易，但可收尾既有待交付訂單 |

---

## 5. 環境變數一覽

### 後端（`apps/api`）

| 變數名稱 | 預設值（本地） | 說明 |
| --- | --- | --- |
| `PORT` | `8080` | Ktor HTTP 監聽埠 |
| `DATABASE_URL` | `jdbc:postgresql://localhost:5432/gametrade` | PostgreSQL JDBC 連線字串 |
| `DATABASE_USER` | `gametrade` | 資料庫使用者 |
| `DATABASE_PASSWORD` | `gametrade_dev_password` | 資料庫密碼 |
| `JWT_SECRET` | `dev-gametrade-secret-change-in-production-32chars` | JWT 簽章密鑰（正式環境請換成高強度隨機字串） |
| `CORS_ORIGINS` | `http://localhost:5173` | 允許跨域的前端網址，多個以逗號 `,` 分隔 |

### 前端（`apps/web`）

| 變數名稱 | 預設值（本地） | 說明 |
| --- | --- | --- |
| `VITE_API_BASE_URL` | 空字串（走 Vite proxy） | 正式部署時設為後端完整網址，如 `https://gametrade-api.onrender.com` |

---

## 6. 編譯與自動化測試

### 後端（免開 Docker，內建 Embedded PostgreSQL 實跑 SQL 與 API 測試）

```powershell
cd apps\api
.\gradlew.bat build --no-daemon
```

測試套件包含：
* `SchemaAndSeedSqlTest`：於真實內嵌 PostgreSQL 執行 `database/schema.sql` 與 `database/seed.sql`，驗證 8 張表結構、筆數與 BCrypt 雜湊。
* `ApiIntegrationTest`：驗證六大模組核心流程、原子扣庫存、取消單次回補、停權收尾舊單與管理員權限控管。

### 前端（TypeScript 型別檢查與正式建置）

```powershell
cd apps\web
npx tsc --noEmit
npm run build
```

---

## 7. API 端點速查

* **Health**：`GET /api/health`
* **AMS（會員）**：`POST /api/auth/register`、`POST /api/auth/login`、`POST /api/auth/logout`、`GET /api/auth/me`、`POST /api/account/enable-seller`
* **SMS（搜尋）**：`GET /api/catalog/filters`、`GET /api/catalog/products`、`GET /api/catalog/products/{productId}`
* **PMS（賣家）**：`GET /api/seller/products`、`POST /api/seller/products`、`PUT /api/seller/products/{productId}`、`PATCH /api/seller/products/{productId}/status`、`GET /api/seller/ratings`
* **OMS（訂單）**：`POST /api/orders`、`GET /api/orders?role=buyer|seller`、`GET /api/orders/{orderId}`、`POST /api/orders/{orderId}/pay`、`POST /api/orders/{orderId}/deliver`、`POST /api/orders/{orderId}/complete`、`POST /api/orders/{orderId}/cancel`
* **RMS（評價）**：`POST /api/orders/{orderId}/rating`
* **ADMS（管理員）**：`GET /api/admin/users`、`PATCH /api/admin/users/{userId}/status`、`GET /api/admin/products`、`POST /api/admin/products/{productId}/block`、`GET /api/admin/orders`
* **ADMS 遊戲管理**（`/admin?tab=games`）由正常狀態的管理員操作。市集與賣家上架表單共用 `GET /api/catalog/filters` 的遊戲清單。

| API | 行為 |
| --- | --- |
| `GET /api/admin/games` | 列出遊戲、全部商品數與市集販售中商品數，含尚無商品的遊戲 |
| `POST /api/admin/games` | 以 `{"name":"遊戲名稱"}` 新增，去除前後空白後須為 1 至 100 字，名稱重複回傳 409 |
| `PATCH /api/admin/games/{gameId}` | 以相同格式更新名稱，保留原遊戲 ID 與商品關聯 |
| `DELETE /api/admin/games/{gameId}` | 刪除未關聯商品的遊戲。任何狀態的商品仍引用該遊戲時回傳 409 |
| `POST /api/admin/games/{gameId}/force-delete` | 強制刪除。傳入確認視窗列出的 `name`、`productCount` 和 `activeProductCount`，任一不符即回傳 409 |

強制刪除在同一個交易中解除全部關聯商品的 `game_id`、將 `active` 改為 `inactive` 並刪除遊戲。其餘商品狀態、庫存、訂單與評價維持不變。賣家可在編輯商品時重新選擇遊戲，已封鎖的商品仍受原限制。

既有資料庫部署此版本前，先套用 [001_allow_deleted_game.sql](../database/migrations/001_allow_deleted_game.sql)。新資料庫直接使用 `database/schema.sql`。
