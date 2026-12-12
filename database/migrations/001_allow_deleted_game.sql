-- Existing installations only. No product or order rows are rewritten.
BEGIN;
SET LOCAL lock_timeout = '5s';
ALTER TABLE products
    ALTER COLUMN game_id DROP NOT NULL,
    DROP CONSTRAINT IF EXISTS ck_products_active_game,
    ADD CONSTRAINT ck_products_active_game CHECK (game_id IS NOT NULL OR status <> 'active');
COMMENT ON COLUMN products.game_id IS '所屬遊戲，強制刪除遊戲後可為空，重新上架前須選擇遊戲';
COMMIT;
