-- GameTrade database schema.
-- PostgreSQL; UTF-8. Declarative constraints only.
-- Cross-table invariants and authorized state transitions require application transactions.
BEGIN;

CREATE TABLE users (
    user_id bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
    username varchar(50) NOT NULL,
    email varchar(254) NOT NULL,
    password_hash text NOT NULL,
    account_status text DEFAULT 'active' NOT NULL,
    is_admin boolean DEFAULT false NOT NULL,
    created_at timestamptz DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT pk_users PRIMARY KEY (user_id),
    CONSTRAINT uq_users_username UNIQUE (username),
    CONSTRAINT ck_users_username_1 CHECK (username = btrim(username) AND length(username) > 0),
    CONSTRAINT uq_users_email UNIQUE (email),
    CONSTRAINT ck_users_email_1 CHECK (email = lower(btrim(email)) AND length(email) > 0),
    CONSTRAINT ck_users_password_hash_1 CHECK (length(btrim(password_hash)) > 0),
    CONSTRAINT ck_users_account_status_1 CHECK (account_status IN ('active','suspended'))
);
COMMENT ON TABLE users IS '所有註冊會員；買家為交易角色，管理能力以 is_admin 表示。';
COMMENT ON COLUMN users.user_id IS '會員識別碼';
COMMENT ON COLUMN users.username IS '登入帳號；大小寫有別，不得有首尾空白';
COMMENT ON COLUMN users.email IS '電子郵件；輸入先轉小寫，資料庫拒絕非小寫或空白值';
COMMENT ON COLUMN users.password_hash IS '密碼雜湊，不保存明文';
COMMENT ON COLUMN users.account_status IS '帳號狀態：active／suspended';
COMMENT ON COLUMN users.is_admin IS '是否具管理員權限；與販售能力獨立';
COMMENT ON COLUMN users.created_at IS '註冊時間';

CREATE TABLE seller_profiles (
    user_id bigint NOT NULL,
    enabled_at timestamptz DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT pk_seller_profiles PRIMARY KEY (user_id),
    CONSTRAINT fk_seller_profiles_user_id FOREIGN KEY (user_id) REFERENCES users (user_id) ON UPDATE RESTRICT ON DELETE RESTRICT
);
COMMENT ON TABLE seller_profiles IS 'User 的部分特化；存在此列代表已啟用販售功能。';
COMMENT ON COLUMN seller_profiles.user_id IS '賣家會員識別碼；與 User 共用主鍵';
COMMENT ON COLUMN seller_profiles.enabled_at IS '啟用販售功能時間';

CREATE TABLE games (
    game_id bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
    name varchar(100) NOT NULL,
    CONSTRAINT pk_games PRIMARY KEY (game_id),
    CONSTRAINT uq_games_name UNIQUE (name),
    CONSTRAINT ck_games_name_1 CHECK (length(btrim(name)) > 0)
);
COMMENT ON TABLE games IS '商品所屬遊戲；與分類為獨立查找表。';
COMMENT ON COLUMN games.game_id IS '遊戲識別碼';
COMMENT ON COLUMN games.name IS '遊戲名稱';

CREATE TABLE categories (
    category_id bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
    name varchar(100) NOT NULL,
    CONSTRAINT pk_categories PRIMARY KEY (category_id),
    CONSTRAINT uq_categories_name UNIQUE (name),
    CONSTRAINT ck_categories_name_1 CHECK (length(btrim(name)) > 0)
);
COMMENT ON TABLE categories IS '跨遊戲共用的商品分類。';
COMMENT ON COLUMN categories.category_id IS '分類識別碼';
COMMENT ON COLUMN categories.name IS '分類名稱';

