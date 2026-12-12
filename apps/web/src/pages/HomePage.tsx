import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import {
    ArrowsDownUp, CaretDown, GameController, List, MagnifyingGlass, Package,
    SlidersHorizontal, SquaresFour, Stack, WarningCircle, X,
} from '@phosphor-icons/react';
import { api } from '../api';
import { GameIcon, itemCover, PixelStars, PlayerIcon } from '../components/GameArt';
import type { CatalogFiltersResponse, ProductSummary } from '../types';
import { extractErrorMessage, formatCurrency } from '../utils/format';
import './market.css';

function MarketSearch({ query, onSearch }: { query: string; onSearch: (q: string) => void }) {
    const [draft, setDraft] = useState(query);
    useLayoutEffect(() => setDraft(query), [query]);

    const submit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const term = draft.trim();
        setDraft(term);
        onSearch(term);
    };

    return (
        <form role="search" className="market-search" onSubmit={submit}>
            <MagnifyingGlass size={22} aria-hidden="true" />
            <input type="search" name="q" value={draft} onChange={e => setDraft(e.target.value)}
                aria-label="搜尋商品" placeholder="搜尋商品、遊戲或賣家" />
            <button type="submit" className="btn btn-primary">搜尋</button>
        </form>
    );
}

function GameTabs({ games, value, onChange }: {
    games: CatalogFiltersResponse['games'];
    value: string;
    onChange: (id: string) => void;
}) {
    const strip = useRef<HTMLDivElement>(null);
    useLayoutEffect(() => {
        const bar = strip.current;
        const active = bar?.querySelector<HTMLButtonElement>('[aria-pressed=true]');
        if (!bar || !active) return;
        // Scroll only the horizontal strip, never the document above the results.
        const left = active.offsetLeft;
        if (left < bar.scrollLeft || left + active.offsetWidth > bar.scrollLeft + bar.clientWidth) {
            bar.scrollTo({ left: left - (bar.clientWidth - active.offsetWidth) / 2 });
        }
    }, [value, games]);

    const options = [{ gameId: '', name: '全部遊戲' }, ...games];
    return (
        <motion.div ref={strip} layoutScroll className="game-tabs" role="group" aria-label="選擇遊戲">
            {options.map(({ gameId, name }) => {
                const selected = String(gameId) === value;
                return (
                    <button key={gameId} aria-pressed={selected} title={name}
                        onClick={() => onChange(selected ? '' : String(gameId))}>
                        {gameId === '' ? <GameController size={22} weight="fill" /> : <GameIcon name={name} />}
                        <span className="game-tab-name">{name}</span>
                        {selected && (
                            <motion.span layoutId="game-indicator" className="game-indicator"
                                transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }} />
                        )}
                    </button>
                );
            })}
        </motion.div>
    );
}

function PriceFilter({ min, max, apply }: {
    min: string;
    max: string;
    apply: (min: string, max: string) => void;
}) {
    const [open, setOpen] = useState(false);
    const box = useRef<HTMLDivElement>(null);
    const toggle = useRef<HTMLButtonElement>(null);
    const [invalid, setInvalid] = useState(false);
    useEffect(() => {
        if (!open) return;
        const outside = (e: Event) => {
            if (!box.current?.contains(e.target as Node)) setOpen(false);
        };
        document.addEventListener('pointerdown', outside);
        document.addEventListener('focusin', outside);
        return () => {
            document.removeEventListener('pointerdown', outside);
            document.removeEventListener('focusin', outside);
        };
    }, [open]);

    const close = () => {
        setOpen(false);
        toggle.current?.focus();
    };

    const submit = (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        const values = new FormData(e.currentTarget);
        const low = String(values.get('min'));
        const high = String(values.get('max'));
        if (low && high && Number(low) > Number(high)) {
            setInvalid(true);
            return;
        }
        apply(low, high);
        close();
    };

    return (
        <div ref={box} className="price-filter" onKeyDown={(e) => {
            if (open && e.key === 'Escape') close();
        }}>
            <button ref={toggle} className={min || max ? 'market-control selected' : 'market-control'}
                aria-expanded={open} onClick={() => { setOpen(!open); setInvalid(false); }}>
                <SlidersHorizontal />價格範圍<CaretDown className="caret" />
            </button>
            {open && (
                <form className="price-menu" onSubmit={submit} onChange={() => setInvalid(false)}>
                    <strong>價格範圍（NT$）</strong>
                    <div>
                        <input name="min" className="text-input" type="number" min="0" step="0.01"
                            aria-label="最低價格" defaultValue={min} placeholder="最低價" autoFocus />
                        <span>–</span>
                        <input name="max" className="text-input" type="number" min="0" step="0.01"
                            aria-label="最高價格" defaultValue={max} placeholder="最高價" />
                    </div>
                    {invalid && <span role="alert" className="danger-text">最低價不可高於最高價</span>}
                    <div>
                        <button type="button" className="btn btn-secondary"
                            onClick={() => { apply('', ''); close(); }}>清除</button>
                        <button className="btn btn-primary">套用價格</button>
                    </div>
                </form>
            )}
        </div>
    );
}

