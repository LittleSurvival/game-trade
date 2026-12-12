import { itemCover } from './GameArt';
import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { extractErrorMessage, formatCurrency } from '../utils/format';

export function CartDrawer() {
    const { user } = useAuth();
    const {
        items,
        sellerUsername,
        totalAmount,
        drawerOpen,
        conflictItem,
        setDrawerOpen,
        resolveConflictReplace,
        resolveConflictKeep,
        updateQuantity,
        removeItem,
        clearCart,
    } = useCart();

    const navigate = useNavigate();
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const isSuspended = user?.accountStatus === 'suspended';
    const checkoutLabel = submitting
        ? '建立訂單中...'
        : user
            ? '確認建立訂單'
            : '前往登入並結帳';

    const handleCheckout = async () => {
        if (!user) {
            setDrawerOpen(false);
            navigate('/auth');
            return;
        }
        if (isSuspended) {
            setError('停權帳號禁止建立新訂單');
            return;
        }
        if (items.length === 0) {
            return;
        }

        setSubmitting(true);
        setError(null);
        try {
            await api.createOrder(
                items.map((item) => ({
                    productId: item.productId,
                    quantity: item.quantity,
                })),
            );
            clearCart();
            setDrawerOpen(false);
            navigate('/orders', {
                state: { notice: '訂單建立成功，請進行模擬付款。' },
            });
        } catch (err) {
            setError(extractErrorMessage(err));
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <>
            <AnimatePresence>
                {conflictItem && (
                    <motion.div
                        className="modal-backdrop"
                        role="dialog"
                        aria-modal="true"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.2 }}
                    >
                        <motion.div
                            className="modal-card"
                            initial={{ opacity: 0, scale: 0.94, y: 12 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.95, y: 8 }}
                            transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                        >
                            <div className="kicker">同一筆訂單限同一位賣家</div>
                            <h2 className="modal-title">選購清單已有其他賣家商品</h2>
                            <p className="modal-desc">
                                每筆訂單僅能包含同一位賣家的商品。目前選購清單為賣家{' '}
                                <strong>{sellerUsername}</strong> 的商品，是否清空目前清單並改為加入賣家{' '}
                                <strong>{conflictItem.sellerUsername}</strong> 的「
                                <strong>{conflictItem.title}</strong>」？
                            </p>
                            <div className="modal-actions">
                                <button
                                    type="button"
                                    className="btn btn-secondary"
                                    onClick={resolveConflictKeep}
                                >
                                    保留現有清單
                                </button>
                                <button
                                    type="button"
                                    className="btn btn-primary"
                                    onClick={resolveConflictReplace}
                                >
                                    清空並切換賣家
                                </button>
                            </div>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>

            <AnimatePresence>
                {drawerOpen && (
                    <motion.div
                        className="drawer-backdrop"
                        onClick={() => setDrawerOpen(false)}
                        role="presentation"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                    >
                        <motion.aside
                            className="drawer-panel"
                            onClick={(e) => e.stopPropagation()}
                            aria-label="同賣家選購清單"
                            initial={{ x: '100%' }}
                            animate={{ x: 0 }}
                            exit={{ x: '100%' }}
                            transition={{ type: 'spring', stiffness: 360, damping: 36 }}
                        >
                            <div className="drawer-header">
                                <div>
                                    <div className="kicker">GameTrade</div>
                                    <h2 className="drawer-title">選購清單</h2>
                                </div>
                                <motion.button
                                    type="button"
                                    className="icon-close-btn"
                                    onClick={() => setDrawerOpen(false)}
                                    whileHover={{ rotate: 90 }}
                                    whileTap={{ scale: 0.9 }}
                                    transition={{ duration: 0.2 }}
                                    aria-label="關閉選購清單"
                                >
                                    <svg
                                        viewBox="0 0 20 20"
                                        width="16"
                                        height="16"
                                        fill="none"
                                        aria-hidden="true"
                                    >
                                        <path
                                            d="M5.5 5.5L14.5 14.5M14.5 5.5L5.5 14.5"
                                            stroke="currentColor"
                                            strokeWidth="1.7"
                                            strokeLinecap="round"
                                        />
                                    </svg>
                                </motion.button>
                            </div>

                            <div className="drawer-body">
                                {error && <div className="alert alert-error">{error}</div>}

                                {items.length === 0 ? (
                                    <div className="empty-box">
                                        <p>目前選購清單是空的。</p>
                                        <p className="muted-sm">
                                            可將同一位賣家的多件商品加入清單，一次建立合併訂單。
                                        </p>
                                    </div>
                                ) : (
                                    <>
                                        <div className="cart-seller-bar">
                                            <span>
                                                賣家：<strong>{sellerUsername}</strong>
                                            </span>
                                            <button
                                                type="button"
                                                className="link-btn"
                                                onClick={clearCart}
                                            >
                                                清空清單
                                            </button>
                                        </div>

                                        <ul className="cart-list">
                                            <AnimatePresence initial={false}>
                                                {items.map((item) => (
                                                    <motion.li
                                                        key={item.productId}
                                                        layout
                                                        initial={{ opacity: 0, y: 10 }}
                                                        animate={{ opacity: 1, y: 0 }}
                                                        exit={{ opacity: 0, x: 24, height: 0 }}
                                                        transition={{
                                                            duration: 0.22,
                                                            ease: [0.22, 1, 0.36, 1],
                                                        }}
                                                        className="cart-item"
                                                    >
                                                        <div className="cart-item-head">
                                                            <img className="cart-cover" alt="" src={itemCover(item)} />
                                                            <div>
                                                                <div className="cart-item-tag">
                                                                    {item.gameName} ／{' '}
                                                                    {item.categoryName}
                                                                </div>
                                                                <Link
                                                                    to={`/products/${item.productId}`}
                                                                    className="cart-item-title"
                                                                    onClick={() =>
                                                                        setDrawerOpen(false)
                                                                    }
                                                                >
                                                                    {item.title}
                                                                </Link>
                                                            </div>
                                                            <button
                                                                type="button"
                                                                className="link-btn danger-text"
                                                                onClick={() =>
                                                                    removeItem(item.productId)
                                                                }
                                                            >
                                                                移除
                                                            </button>
                                                        </div>

                                                        <div className="cart-item-foot">
                                                            <div className="qty-stepper">
                                                                <button
                                                                    type="button"
                                                                    className="qty-btn"
                                                                    onClick={() =>
                                                                        updateQuantity(
                                                                            item.productId,
                                                                            item.quantity - 1,
                                                                        )
                                                                    }
                                                                    aria-label="減少數量"
                                                                >
                                                                    −
                                                                </button>
                                                                <span className="qty-value tabular-nums">
                                                                    {item.quantity}
                                                                </span>
                                                                <button
                                                                    type="button"
                                                                    className="qty-btn"
                                                                    disabled={
                                                                        item.quantity >= item.stock
                                                                    }
                                                                    onClick={() =>
                                                                        updateQuantity(
                                                                            item.productId,
                                                                            item.quantity + 1,
                                                                        )
                                                                    }
                                                                    aria-label="增加數量"
                                                                >
                                                                    +
                                                                </button>
                                                                <span className="muted-xs tabular-nums">
                                                                    庫存 {item.stock}
                                                                </span>
                                                            </div>
                                                            <div className="cart-item-subtotal tabular-nums">
                                                                {formatCurrency(
                                                                    item.price * item.quantity,
                                                                )}
                                                            </div>
                                                        </div>
                                                    </motion.li>
                                                ))}
                                            </AnimatePresence>
                                        </ul>
                                    </>
                                )}
                            </div>

                            {items.length > 0 && (
                                <div className="drawer-footer">
                                    <div className="cart-summary-row">
                                        <span>訂單總計</span>
                                        <strong className="cart-total tabular-nums">
                                            {formatCurrency(totalAmount)}
                                        </strong>
                                    </div>

                                    {!user && (
                                        <p className="muted-xs">
                                            請先登入帳號後即可建立訂單。
                                        </p>
                                    )}
                                    {isSuspended && (
                                        <p className="danger-xs">
                                            帳號已停權，無法建立新訂單。
                                        </p>
                                    )}

                                    <motion.button
                                        type="button"
                                        className="btn btn-primary btn-block"
                                        disabled={submitting || isSuspended}
                                        onClick={handleCheckout}
                                        whileTap={{ scale: 0.985 }}
                                    >
                                        {checkoutLabel}
                                    </motion.button>
                                </div>
                            )}
                        </motion.aside>
                    </motion.div>
                )}
            </AnimatePresence>
        </>
    );
}
