-- GameTrade seed data for PostgreSQL
-- Demo password for all seeded accounts: password123
-- (Verified BCrypt $2a$10$ hash updated/verified by backend test suite)
BEGIN;

-- 1. Users (admin, sellers, buyers, suspended account)
INSERT INTO users (username, email, password_hash, account_status, is_admin, created_at) VALUES
    ('Admin01',   'admin@gametrade.local',     '$2a$10$ycKqLi7ZoWtLm9Ca8i8HIOAHHR.69IIFT3DvRZ8NwuNNaafMrx7HC', 'active',    true,  '2026-10-01T09:00:00Z'),
    ('Player01',  'player01@gametrade.local',  '$2a$10$ycKqLi7ZoWtLm9Ca8i8HIOAHHR.69IIFT3DvRZ8NwuNNaafMrx7HC', 'active',    false, '2026-10-02T10:00:00Z'),
    ('Player02',  'player02@gametrade.local',  '$2a$10$ycKqLi7ZoWtLm9Ca8i8HIOAHHR.69IIFT3DvRZ8NwuNNaafMrx7HC', 'active',    false, '2026-10-03T11:00:00Z'),
    ('Buyer01',   'buyer01@gametrade.local',   '$2a$10$ycKqLi7ZoWtLm9Ca8i8HIOAHHR.69IIFT3DvRZ8NwuNNaafMrx7HC', 'active',    false, '2026-10-04T12:00:00Z'),
    ('Buyer02',   'buyer02@gametrade.local',   '$2a$10$ycKqLi7ZoWtLm9Ca8i8HIOAHHR.69IIFT3DvRZ8NwuNNaafMrx7HC', 'active',    false, '2026-10-05T13:00:00Z'),
    ('Suspended1','suspended@gametrade.local', '$2a$10$ycKqLi7ZoWtLm9Ca8i8HIOAHHR.69IIFT3DvRZ8NwuNNaafMrx7HC', 'suspended', false, '2026-10-06T14:00:00Z');

-- 2. Seller Profiles (Player01, Player02, Suspended1 enabled selling)
INSERT INTO seller_profiles (user_id, enabled_at)
SELECT user_id, created_at + INTERVAL '1 hour'
FROM users
WHERE username IN ('Player01', 'Player02', 'Suspended1');

-- 3. Games
INSERT INTO games (name) VALUES
    ('MapleStory'),
    ('Genshin Impact'),
    ('Elden Ring'),
    ('Valorant');

-- 4. Categories (shared across games)
INSERT INTO categories (name) VALUES
    ('道具'),
    ('素材'),
    ('裝備'),
    ('遊戲幣');

-- 5. Products (active, draft, inactive, blocked, and suspended seller item)
INSERT INTO products (seller_id, game_id, category_id, title, description, price, stock, status, created_at) VALUES
    (
        (SELECT user_id FROM users WHERE username = 'Player01'),
        (SELECT game_id FROM games WHERE name = 'MapleStory'),
        (SELECT category_id FROM categories WHERE name = '道具'),
        '冒險補給組',
        '包含高階藥水與傳送卷軸，下單付款後約定伺服器自由市場面交。',
        120.00, 10, 'active', '2026-10-10T08:00:00Z'
    ),
    (
        (SELECT user_id FROM users WHERE username = 'Player01'),
        (SELECT game_id FROM games WHERE name = 'MapleStory'),
        (SELECT category_id FROM categories WHERE name = '素材'),
        '稀有強化素材包',
        '高階鍛造用強化結晶 50 顆，支援分批或一次交付。',
        50.00, 25, 'active', '2026-10-10T09:00:00Z'
    ),
    (
        (SELECT user_id FROM users WHERE username = 'Player01'),
        (SELECT game_id FROM games WHERE name = 'Elden Ring'),
        (SELECT category_id FROM categories WHERE name = '裝備'),
        '傳說武器收藏套組',
        '全強化近戰武器組，平台外連線召喚交付。',
        350.00, 1, 'active', '2026-10-12T10:00:00Z'
    ),
    (
        (SELECT user_id FROM users WHERE username = 'Player01'),
        (SELECT game_id FROM games WHERE name = 'Valorant'),
        (SELECT category_id FROM categories WHERE name = '道具'),
        '測試草稿商品（未上架）',
        '賣家尚未公開的草稿項目。',
        99.00, 5, 'draft', '2026-10-14T10:00:00Z'
    ),
    (
        (SELECT user_id FROM users WHERE username = 'Player02'),
        (SELECT game_id FROM games WHERE name = 'Genshin Impact'),
        (SELECT category_id FROM categories WHERE name = '裝備'),
        '新手開荒裝備組',
        '適合剛入坑玩家的資源與聖遺物強化輔助包。',
        180.00, 8, 'active', '2026-10-11T10:00:00Z'
    ),
    (
        (SELECT user_id FROM users WHERE username = 'Player02'),
        (SELECT game_id FROM games WHERE name = 'MapleStory'),
        (SELECT category_id FROM categories WHERE name = '遊戲幣'),
        '楓幣 10 億方案',
        '即時確認後約定頻道交易，無手續費。',
        260.00, 6, 'active', '2026-10-13T11:00:00Z'
    ),
    (
        (SELECT user_id FROM users WHERE username = 'Player02'),
        (SELECT game_id FROM games WHERE name = 'Valorant'),
        (SELECT category_id FROM categories WHERE name = '道具'),
        '違規遭管理員下架商品',
        '因違反平台規範已由管理員強制下架。',
        500.00, 3, 'blocked', '2026-10-15T11:00:00Z'
    ),
    (
        (SELECT user_id FROM users WHERE username = 'Suspended1'),
        (SELECT game_id FROM games WHERE name = 'Elden Ring'),
        (SELECT category_id FROM categories WHERE name = '素材'),
        '停權賣家的上架商品（搜尋不應出現）',
        '賣家已停權，瀏覽搜尋列表會自動隱藏此商品。',
        150.00, 4, 'active', '2026-10-16T11:00:00Z'
    );