CREATE TABLE products (
    product_id bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
    seller_id bigint NOT NULL,
    game_id bigint,
    category_id bigint NOT NULL,
    title varchar(200) NOT NULL,
    description text,
    price numeric(12,2) NOT NULL,
    stock integer DEFAULT 0 NOT NULL,
    status text DEFAULT 'draft' NOT NULL,
    created_at timestamptz DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT pk_products PRIMARY KEY (product_id),
    CONSTRAINT fk_products_seller_id FOREIGN KEY (seller_id) REFERENCES seller_profiles (user_id) ON UPDATE RESTRICT ON DELETE RESTRICT,
    CONSTRAINT fk_products_game_id FOREIGN KEY (game_id) REFERENCES games (game_id) ON UPDATE RESTRICT ON DELETE RESTRICT,
    CONSTRAINT fk_products_category_id FOREIGN KEY (category_id) REFERENCES categories (category_id) ON UPDATE RESTRICT ON DELETE RESTRICT,
    CONSTRAINT ck_products_title_1 CHECK (length(btrim(title)) > 0),
    CONSTRAINT ck_products_price_1 CHECK (price > 0 AND price <> 'NaN'::numeric),
    CONSTRAINT ck_products_stock_1 CHECK (stock >= 0),
    CONSTRAINT ck_products_status_1 CHECK (status IN ('draft','active','inactive','blocked')),
    CONSTRAINT ck_products_active_game CHECK (game_id IS NOT NULL OR status <> 'active')
);
COMMENT ON TABLE products IS '賣家刊登的商品及目前可用庫存；歷史交易保留參照。';
COMMENT ON COLUMN products.product_id IS '商品識別碼';
COMMENT ON COLUMN products.seller_id IS '刊登賣家';
COMMENT ON COLUMN products.game_id IS '所屬遊戲，強制刪除遊戲後可為空，重新上架前須選擇遊戲';
COMMENT ON COLUMN products.category_id IS '商品分類';
COMMENT ON COLUMN products.title IS '商品標題';
COMMENT ON COLUMN products.description IS '商品描述';
COMMENT ON COLUMN products.price IS '目前單價';
COMMENT ON COLUMN products.stock IS '目前可用庫存；下單原子扣除，取消回補一次';
COMMENT ON COLUMN products.status IS 'draft／active／inactive／blocked';
COMMENT ON COLUMN products.created_at IS '刊登資料建立時間';
CREATE INDEX ix_products_seller_id ON products (seller_id);
CREATE INDEX ix_products_game_id ON products (game_id);
CREATE INDEX ix_products_category_id ON products (category_id);

CREATE TABLE orders (
    order_id bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
    buyer_id bigint NOT NULL,
    seller_id bigint NOT NULL,
    total_amount numeric(18,2) NOT NULL,
    status text DEFAULT 'pending_payment' NOT NULL,
    created_at timestamptz DEFAULT CURRENT_TIMESTAMP NOT NULL,
    simulated_paid_at timestamptz,
    delivered_at timestamptz,
    completed_at timestamptz,
    cancelled_at timestamptz,
    cancelled_by bigint,
    cancel_reason text,
    CONSTRAINT pk_orders PRIMARY KEY (order_id),
    CONSTRAINT fk_orders_buyer_id FOREIGN KEY (buyer_id) REFERENCES users (user_id) ON UPDATE RESTRICT ON DELETE RESTRICT,
    CONSTRAINT fk_orders_seller_id FOREIGN KEY (seller_id) REFERENCES seller_profiles (user_id) ON UPDATE RESTRICT ON DELETE RESTRICT,
    CONSTRAINT ck_orders_total_amount_1 CHECK (total_amount > 0 AND total_amount <> 'NaN'::numeric),
    CONSTRAINT fk_orders_cancelled_by FOREIGN KEY (cancelled_by) REFERENCES users (user_id) ON UPDATE RESTRICT ON DELETE RESTRICT,
    CONSTRAINT ck_orders_1 CHECK (buyer_id <> seller_id),
    CONSTRAINT ck_orders_2 CHECK (status IN ('pending_payment','pending_delivery','delivered','completed','cancelled')),
    CONSTRAINT ck_orders_3 CHECK (cancelled_by IS NULL OR cancelled_by IN (buyer_id, seller_id)),
    CONSTRAINT ck_orders_4 CHECK (((status = 'cancelled' AND cancelled_at IS NOT NULL AND cancelled_by IS NOT NULL AND cancel_reason IS NOT NULL AND length(btrim(cancel_reason)) > 0) OR (status <> 'cancelled' AND cancelled_at IS NULL AND cancelled_by IS NULL AND cancel_reason IS NULL))),
    CONSTRAINT ck_orders_5 CHECK (((status = 'pending_payment' AND simulated_paid_at IS NULL AND delivered_at IS NULL AND completed_at IS NULL) OR (status = 'pending_delivery' AND simulated_paid_at IS NOT NULL AND delivered_at IS NULL AND completed_at IS NULL) OR (status = 'delivered' AND simulated_paid_at IS NOT NULL AND delivered_at IS NOT NULL AND completed_at IS NULL) OR (status = 'completed' AND simulated_paid_at IS NOT NULL AND delivered_at IS NOT NULL AND completed_at IS NOT NULL) OR (status = 'cancelled' AND delivered_at IS NULL AND completed_at IS NULL))),
    CONSTRAINT ck_orders_6 CHECK (simulated_paid_at IS NULL OR simulated_paid_at >= created_at),
    CONSTRAINT ck_orders_7 CHECK (delivered_at IS NULL OR delivered_at >= simulated_paid_at),
    CONSTRAINT ck_orders_8 CHECK (completed_at IS NULL OR completed_at >= delivered_at),
    CONSTRAINT ck_orders_9 CHECK (cancelled_at IS NULL OR (cancelled_at >= created_at AND (simulated_paid_at IS NULL OR cancelled_at >= simulated_paid_at)))
);
COMMENT ON TABLE orders IS '單一買家對單一賣家的一筆訂單；可包含同賣家多項商品。';
COMMENT ON COLUMN orders.order_id IS '訂單識別碼';
COMMENT ON COLUMN orders.buyer_id IS '購買會員';
COMMENT ON COLUMN orders.seller_id IS '訂單賣家';
COMMENT ON COLUMN orders.total_amount IS '下單時明細數量乘歷史單價之合計';
COMMENT ON COLUMN orders.status IS 'pending_payment／pending_delivery／delivered／completed／cancelled';
COMMENT ON COLUMN orders.created_at IS '訂單建立時間';
COMMENT ON COLUMN orders.simulated_paid_at IS '買家模擬付款時間；非真實金流';
COMMENT ON COLUMN orders.delivered_at IS '賣家標記已交付時間；非自動發貨證明';
COMMENT ON COLUMN orders.completed_at IS '買家確認完成時間';
COMMENT ON COLUMN orders.cancelled_at IS '交付前取消時間';
COMMENT ON COLUMN orders.cancelled_by IS '取消者，僅能為該訂單買家或賣家';
COMMENT ON COLUMN orders.cancel_reason IS '取消原因；取消時必填且不得為空白';
CREATE INDEX ix_orders_buyer_id ON orders (buyer_id);
CREATE INDEX ix_orders_seller_id ON orders (seller_id);
CREATE INDEX ix_orders_cancelled_by ON orders (cancelled_by);

