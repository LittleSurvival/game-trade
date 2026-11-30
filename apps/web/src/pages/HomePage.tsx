import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { api } from '../api';
import type { CategoryOption, GameOption, ProductSummary } from '../types';
import {
    extractErrorMessage,
    formatCurrency,
    getAvatarInitial,
    getProductArtStyle,
    getProductMonogram,
} from '../utils/format';

const SKELETON_COUNT = [0, 1, 2, 3, 4, 5];

const cardGridVariants = {
    hidden: { opacity: 0 },
    show: {
        opacity: 1,
        transition: {
            staggerChildren: 0.045,
        },
    },
};

const cardItemVariants = {
    hidden: { opacity: 0, y: 16, scale: 0.985 },
    show: {
        opacity: 1,
        y: 0,
        scale: 1,
        transition: {
            duration: 0.36,
            ease: [0.22, 1, 0.36, 1] as const,
        },
    },
};

export function HomePage() {
    const [games, setGames] = useState<GameOption[]>([]);
    const [categories, setCategories] = useState<CategoryOption[]>([]);
    const [products, setProducts] = useState<ProductSummary[]>([]);

    const [q, setQ] = useState('');
    const [appliedQ, setAppliedQ] = useState('');
    const [gameId, setGameId] = useState('');
    const [categoryId, setCategoryId] = useState('');
    const [minPrice, setMinPrice] = useState('');
    const [maxPrice, setMaxPrice] = useState('');
    const [appliedMinPrice, setAppliedMinPrice] = useState('');
    const [appliedMaxPrice, setAppliedMaxPrice] = useState('');

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        let active = true;
        api.getCatalogFilters()
            .then((res) => {
                if (!active) {
                    return;
                }
                setGames(res.games);
                setCategories(res.categories);
            })
            .catch(() => {
                // Catalog fetch will surface connectivity errors cleanly
            });
        return () => {
            active = false;
        };
    }, []);

    const loadProducts = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const res = await api.getCatalogProducts({
                gameId: gameId || undefined,
                categoryId: categoryId || undefined,
                q: appliedQ.trim() || undefined,
                minPrice: appliedMinPrice.trim() || undefined,
                maxPrice: appliedMaxPrice.trim() || undefined,
            });
            setProducts(res.products);
        } catch (err) {
            setError(extractErrorMessage(err));
        } finally {
            setLoading(false);
        }
    }, [gameId, categoryId, appliedQ, appliedMinPrice, appliedMaxPrice]);

    useEffect(() => {
        void loadProducts();
    }, [loadProducts]);

    const handleSearchSubmit = (e: FormEvent) => {
        e.preventDefault();
        setAppliedQ(q);
        setAppliedMinPrice(minPrice);
        setAppliedMaxPrice(maxPrice);
    };

    const handleResetFilters = () => {
        setQ('');
        setAppliedQ('');
        setGameId('');
        setCategoryId('');
        setMinPrice('');
        setMaxPrice('');
        setAppliedMinPrice('');
        setAppliedMaxPrice('');
    };

    const isAllActive =
        !gameId && !categoryId && !appliedQ && !appliedMinPrice && !appliedMaxPrice;

    return (
        <div className="page-container">
            <section className="hero-panel">
                <div className="hero-panel-glow" aria-hidden="true" />
                <div className="hero-panel-content">
                    <div className="kicker">CURATED VIRTUAL MARKETPLACE</div>
                    <h1 className="hero-title">探索遊戲虛擬商品</h1>
                    <p className="hero-subtitle">
                        精選各款熱門遊戲道具、稀有素材與點數，透明評分與安心交付流程。
                    </p>

                    <form className="catalog-controls" onSubmit={handleSearchSubmit}>
                        <div className="search-row">
                            <div className="search-input-wrap">
                                <span className="search-icon" aria-hidden="true">
                                    <svg
                                        viewBox="0 0 20 20"
                                        width="16"
                                        height="16"
                                        fill="none"
                                        xmlns="http://www.w3.org/2000/svg"
                                    >
                                        <circle
                                            cx="9"
                                            cy="9"
                                            r="6"
                                            stroke="currentColor"
                                            strokeWidth="1.6"
                                        />
                                        <path
                                            d="M13.6 13.6L17.2 17.2"
                                            stroke="currentColor"
                                            strokeWidth="1.6"
                                            strokeLinecap="round"
                                        />
                                    </svg>
                                </span>
                                <input
                                    type="text"
                                    className="search-input"
                                    placeholder="搜尋商品名稱、遊戲或關鍵字..."
                                    value={q}
                                    onChange={(e) => setQ(e.target.value)}
                                />
                            </div>
                            <button type="submit" className="btn btn-primary search-submit-btn">
                                搜尋
                            </button>
                        </div>

                        <div className="filter-bar">
                            <button
                                type="button"
                                className={isAllActive ? 'filter-pill active' : 'filter-pill'}
                                onClick={handleResetFilters}
                            >
                                全部商品
                            </button>

                            <select
                                className={gameId ? 'filter-select active' : 'filter-select'}
                                value={gameId}
                                onChange={(e) => setGameId(e.target.value)}
                                aria-label="選擇遊戲"
                            >
                                <option value="">全部遊戲</option>
                                {games.map((g) => (
                                    <option key={g.gameId} value={String(g.gameId)}>
                                        {g.name}
                                    </option>
                                ))}
                            </select>

                            <select
                                className={categoryId ? 'filter-select active' : 'filter-select'}
                                value={categoryId}
                                onChange={(e) => setCategoryId(e.target.value)}
                                aria-label="商品分類"
                            >
                                <option value="">全部分類</option>
                                {categories.map((c) => (
                                    <option key={c.categoryId} value={String(c.categoryId)}>
                                        {c.name}
                                    </option>
                                ))}
                            </select>

                            <div className="price-range-group">
                                <input
                                    type="number"
                                    min={0}
                                    step={1}
                                    className="price-input tabular-nums"
                                    placeholder="最低價"
                                    value={minPrice}
                                    onChange={(e) => setMinPrice(e.target.value)}
                                    aria-label="最低價格"
                                />
                                <span className="range-sep">–</span>
                                <input
                                    type="number"
                                    min={0}
                                    step={1}
                                    className="price-input tabular-nums"
                                    placeholder="最高價"
                                    value={maxPrice}
                                    onChange={(e) => setMaxPrice(e.target.value)}
                                    aria-label="最高價格"
                                />
                                <button type="submit" className="filter-pill">
                                    套用價格
                                </button>
                            </div>

                            {!isAllActive && (
                                <button
                                    type="button"
                                    className="link-btn"
                                    onClick={handleResetFilters}
                                >
                                    清除篩選
                                </button>
                            )}
                        </div>

                        {(games.length > 0 || categories.length > 0) && (
                            <div className="quick-pills-row">
                                {games.map((g) => {
                                    const selected = gameId === String(g.gameId);
                                    return (
                                        <button
                                            key={`game-${g.gameId}`}
                                            type="button"
                                            className={selected ? 'chip-pill active' : 'chip-pill'}
                                            onClick={() =>
                                                setGameId(selected ? '' : String(g.gameId))
                                            }
                                        >
                                            {g.name}
                                        </button>
                                    );
                                })}
                                {categories.map((c) => {
                                    const selected = categoryId === String(c.categoryId);
                                    return (
                                        <button
                                            key={`cat-${c.categoryId}`}
                                            type="button"
                                            className={selected ? 'chip-pill active' : 'chip-pill'}
                                            onClick={() =>
                                                setCategoryId(selected ? '' : String(c.categoryId))
                                            }
                                        >
                                            # {c.name}
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                    </form>
                </div>
            </section>

            {error && <div className="alert alert-error">{error}</div>}

            {loading ? (
                <div className="product-grid" aria-label="正在載入商品列表">
                    {SKELETON_COUNT.map((idx) => (
                        <div key={idx} className="skeleton-card">
                            <div className="skeleton-art shimmer" />
                            <div className="skeleton-body">
                                <div className="skeleton-line short shimmer" />
                                <div className="skeleton-line title shimmer" />
                                <div className="skeleton-line meta shimmer" />
                            </div>
                        </div>
                    ))}
                </div>
            ) : products.length === 0 ? (
                <motion.div
                    className="empty-card"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                >
                    <h3>找不到符合條件的商品</h3>
                    <p className="muted-sm">請嘗試調整搜尋關鍵字、遊戲或價格區間。</p>
                    {!isAllActive && (
                        <button
                            type="button"
                            className="btn btn-secondary"
                            onClick={handleResetFilters}
                        >
                            檢視全部商品
                        </button>
                    )}
                </motion.div>
            ) : (
                <>
                    <div className="result-meta tabular-nums">共 {products.length} 件商品</div>
                    <motion.div
                        className="product-grid"
                        variants={cardGridVariants}
                        initial="hidden"
                        animate="show"
                        key={`${gameId}-${categoryId}-${appliedQ}-${appliedMinPrice}-${appliedMaxPrice}`}
                    >
                        {products.map((product) => (
                            <motion.div
                                key={product.productId}
                                variants={cardItemVariants}
                                layout
                                whileHover={{ y: -5 }}
                                whileTap={{ scale: 0.985 }}
                                transition={{ type: 'spring', stiffness: 380, damping: 28 }}
                            >
                                <Link
                                    to={`/products/${product.productId}`}
                                    className="product-card"
                                >
                                    <div
                                        className="product-art"
                                        style={getProductArtStyle(
                                            product.productId,
                                            product.gameName,
                                        )}
                                    >
                                        <div className="product-art-grid" aria-hidden="true" />
                                        <div className="product-art-orb" aria-hidden="true" />
                                        <div className="product-art-top">
                                            <span className="art-glass-pill">
                                                {product.gameName}
                                            </span>
                                            <span
                                                className={
                                                    product.stock > 0
                                                        ? 'art-glass-pill art-stock-pill tabular-nums'
                                                        : 'art-glass-pill art-stock-pill out'
                                                }
                                            >
                                                {product.stock > 0
                                                    ? `庫存 ${product.stock}`
                                                    : '已售完'}
                                            </span>
                                        </div>
                                        <div className="product-art-emblem" aria-hidden="true">
                                            <span>
                                                {getProductMonogram(
                                                    product.gameName,
                                                    product.title,
                                                )}
                                            </span>
                                        </div>
                                    </div>
                                    <div className="product-info">
                                        <div className="product-tag-row">
                                            <span className="product-tag">
                                                {product.categoryName}
                                            </span>
                                            <span className="product-id-tag tabular-nums">
                                                #{product.productId}
                                            </span>
                                        </div>
                                        <h2 className="product-name">{product.title}</h2>
                                        <div className="product-bottom">
                                            <span className="product-price tabular-nums">
                                                {formatCurrency(product.price)}
                                            </span>
                                            <span className="product-seller-chip">
                                                <span className="seller-dot" aria-hidden="true">
                                                    {getAvatarInitial(product.sellerUsername)}
                                                </span>
                                                <span>{product.sellerUsername}</span>
                                            </span>
                                        </div>
                                    </div>
                                </Link>
                            </motion.div>
                        ))}
                    </motion.div>
                </>
            )}
        </div>
    );
}
