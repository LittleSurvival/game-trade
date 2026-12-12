import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import type { OrderDetail, OrderStatus } from '../types';
import {
    ORDER_STATUS_LABELS,
    extractErrorMessage,
    formatCurrency,
    formatDateTime,
} from '../utils/format';

const STATUS_OPTIONS: Array<{ value: OrderStatus | ''; label: string }> = [
    { value: '', label: '全部狀態' },
    { value: 'pending_payment', label: '待付款' },
    { value: 'pending_delivery', label: '待交付' },
    { value: 'delivered', label: '已交付' },
    { value: 'completed', label: '已完成' },
    { value: 'cancelled', label: '已取消' },
];

const ORDER_STEPS: Array<{ key: Exclude<OrderStatus, 'cancelled'>; label: string }> = [
    { key: 'pending_payment', label: '待付款' },
    { key: 'pending_delivery', label: '待交付' },
    { key: 'delivered', label: '已交付' },
    { key: 'completed', label: '已完成' },
];

function getOrderStepIndex(status: OrderStatus): number {
    switch (status) {
        case 'pending_payment':
            return 0;
        case 'pending_delivery':
            return 1;
        case 'delivered':
            return 2;
        case 'completed':
            return 3;
        case 'cancelled':
            return -1;
    }
}

function OrderProgressStepper({ order }: { order: OrderDetail }) {
    if (order.status === 'cancelled') {
        const cancelledStage = order.simulatedPaidAt ? '待交付階段' : '待付款階段';
        return (
            <div className="order-stepper order-stepper-cancelled" aria-label="訂單進度：已取消">
                <span className="stepper-cancelled-icon" aria-hidden="true">
                    <svg
                        viewBox="0 0 20 20"
                        width="16"
                        height="16"
                        fill="none"
                        xmlns="http://www.w3.org/2000/svg"
                    >
                        <circle cx="10" cy="10" r="8" stroke="currentColor" strokeWidth="1.6" />
                        <path
                            d="M7.2 7.2L12.8 12.8M12.8 7.2L7.2 12.8"
                            stroke="currentColor"
                            strokeWidth="1.6"
                            strokeLinecap="round"
                        />
                    </svg>
                </span>
                <span className="stepper-cancelled-title">訂單已取消</span>
                <span className="stepper-cancelled-meta">
                    於{cancelledStage}終止 · 庫存已自動回補
                </span>
            </div>
        );
    }

    const activeIndex = getOrderStepIndex(order.status);
    const fillPercent = (activeIndex / (ORDER_STEPS.length - 1)) * 100;

    return (
        <div className="order-stepper" aria-label={`訂單進度：${ORDER_STATUS_LABELS[order.status]}`}>
            <div className="stepper-track" aria-hidden="true">
                <div
                    className="stepper-track-fill"
                    style={{ width: `${fillPercent}%` }}
                />
            </div>
            <div className="stepper-nodes">
                {ORDER_STEPS.map((step, index) => {
                    const isCompleted =
                        order.status === 'completed' || index < activeIndex;
                    const isCurrent =
                        order.status !== 'completed' && index === activeIndex;
                    const stateClass = isCompleted
                        ? 'done'
                        : isCurrent
                            ? 'current'
                            : 'upcoming';

                    return (
                        <div key={step.key} className={`stepper-node ${stateClass}`}>
                            <span className="stepper-dot" aria-hidden="true">
                                {isCompleted ? (
                                    <svg
                                        viewBox="0 0 16 16"
                                        width="11"
                                        height="11"
                                        fill="none"
                                        xmlns="http://www.w3.org/2000/svg"
                                    >
                                        <path
                                            d="M3.5 8.2L6.6 11.2L12.6 4.8"
                                            stroke="currentColor"
                                            strokeWidth="2"
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                        />
                                    </svg>
                                ) : (
                                    <span className="stepper-dot-core" />
                                )}
                            </span>
                            <span className="stepper-label">{step.label}</span>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}

export function OrdersPage() {
    const { user, loading: authLoading } = useAuth();
    const location = useLocation();
    const initialNotice =
        (location.state as { notice?: string } | null)?.notice ?? null;

    const [role, setRole] = useState<'buyer' | 'seller'>('buyer');
    const [statusFilter, setStatusFilter] = useState<OrderStatus | ''>('');
    const [orders, setOrders] = useState<OrderDetail[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(initialNotice);

    const [busyOrderId, setBusyOrderId] = useState<number | null>(null);
    const [cancellingOrderId, setCancellingOrderId] = useState<number | null>(null);
    const [cancelReason, setCancelReason] = useState('');

    const [ratingOrderId, setRatingOrderId] = useState<number | null>(null);
    const [ratingScore, setRatingScore] = useState(5);
    const [ratingComment, setRatingComment] = useState('');

    useEffect(() => {
        if (role === 'seller' && user && !user.isSeller) {
            setRole('buyer');
        }
    }, [role, user]);

    const loadOrders = useCallback(async () => {
        if (!user) {
            return;
        }
        setLoading(true);
        setError(null);
        try {
            const res = await api.getOrders(role);
            setOrders(res.orders);
        } catch (err) {
            setError(extractErrorMessage(err));
        } finally {
            setLoading(false);
        }
    }, [user, role]);

    useEffect(() => {
        void loadOrders();
    }, [loadOrders]);

    const replaceOrder = (updated: OrderDetail) => {
        setOrders((prev) =>
            prev.map((ord) => (ord.orderId === updated.orderId ? updated : ord)),
        );
    };

    const handlePay = async (orderId: number) => {
        setBusyOrderId(orderId);
        setError(null);
        setNotice(null);
        try {
            const res = await api.payOrder(orderId);
            replaceOrder(res.order);
            setNotice(`訂單 #${orderId} 已完成模擬付款，等待賣家交付商品。`);
        } catch (err) {
            setError(extractErrorMessage(err));
        } finally {
            setBusyOrderId(null);
        }
    };

    const handleDeliver = async (orderId: number) => {
        setBusyOrderId(orderId);
        setError(null);
        setNotice(null);
        try {
            const res = await api.deliverOrder(orderId);
            replaceOrder(res.order);
            setNotice(`訂單 #${orderId} 已標記為已交付，等待買家確認完成。`);
        } catch (err) {
            setError(extractErrorMessage(err));
        } finally {
            setBusyOrderId(null);
        }
    };

    const handleComplete = async (orderId: number) => {
        setBusyOrderId(orderId);
        setError(null);
        setNotice(null);
        try {
            const res = await api.completeOrder(orderId);
            replaceOrder(res.order);
            setNotice(`訂單 #${orderId} 已確認完成，歡迎為賣家留下評價！`);
        } catch (err) {
            setError(extractErrorMessage(err));
        } finally {
            setBusyOrderId(null);
        }
    };

    const handleCancelSubmit = async (orderId: number) => {
        const trimmed = cancelReason.trim();
        if (!trimmed) {
            setError('請填寫取消原因');
            return;
        }
        setBusyOrderId(orderId);
        setError(null);
        setNotice(null);
        try {
            const res = await api.cancelOrder(orderId, trimmed);
            replaceOrder(res.order);
            setCancellingOrderId(null);
            setCancelReason('');
            setNotice(`訂單 #${orderId} 已取消，庫存已自動回補。`);
        } catch (err) {
            setError(extractErrorMessage(err));
        } finally {
            setBusyOrderId(null);
        }
    };

    const handleRatingSubmit = async (orderId: number) => {
        setBusyOrderId(orderId);
        setError(null);
        setNotice(null);
        try {
            const res = await api.rateOrder(orderId, ratingScore, ratingComment.trim());
            setOrders((prev) =>
                prev.map((ord) =>
                    ord.orderId === orderId ? { ...ord, rating: res.rating } : ord,
                ),
            );
            setRatingOrderId(null);
            setRatingScore(5);
            setRatingComment('');
            setNotice(`已送出訂單 #${orderId} 的交易評價，感謝您的回饋！`);
        } catch (err) {
            setError(extractErrorMessage(err));
        } finally {
            setBusyOrderId(null);
        }
    };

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
                    <h2>請先登入以檢視訂單</h2>
                    <p className="muted-sm">登入後即可檢視買家與賣家訂單並執行交易流程。</p>
                    <Link to="/auth" state={{ returnTo: '/orders' }} className="btn btn-primary">
                        前往登入／註冊
                    </Link>
                </div>
            </div>
        );
    }

    const visibleOrders = statusFilter
        ? orders.filter((ord) => ord.status === statusFilter)
        : orders;

    return (
        <div className="page-container">
            <section className="hero-head">
                <div className="kicker">ORDER MANAGEMENT</div>
                <h1 className="page-title">我的訂單</h1>
                <p className="page-subtitle">
                    追蹤模擬付款、賣家交付、確認完成與交易評價流程
                </p>
            </section>

            <div className="orders-toolbar">
                <div className="tab-strip">
                    <button
                        type="button"
                        className={role === 'buyer' ? 'tab-btn active' : 'tab-btn'}
                        onClick={() => {
                            setRole('buyer');
                            setCancellingOrderId(null);
                            setRatingOrderId(null);
                        }}
                    >
                        買家訂單
                    </button>
                    {user.isSeller && (
                        <button
                            type="button"
                            className={role === 'seller' ? 'tab-btn active' : 'tab-btn'}
                            onClick={() => {
                                setRole('seller');
                                setCancellingOrderId(null);
                                setRatingOrderId(null);
                            }}
                        >
                            賣家訂單
                        </button>
                    )}
                </div>

                <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => void loadOrders()}
                >
                    重新整理
                </button>
            </div>

            <div className="filter-bar">
                {STATUS_OPTIONS.map((opt) => (
                    <button
                        key={opt.value || 'all'}
                        type="button"
                        className={
                            statusFilter === opt.value ? 'filter-pill active' : 'filter-pill'
                        }
                        onClick={() => setStatusFilter(opt.value)}
                    >
                        {opt.label}
                    </button>
                ))}
            </div>

            {error && <div className="alert alert-error">{error}</div>}
            {notice && <div className="alert alert-success">{notice}</div>}

            {loading ? (
                <div className="loading-state">正在載入訂單資料...</div>
            ) : visibleOrders.length === 0 ? (
                <div className="empty-card">
                    <h3>目前沒有符合條件的{role === 'buyer' ? '買家' : '賣家'}訂單</h3>
                    <p className="muted-sm">
                        {role === 'buyer'
                            ? '可前往商品市集選購商品建立訂單。'
                            : '當買家向您下單後，訂單會顯示在此處。'}
                    </p>
                    {role === 'buyer' && (
                        <Link to="/" className="btn btn-secondary">
                            探索商品
                        </Link>
                    )}
                </div>
            ) : (
                <div className="order-list">
                    {visibleOrders.map((order) => {
                        const busy = busyOrderId === order.orderId;
                        const canCancel =
                            order.status === 'pending_payment' ||
                            order.status === 'pending_delivery';
                        const showCancelBox = cancellingOrderId === order.orderId;
                        const showRatingBox = ratingOrderId === order.orderId;

                        return (
                            <article key={order.orderId} className="card order-card">
                                <div className="order-card-head">
                                    <div className="order-head-left">
                                        <span className="order-id tabular-nums">
                                            訂單 #{order.orderId}
                                        </span>
                                        <span className={`pill status-${order.status}`}>
                                            {ORDER_STATUS_LABELS[order.status]}
                                        </span>
                                        <span className="order-party">
                                            {role === 'buyer'
                                                ? `賣家：${order.sellerUsername}`
                                                : `買家：${order.buyerUsername}`}
                                        </span>
                                    </div>
                                    <div className="order-total tabular-nums">
                                        {formatCurrency(order.totalAmount)}
                                    </div>
                                </div>

                                <OrderProgressStepper order={order} />

                                <div className="timeline-grid tabular-nums">
                                    <div className="timeline-cell">
                                        <span className="timeline-label">建立時間</span>
                                        <span>{formatDateTime(order.createdAt)}</span>
                                    </div>
                                    <div className="timeline-cell">
                                        <span className="timeline-label">模擬付款</span>
                                        <span>{formatDateTime(order.simulatedPaidAt)}</span>
                                    </div>
                                    <div className="timeline-cell">
                                        <span className="timeline-label">賣家交付</span>
                                        <span>{formatDateTime(order.deliveredAt)}</span>
                                    </div>
                                    <div className="timeline-cell">
                                        <span className="timeline-label">完成時間</span>
                                        <span>{formatDateTime(order.completedAt)}</span>
                                    </div>
                                    {order.cancelledAt && (
                                        <div className="timeline-cell cancelled-cell">
                                            <span className="timeline-label">取消時間</span>
                                            <span>{formatDateTime(order.cancelledAt)}</span>
                                        </div>
                                    )}
                                </div>

                                {order.status === 'cancelled' && order.cancelReason && (
                                    <div className="cancel-reason-box">
                                        <strong>取消原因：</strong>
                                        {order.cancelReason}
                                    </div>
                                )}

                                <div className="table-wrap">
                                    <table className="data-table compact-table">
                                        <thead>
                                            <tr>
                                                <th>成交商品</th>
                                                <th className="num-col">單價</th>
                                                <th className="num-col">數量</th>
                                                <th className="num-col">小計</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {order.items.map((item, idx) => (
                                                <tr key={`${order.orderId}-${item.productId}-${idx}`}>
                                                    <td>
                                                        <Link
                                                            to={`/products/${item.productId}`}
                                                            className="table-link"
                                                        >
                                                            {item.titleSnapshot}
                                                        </Link>
                                                    </td>
                                                    <td className="num-cell">
                                                        {formatCurrency(item.unitPrice)}
                                                    </td>
                                                    <td className="num-cell">{item.quantity}</td>
                                                    <td className="num-cell">
                                                        {formatCurrency(
                                                            item.unitPrice * item.quantity,
                                                        )}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>

                                {order.rating && (
                                    <div className="submitted-rating-box">
                                        <div className="submitted-rating-head">
                                            <span className="submitted-rating-label">
                                                交易評價
                                            </span>
                                            <span className="rating-stars">
                                                {'★'.repeat(order.rating.score)}
                                                {'☆'.repeat(
                                                    Math.max(0, 5 - order.rating.score),
                                                )}
                                                <span className="rating-num">
                                                    {order.rating.score} / 5
                                                </span>
                                            </span>
                                        </div>
                                        {order.rating.comment && (
                                            <p className="rating-comment">
                                                {order.rating.comment}
                                            </p>
                                        )}
                                        <div className="muted-xs">
                                            評價於 {formatDateTime(order.rating.createdAt)}
                                        </div>
                                    </div>
                                )}

                                <div className="order-actions-bar">
                                    {role === 'buyer' && order.status === 'pending_payment' && (
                                        <button
                                            type="button"
                                            className="btn btn-primary btn-sm"
                                            disabled={busy}
                                            onClick={() => void handlePay(order.orderId)}
                                        >
                                            {busy ? '處理中...' : '模擬付款'}
                                        </button>
                                    )}

                                    {role === 'seller' && order.status === 'pending_delivery' && (
                                        <button
                                            type="button"
                                            className="btn btn-primary btn-sm"
                                            disabled={busy}
                                            onClick={() => void handleDeliver(order.orderId)}
                                        >
                                            {busy ? '處理中...' : '標記已交付'}
                                        </button>
                                    )}

                                    {role === 'buyer' && order.status === 'delivered' && (
                                        <button
                                            type="button"
                                            className="btn btn-primary btn-sm"
                                            disabled={busy}
                                            onClick={() => void handleComplete(order.orderId)}
                                        >
                                            {busy ? '處理中...' : '確認完成'}
                                        </button>
                                    )}

                                    {role === 'buyer' &&
                                        order.status === 'completed' &&
                                        !order.rating &&
                                        !showRatingBox && (
                                            <button
                                                type="button"
                                                className="btn btn-secondary btn-sm"
                                                disabled={busy}
                                                onClick={() => {
                                                    setRatingOrderId(order.orderId);
                                                    setRatingScore(5);
                                                    setRatingComment('');
                                                }}
                                            >
                                                留下評價
                                            </button>
                                        )}

                                    {canCancel && !showCancelBox && (
                                        <button
                                            type="button"
                                            className="btn btn-danger-outline btn-sm"
                                            disabled={busy}
                                            onClick={() => {
                                                setCancellingOrderId(order.orderId);
                                                setCancelReason('');
                                            }}
                                        >
                                            取消訂單
                                        </button>
                                    )}
                                </div>

                                {showCancelBox && (
                                    <div className="inline-action-panel">
                                        <label
                                            htmlFor={`cancel-${order.orderId}`}
                                            className="field-label"
                                        >
                                            請輸入取消原因
                                        </label>
                                        <div className="inline-form-row">
                                            <input
                                                id={`cancel-${order.orderId}`}
                                                type="text"
                                                className="text-input"
                                                placeholder="例如：買錯商品、雙方協議取消"
                                                value={cancelReason}
                                                onChange={(e) => setCancelReason(e.target.value)}
                                            />
                                            <button
                                                type="button"
                                                className="btn btn-danger btn-sm"
                                                disabled={busy}
                                                onClick={() =>
                                                    void handleCancelSubmit(order.orderId)
                                                }
                                            >
                                                {busy ? '取消中...' : '確認取消'}
                                            </button>
                                            <button
                                                type="button"
                                                className="btn btn-secondary btn-sm"
                                                disabled={busy}
                                                onClick={() => {
                                                    setCancellingOrderId(null);
                                                    setCancelReason('');
                                                }}
                                            >
                                                返回
                                            </button>
                                        </div>
                                    </div>
                                )}

                                {showRatingBox && (
                                    <div className="inline-action-panel">
                                        <div className="field-label">為本次交易評分</div>
                                        <div className="star-picker">
                                            {[1, 2, 3, 4, 5].map((star) => (
                                                <button
                                                    key={star}
                                                    type="button"
                                                    className={
                                                        star <= ratingScore
                                                            ? 'star-btn active'
                                                            : 'star-btn'
                                                    }
                                                    onClick={() => setRatingScore(star)}
                                                >
                                                    ★ {star}
                                                </button>
                                            ))}
                                        </div>
                                        <textarea
                                            rows={2}
                                            className="text-input textarea-input"
                                            placeholder="分享您的交易體驗（選填）"
                                            value={ratingComment}
                                            onChange={(e) => setRatingComment(e.target.value)}
                                        />
                                        <div className="row-actions">
                                            <button
                                                type="button"
                                                className="btn btn-primary btn-sm"
                                                disabled={busy}
                                                onClick={() =>
                                                    void handleRatingSubmit(order.orderId)
                                                }
                                            >
                                                {busy ? '送出中...' : '送出評價'}
                                            </button>
                                            <button
                                                type="button"
                                                className="btn btn-secondary btn-sm"
                                                disabled={busy}
                                                onClick={() => setRatingOrderId(null)}
                                            >
                                                取消
                                            </button>
                                        </div>
                                    </div>
                                )}
                            </article>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
