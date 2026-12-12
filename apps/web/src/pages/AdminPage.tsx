import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { GameManagement } from './GameManagement';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import type {
    AccountStatus,
    OrderDetail,
    OrderStatus,
    ProductStatus,
    ProductSummary,
    UserProfile,
} from '../types';
import {
    ACCOUNT_STATUS_LABELS,
    ORDER_STATUS_LABELS,
    PRODUCT_STATUS_LABELS,
    extractErrorMessage,
    formatCurrency,
    formatDateTime,
} from '../utils/format';

const tabs = [
    { id: 'users', label: '會員管理' },
    { id: 'games', label: '遊戲管理' },
    { id: 'products', label: '商品管理' },
    { id: 'orders', label: '平台訂單總覽' },
];

export function AdminPage() {
    const { user, loading: authLoading } = useAuth();

    const [params, setParams] = useSearchParams();
    const activeTab = tabs.find(tab => tab.id === params.get('tab'))?.id ?? 'users';
    const [error, setError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);

    // Users tab state
    const [userQuery, setUserQuery] = useState('');
    const [appliedUserQuery, setAppliedUserQuery] = useState('');
    const [users, setUsers] = useState<UserProfile[]>([]);
    const [loadingUsers, setLoadingUsers] = useState(false);
    const [busyUserId, setBusyUserId] = useState<number | null>(null);

    // Products tab state
    const [productStatus, setProductStatus] = useState<ProductStatus | ''>('');
    const [productQuery, setProductQuery] = useState('');
    const [appliedProductQuery, setAppliedProductQuery] = useState('');
    const [products, setProducts] = useState<ProductSummary[]>([]);
    const [loadingProducts, setLoadingProducts] = useState(false);
    const [busyProductId, setBusyProductId] = useState<number | null>(null);

    // Orders tab state
    const [orderStatus, setOrderStatus] = useState<OrderStatus | ''>('');
    const [orders, setOrders] = useState<OrderDetail[]>([]);
    const [loadingOrders, setLoadingOrders] = useState(false);

    const loadUsers = useCallback(async () => {
        if (!user?.isAdmin) {
            return;
        }
        setLoadingUsers(true);
        setError(null);
        try {
            const res = await api.getAdminUsers(appliedUserQuery.trim() || undefined);
            setUsers(res.users);
        } catch (err) {
            setError(extractErrorMessage(err));
        } finally {
            setLoadingUsers(false);
        }
    }, [user?.isAdmin, appliedUserQuery]);

    const loadProducts = useCallback(async () => {
        if (!user?.isAdmin) {
            return;
        }
        setLoadingProducts(true);
        setError(null);
        try {
            const res = await api.getAdminProducts({
                status: productStatus,
                q: appliedProductQuery.trim() || undefined,
            });
            setProducts(res.products);
        } catch (err) {
            setError(extractErrorMessage(err));
        } finally {
            setLoadingProducts(false);
        }
    }, [user?.isAdmin, productStatus, appliedProductQuery]);

    const loadOrders = useCallback(async () => {
        if (!user?.isAdmin) {
            return;
        }
        setLoadingOrders(true);
        setError(null);
        try {
            const res = await api.getAdminOrders(orderStatus);
            setOrders(res.orders);
        } catch (err) {
            setError(extractErrorMessage(err));
        } finally {
            setLoadingOrders(false);
        }
    }, [user?.isAdmin, orderStatus]);

    useEffect(() => {
        if (!user?.isAdmin || user.accountStatus !== 'active') {
            return;
        }
        setError(null);
        setNotice(null);
        if (activeTab === 'users') {
            void loadUsers();
        } else if (activeTab === 'products') {
            void loadProducts();
        } else if (activeTab === 'orders') {
            void loadOrders();
        }
    }, [user?.isAdmin, user?.accountStatus, activeTab, loadUsers, loadProducts, loadOrders]);

    if (authLoading) {
        return (
            <div className="page-container">
                <div className="loading-state">正在驗證管理員權限...</div>
            </div>
        );
    }

    if (!user?.isAdmin || user.accountStatus !== 'active') {
        return (
            <div className="page-container">
                <div className="empty-card">
                    <div className="kicker">ADMINISTRATION</div>
                    <h2>{user ? '無權限存取管理員後台' : '請先登入管理員後台'}</h2>
                    <p className="muted-sm">請使用狀態正常的管理員帳號登入。</p>
                    {!user && (
                        <Link className="btn btn-primary" to="/auth" state={{ returnTo: `/admin?tab=${activeTab}` }}>
                            前往登入
                        </Link>
                    )}
                    <Link to="/" className="btn btn-secondary">
                        返回首頁
                    </Link>
                </div>
            </div>
        );
    }

    const handleUserSearch = (e: FormEvent) => {
        e.preventDefault();
        setAppliedUserQuery(userQuery);
    };

    const handleToggleUserStatus = async (target: UserProfile) => {
        const nextStatus: AccountStatus =
            target.accountStatus === 'active' ? 'suspended' : 'active';
        setBusyUserId(target.userId);
        setError(null);
        setNotice(null);
        try {
            const res = await api.updateAdminUserStatus(target.userId, nextStatus);
            setUsers((prev) =>
                prev.map((u) => (u.userId === target.userId ? res.user : u)),
            );
            setNotice(
                nextStatus === 'suspended'
                    ? `已將會員 ${target.username} 設為停權，並自動下架其販售中商品。`
                    : `已恢復會員 ${target.username} 帳號為正常（原本已下架商品不會自動重新上架）。`,
            );
        } catch (err) {
            setError(extractErrorMessage(err));
        } finally {
            setBusyUserId(null);
        }
    };

    const handleProductSearch = (e: FormEvent) => {
        e.preventDefault();
        setAppliedProductQuery(productQuery);
    };

    const handleBlockProduct = async (product: ProductSummary) => {
        setBusyProductId(product.productId);
        setError(null);
        setNotice(null);
        try {
            const res = await api.blockAdminProduct(product.productId);
            setProducts((prev) =>
                prev.map((p) => (p.productId === product.productId ? res.product : p)),
            );
            setNotice(`已強制下架商品「${product.title}」（狀態：blocked）。`);
        } catch (err) {
            setError(extractErrorMessage(err));
        } finally {
            setBusyProductId(null);
        }
    };

    return (
        <div className="page-container">
            <section className="hero-head">
                <div className="kicker">PLATFORM ADMINISTRATION</div>
                <h1 className="page-title">管理員後台</h1>
                <p className="page-subtitle">
                    管理會員與遊戲清單、稽核商品並檢視平台交易紀錄
                </p>
            </section>

            <div className="tab-strip admin-tabs" role="group" aria-label="管理功能">
                {tabs.map(({ id, label }) => (
                    <button key={id} type="button" aria-pressed={activeTab === id}
                        className={activeTab === id ? 'tab-btn active' : 'tab-btn'}
                        onClick={() => setParams({ tab: id })}>
                        {label}
                    </button>
                ))}
            </div>

            {activeTab === 'games' ? <GameManagement /> : (
                <>
                    {error && <div className="alert alert-error">{error}</div>}
                    {notice && <div className="alert alert-success">{notice}</div>}
                </>
            )}

            {activeTab === 'users' && (
                <section className="card">
                    <div className="card-header-row">
                        <div>
                            <div className="kicker">會員權限</div>
                            <h2 className="card-heading">會員帳號管理</h2>
                        </div>
                        <form className="inline-search" onSubmit={handleUserSearch}>
                            <input
                                type="text"
                                className="text-input compact-input"
                                placeholder="搜尋帳號或 Email"
                                value={userQuery}
                                onChange={(e) => setUserQuery(e.target.value)}
                            />
                            <button type="submit" className="btn btn-primary btn-sm">
                                搜尋
                            </button>
                        </form>
                    </div>

                    <div className="alert alert-muted">
                        提醒：將停權帳號恢復為「正常」時，系統不會自動重新上架原本已下架的商品，需由賣家自行重新上架。
                    </div>

                    {loadingUsers ? (
                        <div className="loading-state">載入會員清單中...</div>
                    ) : users.length === 0 ? (
                        <div className="empty-box">查無符合條件的會員。</div>
                    ) : (
                        <div className="table-wrap">
                            <table className="data-table">
                                <thead>
                                    <tr>
                                        <th>ID</th>
                                        <th>帳號</th>
                                        <th>Email</th>
                                        <th>身分</th>
                                        <th>帳號狀態</th>
                                        <th>註冊時間</th>
                                        <th>操作</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {users.map((u) => {
                                        const busy = busyUserId === u.userId;
                                        const isSelf = u.userId === user.userId;
                                        return (
                                            <tr key={u.userId}>
                                                <td data-label="ID" className="num-cell">#{u.userId}</td>
                                                <td data-label="帳號" className="cell-primary">{u.username}</td>
                                                <td data-label="Email">{u.email}</td>
                                                <td data-label="身分">
                                                    <div className="role-pills">
                                                        {u.isAdmin && (
                                                            <span className="pill pill-dark">
                                                                管理員
                                                            </span>
                                                        )}
                                                        {u.isSeller ? (
                                                            <span className="pill">賣家</span>
                                                        ) : (
                                                            <span className="pill">買家</span>
                                                        )}
                                                    </div>
                                                </td>
                                                <td data-label="帳號狀態">
                                                    <span
                                                        className={
                                                            u.accountStatus === 'suspended'
                                                                ? 'pill pill-danger'
                                                                : 'pill pill-ok'
                                                        }
                                                    >
                                                        {ACCOUNT_STATUS_LABELS[u.accountStatus]}
                                                    </span>
                                                </td>
                                                <td data-label="註冊時間">{formatDateTime(u.createdAt)}</td>
                                                <td data-label="操作">
                                                    {isSelf ? (
                                                        <span className="muted-xs">目前登入帳號</span>
                                                    ) : u.accountStatus === 'active' ? (
                                                        <button
                                                            type="button"
                                                            className="btn btn-danger-outline btn-xs"
                                                            disabled={busy}
                                                            onClick={() =>
                                                                void handleToggleUserStatus(u)
                                                            }
                                                        >
                                                            {busy ? '處理中...' : '停權帳號'}
                                                        </button>
                                                    ) : (
                                                        <button
                                                            type="button"
                                                            className="btn btn-secondary btn-xs"
                                                            disabled={busy}
                                                            onClick={() =>
                                                                void handleToggleUserStatus(u)
                                                            }
                                                        >
                                                            {busy ? '處理中...' : '恢復正常'}
                                                        </button>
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
            )}

            {activeTab === 'products' && (
                <section className="card">
                    <div className="card-header-row">
                        <div>
                            <div className="kicker">上架狀態</div>
                            <h2 className="card-heading">平台商品管理</h2>
                        </div>

                        <form className="inline-search" onSubmit={handleProductSearch}>
                            <select
                                className="filter-select"
                                value={productStatus}
                                onChange={(e) =>
                                    setProductStatus(e.target.value as ProductStatus | '')
                                }
                                aria-label="篩選商品狀態"
                            >
                                <option value="">全部狀態</option>
                                <option value="active">販售中</option>
                                <option value="draft">草稿</option>
                                <option value="inactive">已下架</option>
                                <option value="blocked">強制下架</option>
                            </select>
                            <input
                                type="text"
                                className="text-input compact-input"
                                placeholder="搜尋商品名稱或賣家"
                                value={productQuery}
                                onChange={(e) => setProductQuery(e.target.value)}
                            />
                            <button type="submit" className="btn btn-primary btn-sm">
                                篩選
                            </button>
                        </form>
                    </div>

                    {loadingProducts ? (
                        <div className="loading-state">載入商品清單中...</div>
                    ) : products.length === 0 ? (
                        <div className="empty-box">查無符合條件的商品。</div>
                    ) : (
                        <div className="table-wrap">
                            <table className="data-table">
                                <thead>
                                    <tr>
                                        <th>ID</th>
                                        <th>商品名稱</th>
                                        <th>遊戲／分類</th>
                                        <th>賣家</th>
                                        <th>價格</th>
                                        <th>庫存</th>
                                        <th>狀態</th>
                                        <th>操作</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {products.map((product) => {
                                        const busy = busyProductId === product.productId;
                                        const isBlocked = product.status === 'blocked';
                                        return (
                                            <tr key={product.productId}>
                                                <td data-label="ID" className="num-cell">#{product.productId}</td>
                                                <td data-label="商品名稱" className="cell-primary">
                                                    <Link
                                                        to={`/products/${product.productId}`}
                                                        className="table-link"
                                                    >
                                                        {product.title}
                                                    </Link>
                                                </td>
                                                <td data-label="遊戲／分類">
                                                    {product.gameName} ／ {product.categoryName}
                                                </td>
                                                <td data-label="賣家">{product.sellerUsername}</td>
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
                                                        <span className="muted-xs">已強制下架</span>
                                                    ) : (
                                                        <button
                                                            type="button"
                                                            className="btn btn-danger-outline btn-xs"
                                                            disabled={busy}
                                                            onClick={() =>
                                                                void handleBlockProduct(product)
                                                            }
                                                        >
                                                            {busy ? '處理中...' : '強制下架'}
                                                        </button>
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
            )}

            {activeTab === 'orders' && (
                <section className="card">
                    <div className="card-header-row">
                        <div>
                            <div className="kicker">訂單紀錄 · 唯讀</div>
                            <h2 className="card-heading">平台訂單總覽（唯讀）</h2>
                        </div>

                        <select
                            className="filter-select"
                            value={orderStatus}
                            onChange={(e) => setOrderStatus(e.target.value as OrderStatus | '')}
                            aria-label="篩選訂單狀態"
                        >
                            <option value="">全部狀態</option>
                            <option value="pending_payment">待付款</option>
                            <option value="pending_delivery">待交付</option>
                            <option value="delivered">已交付</option>
                            <option value="completed">已完成</option>
                            <option value="cancelled">已取消</option>
                        </select>
                    </div>

                    <div className="alert alert-muted">
                        此頁為唯讀檢視模式：管理員僅稽核全平台訂單紀錄，不介入買賣雙方之付款、交付、完成或取消操作。
                    </div>

                    {loadingOrders ? (
                        <div className="loading-state">載入全平台訂單中...</div>
                    ) : orders.length === 0 ? (
                        <div className="empty-box">目前無符合條件的訂單紀錄。</div>
                    ) : (
                        <div className="table-wrap">
                            <table className="data-table">
                                <thead>
                                    <tr>
                                        <th>訂單編號</th>
                                        <th>買家</th>
                                        <th>賣家</th>
                                        <th>商品明細</th>
                                        <th>總金額</th>
                                        <th>狀態</th>
                                        <th>建立時間</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {orders.map((order) => (
                                        <tr key={order.orderId}>
                                            <td data-label="訂單編號" className="num-cell">#{order.orderId}</td>
                                            <td data-label="買家">{order.buyerUsername}</td>
                                            <td data-label="賣家">{order.sellerUsername}</td>
                                            <td data-label="商品明細">
                                                <div className="admin-order-items">
                                                    {order.items.map((it, idx) => (
                                                        <div key={`${order.orderId}-${idx}`}>
                                                            {it.titleSnapshot} × {it.quantity}
                                                        </div>
                                                    ))}
                                                </div>
                                                {order.cancelReason && (
                                                    <div className="muted-xs">
                                                        取消原因：{order.cancelReason}
                                                    </div>
                                                )}
                                            </td>
                                            <td data-label="總金額" className="num-cell">
                                                {formatCurrency(order.totalAmount)}
                                            </td>
                                            <td data-label="狀態">
                                                <span className={`pill status-${order.status}`}>
                                                    {ORDER_STATUS_LABELS[order.status]}
                                                </span>
                                            </td>
                                            <td data-label="建立時間">{formatDateTime(order.createdAt)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </section>
            )}
        </div>
    );
}
