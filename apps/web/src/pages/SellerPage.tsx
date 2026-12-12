import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import type {
    CategoryOption,
    GameOption,
    ProductSummary,
    SellerEditableStatus,
    SellerRatingsResponse,
} from '../types';
import {
    PRODUCT_STATUS_LABELS,
    extractErrorMessage,
    formatCurrency,
    formatDateTime,
} from '../utils/format';

interface ProductFormState {
    gameId: string;
    categoryId: string;
    title: string;
    description: string;
    price: string;
    stock: string;
    status: SellerEditableStatus;
}

const EMPTY_FORM: ProductFormState = {
    gameId: '',
    categoryId: '',
    title: '',
    description: '',
    price: '',
    stock: '1',
    status: 'active',
};

export function SellerPage() {
    const { user, loading: authLoading, enableSeller } = useAuth();

    const [activeTab, setActiveTab] = useState<'products' | 'ratings'>('products');
    const [enabling, setEnabling] = useState(false);

    const [games, setGames] = useState<GameOption[]>([]);
    const [categories, setCategories] = useState<CategoryOption[]>([]);
    const [products, setProducts] = useState<ProductSummary[]>([]);
    const [ratingsData, setRatingsData] = useState<SellerRatingsResponse | null>(null);

    const [loadingProducts, setLoadingProducts] = useState(false);
    const [loadingRatings, setLoadingRatings] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);

    const [editingId, setEditingId] = useState<number | null>(null);
    const [form, setForm] = useState<ProductFormState>(EMPTY_FORM);
    const [savingForm, setSavingForm] = useState(false);
    const [updatingProductId, setUpdatingProductId] = useState<number | null>(null);

    const isSuspended = user?.accountStatus === 'suspended';

    const loadFilters = useCallback(async () => {
        try {
            const res = await api.getCatalogFilters();
            setGames(res.games);
            setCategories(res.categories);
            setForm((prev) => ({
                ...prev,
                gameId: prev.gameId || (res.games[0] ? String(res.games[0].gameId) : ''),
                categoryId:
                    prev.categoryId ||
                    (res.categories[0] ? String(res.categories[0].categoryId) : ''),
            }));
        } catch {
            // Handled by main data fetches
        }
    }, []);

    const loadProducts = useCallback(async () => {
        setLoadingProducts(true);
        setError(null);
        try {
            const res = await api.getSellerProducts();
            setProducts(res.products);
        } catch (err) {
            setError(extractErrorMessage(err));
        } finally {
            setLoadingProducts(false);
        }
    }, []);

    const loadRatings = useCallback(async () => {
        setLoadingRatings(true);
        setError(null);
        try {
            const res = await api.getSellerRatings();
            setRatingsData(res);
        } catch (err) {
            setError(extractErrorMessage(err));
        } finally {
            setLoadingRatings(false);
        }
    }, []);

    useEffect(() => {
        if (!user?.isSeller) {
            return;
        }
        void loadFilters();
        void loadProducts();
        void loadRatings();
    }, [user?.isSeller, loadFilters, loadProducts, loadRatings]);

    if (authLoading) {
        return (
            <div className="page-container">
                <div className="loading-state">正在驗證帳號狀態...</div>
            </div>
        );
    }

    if (!user) {
        return (
            <div className="page-container">
                <div className="empty-card">
                    <img src="/favicon.svg" width="60" alt="" />
                    <h2>請先登入以使用賣家中心</h2>
                    <p className="muted-sm">
                        登入後可啟用賣家資格、上架虛擬商品及查看買家評價。
                    </p>
                    <Link to="/auth" state={{ returnTo: '/seller' }} className="btn btn-primary">
                        前往登入／註冊
                    </Link>
                </div>
            </div>
        );
    }

    if (!user.isSeller) {
        const handleEnableSeller = async () => {
            setEnabling(true);
            setError(null);
            try {
                await enableSeller();
                setNotice('已成功啟用賣家資格，現在可以開始上架商品！');
            } catch (err) {
                setError(extractErrorMessage(err));
            } finally {
                setEnabling(false);
            }
        };

        return (
            <div className="page-container">
                <section className="hero-head">
                    <div className="kicker">SELLER CENTER</div>
                    <h1 className="page-title">成為 GameTrade 賣家</h1>
                    <p className="page-subtitle">
                        一鍵啟用賣家資格，即可上架遊戲道具、素材與點數商品。
                    </p>
                </section>

                <div className="card activation-card">
                    <h2 className="card-heading">啟用賣家資格即可使用以下功能</h2>
                    <ul className="feature-list">
                        <li>建立與編輯商品資訊，自由管理草稿、販售中與已下架狀態</li>
                        <li>即時處理買家訂單、標記交付與掌握庫存變化</li>
                        <li>累積買家星等與文字評價，建立個人賣場信譽</li>
                    </ul>

                    {error && <div className="alert alert-error">{error}</div>}
                    {isSuspended && (
                        <div className="alert alert-error">
                            帳號目前已停權，無法啟用賣家資格。
                        </div>
                    )}

                    <button
                        type="button"
                        className="btn btn-primary"
                        disabled={enabling || isSuspended}
                        onClick={handleEnableSeller}
                    >
                        {enabling ? '啟用中...' : '啟用賣家資格'}
                    </button>
                </div>
            </div>
        );
    }

    const resetForm = () => {
        setEditingId(null);
        setForm({
            gameId: games[0] ? String(games[0].gameId) : '',
            categoryId: categories[0] ? String(categories[0].categoryId) : '',
            title: '',
            description: '',
            price: '',
            stock: '1',
            status: 'active',
        });
    };

    const startEdit = (product: ProductSummary) => {
        if (product.status === 'blocked') {
            return;
        }
        setEditingId(product.productId);
        setForm({
            gameId: product.gameId == null ? '' : String(product.gameId),
            categoryId: String(product.categoryId),
            title: product.title,
            description: product.description ?? '',
            price: String(product.price),
            stock: String(product.stock),
            status: product.status,
        });
        setNotice(null);
        setError(null);
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const handleFormSubmit = async (e: FormEvent) => {
        e.preventDefault();
        setError(null);
        setNotice(null);

        const parsedGameId = Number(form.gameId);
        const parsedCategoryId = Number(form.categoryId);
        const parsedPrice = Number(form.price);
        const parsedStock = Number(form.stock);

        if (!Number.isInteger(parsedGameId) || parsedGameId <= 0) {
            setError('請選擇所屬遊戲');
            return;
        }
        if (!Number.isInteger(parsedCategoryId) || parsedCategoryId <= 0) {
            setError('請選擇商品分類');
            return;
        }
        if (!form.title.trim()) {
            setError('請輸入商品標題');
            return;
        }
        if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
            setError('價格必須為大於 0 的數字');
            return;
        }
        if (!Number.isInteger(parsedStock) || parsedStock < 0) {
            setError('庫存必須為大於等於 0 的整數');
            return;
        }

        const payload = {
            gameId: parsedGameId,
            categoryId: parsedCategoryId,
            title: form.title.trim(),
            description: form.description.trim() || null,
            price: Math.round(parsedPrice),
            stock: parsedStock,
            status: form.status,
        };

        setSavingForm(true);
        try {
            if (editingId !== null) {
                const res = await api.updateSellerProduct(editingId, payload);
                setProducts((prev) =>
                    prev.map((p) => (p.productId === editingId ? res.product : p)),
                );
                setNotice(`已更新商品「${res.product.title}」。`);
            } else {
                const res = await api.createSellerProduct(payload);
                setProducts((prev) => [res.product, ...prev]);
                setNotice(`已建立商品「${res.product.title}」。`);
            }
            resetForm();
        } catch (err) {
            setError(extractErrorMessage(err));
        } finally {
            setSavingForm(false);
        }
    };

    const handleQuickStatus = async (productId: number, status: SellerEditableStatus) => {
        setUpdatingProductId(productId);
        setError(null);
        setNotice(null);
        try {
            const res = await api.updateSellerProductStatus(productId, status);
            setProducts((prev) =>
                prev.map((p) => (p.productId === productId ? res.product : p)),
            );
            setNotice(
                `商品「${res.product.title}」狀態已更新為「${PRODUCT_STATUS_LABELS[res.product.status]}」。`,
            );
        } catch (err) {
            setError(extractErrorMessage(err));
        } finally {
            setUpdatingProductId(null);
        }
    };

    return (
        <div className="page-container">
            <section className="hero-head">
                <div className="kicker">SELLER CENTER</div>
                <h1 className="page-title">賣家中心</h1>
                <p className="page-subtitle">
                    管理您的上架商品、庫存狀態與買家交易評價
                    {user.sellerEnabledAt
                        ? ` · 賣家資格啟用於 ${formatDateTime(user.sellerEnabledAt)}`
                        : ''}
                </p>
            </section>

            <div className="tab-strip">
                <button
                    type="button"
                    className={activeTab === 'products' ? 'tab-btn active' : 'tab-btn'}
                    onClick={() => setActiveTab('products')}
                >
                    商品管理（{products.length}）
                </button>
                <button
                    type="button"
                    className={activeTab === 'ratings' ? 'tab-btn active' : 'tab-btn'}
                    onClick={() => setActiveTab('ratings')}
                >
                    收到的評價（{ratingsData?.totalCount ?? 0}）
                </button>
            </div>

            {error && <div className="alert alert-error">{error}</div>}
            {notice && <div className="alert alert-success">{notice}</div>}

            {activeTab === 'products' ? (
                <div className="seller-stack">
                    <section className="card">
                        <div className="card-header-row">
                            <div>
                                <div className="kicker">
                                    {editingId !== null ? 'EDIT PRODUCT' : 'NEW PRODUCT'}
                                </div>
                                <h2 className="card-heading">
                                    {editingId !== null
                                        ? `編輯商品 #${editingId}`
                                        : '新增販售商品'}
                                </h2>
                            </div>
                            {editingId !== null && (
                                <button
                                    type="button"
                                    className="btn btn-secondary btn-sm"
                                    onClick={resetForm}
                                >
                                    取消編輯
                                </button>
                            )}
                        </div>

                        {isSuspended && (
                            <div className="alert alert-error">
                                帳號目前已停權，禁止建立新商品或將商品上架。
                            </div>
                        )}

                        <form className="product-form" onSubmit={handleFormSubmit}>
                            <div className="form-grid-2">
                                <div className="form-field">
                                    <label htmlFor="sp-game" className="field-label">
                                        所屬遊戲
                                    </label>
                                    <select
                                        id="sp-game"
                                        className="text-input"
                                        required
                                        value={form.gameId}
                                        onChange={(e) =>
                                            setForm((prev) => ({
                                                ...prev,
                                                gameId: e.target.value,
                                            }))
                                        }
                                    >
                                        <option value="">請選擇遊戲</option>
                                        {games.map((g) => (
                                            <option key={g.gameId} value={String(g.gameId)}>
                                                {g.name}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div className="form-field">
                                    <label htmlFor="sp-cat" className="field-label">
                                        商品分類
                                    </label>
                                    <select
                                        id="sp-cat"
                                        className="text-input"
                                        required
                                        value={form.categoryId}
                                        onChange={(e) =>
                                            setForm((prev) => ({
                                                ...prev,
                                                categoryId: e.target.value,
                                            }))
                                        }
                                    >
                                        <option value="">請選擇分類</option>
                                        {categories.map((c) => (
                                            <option
                                                key={c.categoryId}
                                                value={String(c.categoryId)}
                                            >
                                                {c.name}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            <div className="form-field">
                                <label htmlFor="sp-title" className="field-label">
                                    商品名稱
                                </label>
                                <input
                                    id="sp-title"
                                    type="text"
                                    required
                                    maxLength={120}
                                    className="text-input"
                                    placeholder="例如：冒險補給組、稀有素材包"
                                    value={form.title}
                                    onChange={(e) =>
                                        setForm((prev) => ({ ...prev, title: e.target.value }))
                                    }
                                />
                            </div>

                            <div className="form-field">
                                <label htmlFor="sp-desc" className="field-label">
                                    商品說明
                                </label>
                                <textarea
                                    id="sp-desc"
                                    rows={3}
                                    className="text-input textarea-input"
                                    placeholder="說明商品內容物、交易交付方式與注意事項"
                                    value={form.description}
                                    onChange={(e) =>
                                        setForm((prev) => ({
                                            ...prev,
                                            description: e.target.value,
                                        }))
                                    }
                                />
                            </div>

                            <div className="form-grid-3">
                                <div className="form-field">
                                    <label htmlFor="sp-price" className="field-label">
                                        售價（NT$）
                                    </label>
                                    <input
                                        id="sp-price"
                                        type="number"
                                        required
                                        min={1}
                                        step={1}
                                        className="text-input"
                                        placeholder="100"
                                        value={form.price}
                                        onChange={(e) =>
                                            setForm((prev) => ({
                                                ...prev,
                                                price: e.target.value,
                                            }))
                                        }
                                    />
                                </div>

                                <div className="form-field">
                                    <label htmlFor="sp-stock" className="field-label">
                                        庫存數量
                                    </label>
                                    <input
                                        id="sp-stock"
                                        type="number"
                                        required
                                        min={0}
                                        step={1}
                                        className="text-input"
                                        value={form.stock}
                                        onChange={(e) =>
                                            setForm((prev) => ({
                                                ...prev,
                                                stock: e.target.value,
                                            }))
                                        }
                                    />
                                </div>

                                <div className="form-field">
                                    <label htmlFor="sp-status" className="field-label">
                                        上架狀態
                                    </label>
                                    <select
                                        id="sp-status"
                                        className="text-input"
                                        value={form.status}
                                        onChange={(e) =>
                                            setForm((prev) => ({
                                                ...prev,
                                                status: e.target.value as SellerEditableStatus,
                                            }))
                                        }
                                    >
                                        <option value="draft">草稿</option>
                                        <option value="active">販售中</option>
                                        <option value="inactive">已下架</option>
                                    </select>
                                </div>
                            </div>

                            <div className="form-actions">
                                <button
                                    type="submit"
                                    className="btn btn-primary"
                                    disabled={
                                        savingForm || (isSuspended && editingId === null)
                                    }
                                >
                                    {savingForm
                                        ? '儲存中...'
                                        : editingId !== null
                                            ? '更新商品'
                                            : '建立商品'}
                                </button>
                            </div>
                        </form>
                    </section>

                    <section className="card">
                        <div className="card-header-row">
                            <div>
                                <div className="kicker">MY LISTINGS</div>
                                <h2 className="card-heading">我的商品清單</h2>
                            </div>
                            <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => void loadProducts()}
                            >
                                重新整理
                            </button>
                        </div>

                        {loadingProducts ? (
                            <div className="loading-state">載入商品中...</div>
                        ) : products.length === 0 ? (
                            <div className="empty-box">尚無任何商品，請先於上方表單新增。</div>
                        ) : (
                            <div className="table-wrap">
                                <table className="data-table">
                                    <thead>
                                        <tr>
                                            <th>商品</th>
                                            <th>遊戲／分類</th>
                                            <th>價格</th>
                                            <th>庫存</th>
                                            <th>狀態</th>
                                            <th>操作</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {products.map((product) => {
                                            const busy = updatingProductId === product.productId;
                                            const isBlocked = product.status === 'blocked';
                                            return (
                                                <tr key={product.productId}>
                                                    <td data-label="商品">
                                                        <div className="cell-primary">
                                                            <Link
                                                                to={`/products/${product.productId}`}
                                                                className="table-link"
                                                            >
                                                                {product.title}
                                                            </Link>
                                                        </div>
                                                        <div className="muted-xs">
                                                            #{product.productId} ·{' '}
                                                            {formatDateTime(product.createdAt)}
                                                        </div>
                                                    </td>
                                                    <td data-label="遊戲／分類">
                                                        {product.gameName} ／{' '}
                                                        {product.categoryName}
                                                        {!isBlocked && product.gameId == null && (
                                                            <div className="muted-xs">請編輯商品，重新選擇遊戲後再上架。</div>
                                                        )}
                                                    </td>
                                                    <td data-label="價格" className="num-cell">
                                                        {formatCurrency(product.price)}
                                                    </td>
                                                    <td data-label="庫存" className="num-cell">{product.stock}</td>
                                                    <td data-label="狀態">
                                                        <span
                                                            className={`pill status-${product.status}`}
                                                        >
                                                            {PRODUCT_STATUS_LABELS[product.status]}
                                                        </span>
                                                    </td>
                                                    <td data-label="操作">
                                                        {isBlocked ? (
                                                            <span className="locked-note">
                                                                管理員強制下架，無法自行恢復
                                                            </span>
                                                        ) : (
                                                            <div className="row-actions">
                                                                <button
                                                                    type="button"
                                                                    className="btn btn-secondary btn-xs"
                                                                    disabled={busy}
                                                                    onClick={() =>
                                                                        startEdit(product)
                                                                    }
                                                                >
                                                                    編輯
                                                                </button>
                                                                {product.status !== 'active' && product.gameId != null && (
                                                                    <button
                                                                        type="button"
                                                                        className="btn btn-primary btn-xs"
                                                                        disabled={
                                                                            busy || isSuspended
                                                                        }
                                                                        onClick={() =>
                                                                            void handleQuickStatus(
                                                                                product.productId,
                                                                                'active',
                                                                            )
                                                                        }
                                                                    >
                                                                        上架
                                                                    </button>
                                                                )}
                                                                {product.status !== 'inactive' && (
                                                                    <button
                                                                        type="button"
                                                                        className="btn btn-outline btn-xs"
                                                                        disabled={busy}
                                                                        onClick={() =>
                                                                            void handleQuickStatus(
                                                                                product.productId,
                                                                                'inactive',
                                                                            )
                                                                        }
                                                                    >
                                                                        下架
                                                                    </button>
                                                                )}
                                                                {product.status !== 'draft' && (
                                                                    <button
                                                                        type="button"
                                                                        className="btn btn-ghost btn-xs"
                                                                        disabled={busy}
                                                                        onClick={() =>
                                                                            void handleQuickStatus(
                                                                                product.productId,
                                                                                'draft',
                                                                            )
                                                                        }
                                                                    >
                                                                        草稿
                                                                    </button>
                                                                )}
                                                            </div>
                                                        )}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </section>
                </div>
            ) : (
                <section className="card">
                    <div className="rating-summary-banner">
                        <div>
                            <div className="kicker">SELLER REPUTATION</div>
                            <h2 className="card-heading">收到的買家評價</h2>
                        </div>
                        <div className="rating-kpi-group">
                            <div className="rating-kpi">
                                <span className="rating-kpi-value">
                                    {ratingsData?.averageScore !== null &&
                                    ratingsData?.averageScore !== undefined
                                        ? `★ ${ratingsData.averageScore.toFixed(1)}`
                                        : '—'}
                                </span>
                                <span className="muted-xs">平均評分</span>
                            </div>
                            <div className="rating-kpi">
                                <span className="rating-kpi-value">
                                    {ratingsData?.totalCount ?? 0}
                                </span>
                                <span className="muted-xs">累計評價數</span>
                            </div>
                        </div>
                    </div>

                    {loadingRatings ? (
                        <div className="loading-state">載入評價中...</div>
                    ) : !ratingsData || ratingsData.ratings.length === 0 ? (
                        <div className="empty-box">目前尚未收到任何買家評價。</div>
                    ) : (
                        <div className="rating-list">
                            {ratingsData.ratings.map((item) => (
                                <article key={item.ratingId} className="rating-card">
                                    <div className="rating-card-head">
                                        <div className="rating-card-meta">
                                            <strong>{item.buyerUsername}</strong>
                                            <span className="muted-xs">
                                                訂單 #{item.orderId}
                                            </span>
                                        </div>
                                        <div className="rating-stars">
                                            {'★'.repeat(item.score)}
                                            {'☆'.repeat(Math.max(0, 5 - item.score))}
                                            <span className="rating-num">{item.score} / 5</span>
                                        </div>
                                    </div>
                                    <p className="rating-comment">
                                        {item.comment?.trim() ? item.comment : '買家未留下文字評論'}
                                    </p>
                                    <div className="muted-xs">
                                        評價時間：{formatDateTime(item.createdAt)}
                                    </div>
                                </article>
                            ))}
                        </div>
                    )}
                </section>
            )}
        </div>
    );
}
