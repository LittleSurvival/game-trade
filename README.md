<div align="center">

# GameTrade

**多商家遊戲虛擬商品交易平台**

*可追溯的交易狀態機、嚴謹的庫存一致性，與清晰的角色權限邊界。*

![Kotlin](https://img.shields.io/badge/Kotlin-2.1-292739?style=flat-square&logo=kotlin&logoColor=white)
![Ktor](https://img.shields.io/badge/Ktor-3.1-292739?style=flat-square&logo=ktor&logoColor=white)
![React](https://img.shields.io/badge/React-19-292739?style=flat-square&logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-292739?style=flat-square&logo=typescript&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-292739?style=flat-square&logo=postgresql&logoColor=white)

[產品定位](#產品定位) · [核心功能](#核心功能) · [角色與權限](#角色與權限) · [交易流程與一致性](#交易流程與一致性) · [系統架構](#系統架構) · [相關文件](#相關文件)

</div>

---

## 產品定位

**GameTrade** 是一個面向玩家的多商家遊戲虛擬商品交易平台，整合跨遊戲商品探索、賣家上架管理、訂單狀態流轉、交易評價與平台治理。系統以關聯式資料模型與後端交易控制為核心，確保多賣家並存情境下的資料正確性與歷史可追溯性。

> [!NOTE]
> **版本邊界**：v1.0 採用**模擬付款**與**平台外人工交付**，每張訂單對應單一賣家（支援一次選購同賣家多項商品）。真實第三方金流、提款、實名認證、即時聊天與跨賣家合併結帳不在本版範圍內。

---

## 核心功能

| 模組 | 代碼 | 核心能力 |
| --- | :---: | --- |
| **會員管理** | `AMS` | 帳號註冊、登入／登出、BCrypt 雜湊保護、一鍵啟用賣家資格與帳號狀態控管 |
| **商品搜尋** | `SMS` | 依遊戲、分類、關鍵字與價格區間篩選；自動僅呈現正常賣家的上架（`active`）商品 |
| **商品管理** | `PMS` | 賣家刊登與編輯商品、庫存調整、`draft`／`active`／`inactive` 狀態管理 |
| **訂單交易** | `OMS` | 同賣家多商品合併下單、模擬付款、交付標記、確認完成與交付前取消 |
| **交易評價** | `RMS` | 已完成訂單買家單次評分（1–5 分）與評論，賣家可唯讀查閱所獲評價 |
| **平台管理** | `ADMS` | 會員停權／恢復、遊戲清單維護、違規商品強制下架（`blocked`）與全平台訂單唯讀總覽 |

---

## 角色與權限

買家與賣家為**非互斥角色**，同一註冊會員在啟用販售資格後即可同時參與購買與販售；管理員權限與販售資格彼此獨立。

| 操作項目 | 訪客 | 買家 | 賣家 | 管理員 |
| --- | :---: | :---: | :---: | :---: |
| 瀏覽與搜尋上架商品 | ✓ | ✓ | ✓ | ✓ |
| 建立訂單（不可自買） | — | ✓ | ✓ | ✓ |
| 刊登與管理自身商品 | — | — | ✓ | — |
| 模擬付款／確認完成／留下評價 | — | 本人訂單 | — | — |
| 標記交付／查看收到評價 | — | — | 本人訂單 | — |
| 交付前取消訂單（須填原因） | — | 本人訂單 | 本人訂單 | — |
| 新增、改名、刪除及強制刪除遊戲 | — | — | — | ✓ |
| 會員停權恢復／強制下架／全站訂單查詢 | — | — | — | ✓（訂單唯讀） |

> [!IMPORTANT]
> **停權收尾原則**：會員遭停權後禁止新增商品與建立新訂單，但仍可依原交易角色完成或取消既有訂單，避免未結交易停滯；管理員恢復帳號時亦不會自動重新上架商品。

---

## 交易流程與一致性

```mermaid
flowchart LR
    A["pending_payment\n待付款"] -->|買家模擬付款| B["pending_delivery\n待交付"]
    B -->|賣家標記交付| C["delivered\n已交付"]
    C -->|買家確認完成| D["completed\n已完成"]
    D -.->|買家單次評價 1~5 分| E["Rating\n已評價"]
    A -->|買賣雙方取消| X["cancelled\n已取消（回補庫存一次）"]
    B -->|買賣雙方取消| X
```

系統在資料庫約束與後端交易層共同落實以下不變量：

* **原子扣庫存**：下單於單一資料庫 Transaction 內鎖定商品並以條件更新扣除庫存，杜絕併發超賣。
* **歷史快照保存**：訂單明細記錄成交當下的商品標題與單價，後續商品改價、下架或帳號停權均不改寫歷史成交紀錄。
* **單次取消回補**：取消流程先驗證合法前序狀態並原子寫入取消資訊，確認狀態成功轉移後才回補庫存，避免重複點擊導致庫存異常增加。
* **管理處置保留歷史**：管理員強制下架之 `blocked` 商品不可由賣家自行恢復上架，且全平台交易紀錄不採硬刪除。
* **強制刪除遊戲**會移除遊戲並解除商品關聯。原本販售中的商品轉為下架，賣家須重新選擇遊戲才能上架。商品、庫存、訂單及評價都會保留。

---

## 系統架構

```mermaid
flowchart LR
    U["Desktop Browser"] -->|HTTPS| W["Web SPA\nReact 19 · Vite · TypeScript"]
    W -->|REST JSON · Bearer JWT| A["API Server\nKotlin 2.1 · Ktor 3 · HikariCP"]
    A -->|Parameterized SQL · Transactions| D[("PostgreSQL 16\n8 Tables · PK / FK / CHECK")]
```

| 層級 | 技術與設計 |
| --- | --- |
| **前端** | React 19、Vite 6、TypeScript；負責畫面呈現與同賣家暫存選購清單，不直連資料庫、不決定交易金額 |
| **後端** | Kotlin 2.1、Ktor 3.1、HikariCP、PostgreSQL JDBC；原生參數化 SQL、即時權限校驗與交易控制 |
| **資料庫** | PostgreSQL 16，由 8 張正規化資料表構成：`users`、`seller_profiles`、`games`、`categories`、`products`、`orders`、`order_items`、`ratings` |

---

## 相關文件

| 文件 | 內容 |
| --- | --- |
| [docs/dev.md](docs/dev.md) | 本地開發環境、Docker 啟動、測試帳號、自動化測試與 API 端點速查 |
| [docs/deploy.md](docs/deploy.md) | 免費雲端部署流程（Cloudflare Pages、Render、Neon PostgreSQL 與 Cloudflare Tunnel） |