-- 6. Orders covering all 5 states (completed, delivered, pending_delivery, pending_payment, cancelled)
-- Order 1: Completed order by Buyer01 from Player01 (multi-item; historical unit_price 100.00 vs current 120.00)
INSERT INTO orders (
    buyer_id, seller_id, total_amount, status,
    created_at, simulated_paid_at, delivered_at, completed_at
) VALUES (
    (SELECT user_id FROM users WHERE username = 'Buyer01'),
    (SELECT user_id FROM users WHERE username = 'Player01'),
    250.00, 'completed',
    '2026-11-01T10:00:00Z', '2026-11-01T10:05:00Z', '2026-11-01T10:30:00Z', '2026-11-01T11:00:00Z'
);

-- Order 2: Delivered order by Buyer02 from Player02 (ready for buyer to confirm completion)
INSERT INTO orders (
    buyer_id, seller_id, total_amount, status,
    created_at, simulated_paid_at, delivered_at
) VALUES (
    (SELECT user_id FROM users WHERE username = 'Buyer02'),
    (SELECT user_id FROM users WHERE username = 'Player02'),
    180.00, 'delivered',
    '2026-11-10T10:00:00Z', '2026-11-10T10:10:00Z', '2026-11-10T11:00:00Z'
);

-- Order 3: Pending delivery order by Suspended1 from Player01 (demonstrates suspended user finishing existing order)
INSERT INTO orders (
    buyer_id, seller_id, total_amount, status,
    created_at, simulated_paid_at
) VALUES (
    (SELECT user_id FROM users WHERE username = 'Suspended1'),
    (SELECT user_id FROM users WHERE username = 'Player01'),
    100.00, 'pending_delivery',
    '2026-11-12T10:00:00Z', '2026-11-12T10:15:00Z'
);

-- Order 4: Pending payment order by Buyer01 from Player02
INSERT INTO orders (
    buyer_id, seller_id, total_amount, status,
    created_at
) VALUES (
    (SELECT user_id FROM users WHERE username = 'Buyer01'),
    (SELECT user_id FROM users WHERE username = 'Player02'),
    260.00, 'pending_payment',
    '2026-11-15T10:00:00Z'
);

-- Order 5: Cancelled order by Buyer02 from Player01
INSERT INTO orders (
    buyer_id, seller_id, total_amount, status,
    created_at, cancelled_at, cancelled_by, cancel_reason
) VALUES (
    (SELECT user_id FROM users WHERE username = 'Buyer02'),
    (SELECT user_id FROM users WHERE username = 'Player01'),
    120.00, 'cancelled',
    '2026-11-16T10:00:00Z', '2026-11-16T10:20:00Z',
    (SELECT user_id FROM users WHERE username = 'Buyer02'),
    '下錯伺服器，取消重下'
);

-- 7. Order Items (preserving historical snapshots)
INSERT INTO order_items (order_id, product_id, quantity, unit_price, title_snapshot) VALUES
    (1, (SELECT product_id FROM products WHERE title = '冒險補給組'),       2, 100.00, '冒險補給組（舊價快照）'),
    (1, (SELECT product_id FROM products WHERE title = '稀有強化素材包'),   1,  50.00, '稀有強化素材包'),
    (2, (SELECT product_id FROM products WHERE title = '新手開荒裝備組'),   1, 180.00, '新手開荒裝備組'),
    (3, (SELECT product_id FROM products WHERE title = '稀有強化素材包'),   2,  50.00, '稀有強化素材包'),
    (4, (SELECT product_id FROM products WHERE title = '楓幣 10 億方案'),   1, 260.00, '楓幣 10 億方案'),
    (5, (SELECT product_id FROM products WHERE title = '冒險補給組'),       1, 120.00, '冒險補給組');

-- 8. Ratings (for completed Order 1)
INSERT INTO ratings (order_id, score, comment, created_at) VALUES
    (1, 5, '交付迅速，溝通很清楚！', '2026-11-01T11:15:00Z');

COMMIT;