CREATE TABLE order_items (
    order_id bigint NOT NULL,
    product_id bigint NOT NULL,
    quantity integer NOT NULL,
    unit_price numeric(12,2) NOT NULL,
    title_snapshot varchar(200) NOT NULL,
    CONSTRAINT pk_order_items PRIMARY KEY (order_id, product_id),
    CONSTRAINT fk_order_items_order_id FOREIGN KEY (order_id) REFERENCES orders (order_id) ON UPDATE RESTRICT ON DELETE RESTRICT,
    CONSTRAINT fk_order_items_product_id FOREIGN KEY (product_id) REFERENCES products (product_id) ON UPDATE RESTRICT ON DELETE RESTRICT,
    CONSTRAINT ck_order_items_quantity_1 CHECK (quantity > 0),
    CONSTRAINT ck_order_items_unit_price_1 CHECK (unit_price > 0 AND unit_price <> 'NaN'::numeric),
    CONSTRAINT ck_order_items_title_snapshot_1 CHECK (length(btrim(title_snapshot)) > 0)
);
COMMENT ON TABLE order_items IS 'Order 與 Product 的關聯實體；同一訂單同商品合併數量。';
COMMENT ON COLUMN order_items.order_id IS '所屬訂單';
COMMENT ON COLUMN order_items.product_id IS '訂購商品';
COMMENT ON COLUMN order_items.quantity IS '購買數量';
COMMENT ON COLUMN order_items.unit_price IS '下單當時單價快照';
COMMENT ON COLUMN order_items.title_snapshot IS '下單當時商品標題快照';
CREATE INDEX ix_order_items_product_id ON order_items (product_id);

CREATE TABLE ratings (
    rating_id bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
    order_id bigint NOT NULL,
    score smallint NOT NULL,
    comment text,
    created_at timestamptz DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT pk_ratings PRIMARY KEY (rating_id),
    CONSTRAINT uq_ratings_order_id UNIQUE (order_id),
    CONSTRAINT fk_ratings_order_id FOREIGN KEY (order_id) REFERENCES orders (order_id) ON UPDATE RESTRICT ON DELETE RESTRICT,
    CONSTRAINT ck_ratings_score_1 CHECK (score BETWEEN 1 AND 5)
);
COMMENT ON TABLE ratings IS '每筆已完成訂單至多一則評價；買賣雙方由訂單推導。';
COMMENT ON COLUMN ratings.rating_id IS '評價識別碼';
COMMENT ON COLUMN ratings.order_id IS '被評價的已完成訂單';
COMMENT ON COLUMN ratings.score IS '評分，1 至 5 分';
COMMENT ON COLUMN ratings.comment IS '評價文字；可不填';
COMMENT ON COLUMN ratings.created_at IS '建立評價時間';

COMMIT;

-- Not guaranteed by this DDL:
-- 每筆訂單至少一筆明細，且所有商品必屬訂單賣家。
-- 訂單總額等於 SUM(quantity * unit_price)，快照建立後不可任意修改。
-- 建立訂單驗證有效會員、商品 active、賣家資格及足夠庫存；原子扣庫存與寫入訂單。
-- 取消僅可從 pending_payment 或 pending_delivery，由該訂單買家或賣家操作，庫存僅回補一次。
-- 狀態轉移需驗證舊狀態及操作者；同行狀態CHECK只限制最終狀態內容，不驗證轉移。
-- 僅訂單買家可對 completed 訂單新增評價，並可確認完成。
-- 停權阻止新交易與新商品，既有訂單仍可收尾；blocked 商品不可由賣家自行重新上架。
-- 模擬付款不處理真實資金；所有交易歷史保留，不硬刪除。