function Listing({ item }: { item: ProductSummary }) {
    const { search } = useLocation();
    return (
        <Link className="listing" to={`/products/${item.productId}`} state={{ marketSearch: search }}>
            <div className="listing-art">
                <img src={itemCover(item)} alt="" loading="lazy" />
                <span>{item.categoryName}</span>
            </div>
            <div className="listing-body">
                <div className="listing-game"><GameIcon name={item.gameName} />{item.gameName}</div>
                <h3 title={item.title}>{item.title}</h3>
                <strong className="listing-price tabular-nums">{formatCurrency(item.price)}</strong>
                <div className="listing-footer">
                    <span className="listing-seller"><PlayerIcon id={item.sellerId} />
                        <span>{item.sellerUsername}</span>
                    </span>
                    <span className={item.stock ? 'listing-stock' : 'listing-stock danger-text'}>
                        <Package size={15} />{item.stock ? `庫存 ${item.stock}` : '已售完'}
                    </span>
                </div>
            </div>
        </Link>
    );
}

export function HomePage() {
    const [{ games, categories }, setFilters] = useState<CatalogFiltersResponse>({ games: [], categories: [] });
    const [result, setResult] = useState<{ key: string; products: ProductSummary[]; error?: string }>();
    const [filtersFailed, setFiltersFailed] = useState(false);
    const [attempt, setAttempt] = useState(0);
    const [params, setParams] = useSearchParams();
    const gameId = params.get('game') || '';
    const categoryId = params.get('category') || '';
    const minPrice = params.get('min') || '';
    const maxPrice = params.get('max') || '';
    const q = params.get('q') || '';
    const sort = params.get('sort') || '';
    const list = params.get('view') === 'list';
    const hasFilters = Boolean(q || gameId || categoryId || minPrice || maxPrice);

    // Keep the last complete set mounted until its replacement is ready.
    const queryKey = JSON.stringify([gameId, categoryId, q, minPrice, maxPrice, attempt]);
    const loading = result?.key !== queryKey;
    const products = result?.products ?? [];
    const error = result?.error;

    const change = (fields: Record<string, string>) => {
        const next = new URLSearchParams(params);
        for (const [key, value] of Object.entries(fields)) {
            if (value) next.set(key, value);
            else next.delete(key);
        }
        if (next.toString() !== params.toString()) setParams(next);
    };
    const reset = () => change({ q: '', game: '', category: '', min: '', max: '' });
    const retry = () => setAttempt(n => n + 1);

    useEffect(() => {
        let active = true;
        setFiltersFailed(false);
        api.getCatalogFilters()
            .then(data => { if (active) setFilters(data); })
            .catch(() => { if (active) setFiltersFailed(true); });
        return () => { active = false; };
    }, [attempt]);

    useEffect(() => {
        const controller = new AbortController();
        const { signal } = controller;
        api.getCatalogProducts({ gameId, categoryId, q, minPrice, maxPrice }, signal)
            .then(data => {
                if (!signal.aborted) setResult({ key: queryKey, products: data.products });
            })
            .catch(err => {
                if (!signal.aborted) setResult({ key: queryKey, products: [], error: extractErrorMessage(err) });
            });
        return () => controller.abort();
    }, [gameId, categoryId, q, minPrice, maxPrice, queryKey]);

    const sorted = sort === 'asc' || sort === 'desc'
        ? [...products].sort((a, b) => sort === 'asc' ? a.price - b.price : b.price - a.price)
        : products;

    return (
        <div className="page-container market">
            <section className="market-banner">
                <h1>探索遊戲市集<PixelStars /></h1>
                <p>從稀有道具到傳說裝備，<wbr />找到你的下一件寶物。</p>
                <MarketSearch query={q} onSearch={q => change({ q })} />
            </section>

            <GameTabs games={games} value={gameId} onChange={game => change({ game })} />
            {filtersFailed && !error && (
                <div className="alert alert-error" role="alert">無法載入遊戲與分類
                    <button className="link-btn" onClick={retry}>重新載入</button>
                </div>
            )}
            <section aria-label="商品列表">
                <div className="market-tools">
                    <h2 aria-live="polite" aria-busy={loading}>{hasFilters ? '篩選結果' : '全部商品'}
                        {result && !error && <span>{products.length}</span>}
                    </h2>
                    {hasFilters && (
                        <div className="applied">
                            {q && <button onClick={() => change({ q: '' })} title={q}>
                                <span>「{q}」</span><X />
                            </button>}
                            {(minPrice || maxPrice) && <button onClick={() => change({ min: '', max: '' })}>
                                <span>NT$ {minPrice || 0} – {maxPrice || '不限'}</span><X />
                            </button>}
                            <button className="link-btn" onClick={reset}>清除篩選</button>
                        </div>
                    )}
                    <div className="market-filters">
                        <label className={categoryId ? 'market-control selected' : 'market-control'}>
                            <Stack />
                            <select aria-label="商品分類" value={categoryId} onChange={e => change({ category: e.target.value })}>
                                <option value="">全部分類</option>
                                {categories.map(c => <option key={c.categoryId} value={c.categoryId}>{c.name}</option>)}
                            </select>
                            <CaretDown className="caret" />
                        </label>
                        <PriceFilter min={minPrice} max={maxPrice}
                            apply={(min, max) => change({ min, max })} />
                        <label className="market-control">
                            <ArrowsDownUp />
                            <select aria-label="排序方式" value={sort} onChange={e => change({ sort: e.target.value })}>
                                <option value="">最新上架</option>
                                <option value="asc">價格由低到高</option>
                                <option value="desc">價格由高到低</option>
                            </select>
                            <CaretDown className="caret" />
                        </label>
                    </div>
                    <div className="view-switch" role="group" aria-label="顯示方式">
                        <button aria-pressed={!list} aria-label="格狀檢視" onClick={() => change({ view: '' })}>
                            <SquaresFour weight="fill" />
                        </button>
                        <button aria-pressed={list} aria-label="列表檢視" onClick={() => change({ view: 'list' })}>
                            <List weight="bold" />
                        </button>
                    </div>
                </div>
                <div className="market-results" aria-busy={loading}>
                    <AnimatePresence initial={false} mode="popLayout">
                        <motion.div
                            key={`${result?.key}:${sort}:${list}`}
                            className="result-set"
                            inert={Boolean(result && loading)}
                            initial={{ opacity: 0, y: 5 }}
                            animate={{ opacity: 1, y: 0, transition: { duration: 0.2, ease: 'easeOut' } }}
                            exit={{ opacity: 0, transition: { duration: 0.12 } }}
                        >
                            {error ? (
                                <div className="empty-card" role="alert">
                                    <WarningCircle size={34} /><h3>商品載入失敗</h3>
                                    <p className="muted-sm">{error}</p>
                                    <button className="btn btn-secondary" onClick={retry}>重新載入</button>
                                </div>
                            ) : !result ? (
                                <div className="listings" aria-label="正在載入商品列表">
                                    {[0, 1, 2, 3, 4].map(idx => (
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
                            ) : sorted.length === 0 ? (
                                <div className="empty-card" role="status">
                                    <MagnifyingGlass size={32} />
                                    <h3>{hasFilters ? '找不到符合條件的商品' : '目前沒有上架商品'}</h3>
                                    {hasFilters && <button className="btn btn-secondary" onClick={reset}>檢視全部商品</button>}
                                </div>
                            ) : (
                                <div className={list ? 'listings rows' : 'listings'}>
                                    {sorted.map(item => <Listing key={item.productId} item={item} />)}
                                </div>
                            )}
                        </motion.div>
                    </AnimatePresence>
                </div>
            </section>
        </div>
    );
}
