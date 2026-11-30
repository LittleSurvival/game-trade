import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import type { ProductDetail } from '../types';
import {
    PRODUCT_STATUS_LABELS,
    extractErrorMessage,
    formatCurrency,
    formatDateTime,
    getAvatarInitial,
    getProductArtStyle,
    getProductMonogram,
} from '../utils/format';

export function ProductDetailPage() {
    const { productId } = useParams();
    const navigate = useNavigate();
    const { user } = useAuth();
    const { addItem, setDrawerOpen } = useCart();

    const [product, setProduct] = useState<ProductDetail | null>(null);
    const [quantity, setQuantity] = useState(1);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [actionError, setActionError] = useState<string | null>(null);
    const [actionNotice, setActionNotice] = useState<string | null>(null);
    const [buyingNow, setBuyingNow] = useState(false);

    useEffect(() => {
        const idNum = Number(productId);
        if (!Number.isInteger(idNum) || idNum <= 0) {
            setError('無效的商品編號');
            setLoading(false);
            return;
        }

        let active = true;
        setLoading(true);
        setError(null);
        api.getCatalogProduct(idNum)
            .then((res) => {
                if (!active) {
                    return;
                }
                setProduct(res.product);
                setQuantity(1);
            })
            .catch((err) => {
                if (!active) {
                    return;
                }
                setError(extractErrorMessage(err));
            })
            .finally(() => {
                if (active) {
                    setLoading(false);
                }
            });

        return () => {
            active = false;
        };
    }, [productId]);

    if (loading) {
        return (
            <div className="page-container">
                <div className="loading-state">正在載入商品詳情...</div>
            </div>
        );
    }

    if (error || !product) {
        return (
            <div className="page-container">
                <div className="empty-card">
                    <h3>無法檢視商品</h3>
                    <p className="muted-sm">{error ?? '找不到此商品'}</p>
                    <Link to="/" className="btn btn-secondary">
                        返回商品列表
                    </Link>
                </div>
            </div>
        );
    }

    let disableReason: string | null = null;
    if (!user) {
        disableReason = '請先登入帳號後再加入選購清單或建立訂單。';
    } else if (user.accountStatus === 'suspended') {
        disableReason = '您的帳號目前處於停權狀態，禁止建立新訂單。';
    } else if (user.userId === product.sellerId) {
        disableReason = '您無法購買自己上架的商品。';
    } else if (product.sellerAccountStatus === 'suspended') {
        disableReason = '此賣家目前處於停權狀態，暫時無法下單。';
    } else if (product.status !== 'active') {
        disableReason = `此商品目前狀態為「${PRODUCT_STATUS_LABELS[product.status]}」，無法購買。`;
    } else if (product.stock <= 0) {
        disableReason = '此商品目前已無庫存。';
    }

    const canPurchase = disableReason === null;

    const handleAddToCart = () => {
        if (!canPurchase) {
            return;
        }
        setActionError(null);
        setActionNotice(null);
        const result = addItem(product, quantity);
        if (result.status === 'added') {
            setActionNotice('已加入選購清單，可繼續選購同一賣家的其他商品或開啟清單結帳。');
        }
    };

    const handleBuyNow = async () => {
        if (!canPurchase) {
            return;
        }
        setBuyingNow(true);
        setActionError(null);
        setActionNotice(null);
        try {
            await api.createOrder([
                {
                    productId: product.productId,
                    quantity,
                },
            ]);
            navigate('/orders', {
                state: { notice: '訂單建立成功，請進行模擬付款。' },
            });
        } catch (err) {
            setActionError(extractErrorMessage(err));
        } finally {
            setBuyingNow(false);
        }
    };

    return (
        <div className="page-container">
            <div className="breadcrumb">
                <Link to="/" className="breadcrumb-link">
                    ← 返回商品瀏覽
                </Link>
            </div>

            <div className="detail-layout">
                <div className="detail-visual-card">
                    <div
                        className="detail-art"
                        style={getProductArtStyle(product.productId, product.gameName)}
                    >
                        <div className="product-art-grid" aria-hidden="true" />
                        <div className="product-art-orb" aria-hidden="true" />
                        <div className="detail-art-top">
                            <span className="art-glass-pill">{product.gameName}</span>
                            <span className="art-glass-pill">{product.categoryName}</span>
                        </div>
                        <div className="detail-art-emblem" aria-hidden="true">
                            <span>
                                {getProductMonogram(product.gameName, product.title)}
                            </span>
                        </div>
                    </div>

                    <div className="seller-summary-box">
                        <div className="kicker">SELLER PROFILE</div>
                        <div className="seller-summary-row">
                            <div className="seller-summary-identity">
                                <span className="user-avatar-sm" aria-hidden="true">
                                    {getAvatarInitial(product.sellerUsername)}
                                </span>
                                <span className="seller-summary-name">
                                    {product.sellerUsername}
                                </span>
                            </div>
                            {product.sellerAccountStatus === 'suspended' ? (
                                <span className="pill pill-danger">賣家已停權</span>
                            ) : (
                                <span className="pill pill-ok">正常賣家</span>
                            )}
                        </div>
                        <div className="seller-rating-line">
                            {product.sellerRatingCount > 0 && product.sellerRatingAvg !== null ? (
                                <>
                                    <span className="star-score tabular-nums">
                                        ★ {product.sellerRatingAvg.toFixed(1)}
                                    </span>
                                    <span className="muted-sm tabular-nums">
                                        （共 {product.sellerRatingCount} 則評價）
                                    </span>
                                </>
                            ) : (
                                <span className="muted-sm">尚無買家評價</span>
                            )}
                        </div>
                    </div>
                </div>

                <div className="detail-content-card">
                    <div className="detail-meta-top">
                        <span className="product-tag">
                            {product.gameName} ／ {product.categoryName}
                        </span>
                        <span className={`pill status-${product.status}`}>
                            {PRODUCT_STATUS_LABELS[product.status]}
                        </span>
                    </div>

                    <h1 className="detail-title">{product.title}</h1>

                    <div className="detail-price-bar">
                        <div className="detail-price tabular-nums">
                            {formatCurrency(product.price)}
                        </div>
                        <div className="detail-stock tabular-nums">
                            目前庫存：<strong>{product.stock}</strong> 件
                        </div>
                    </div>

                    <div className="detail-section">
                        <h2 className="section-label">商品說明</h2>
                        <p className="detail-description">
                            {product.description?.trim()
                                ? product.description
                                : '賣家未提供額外商品說明。'}
                        </p>
                        <div className="muted-xs">
                            上架時間：{formatDateTime(product.createdAt)}
                        </div>
                    </div>

                    <div className="purchase-box">
                        <div className="qty-row">
                            <label htmlFor="detail-qty" className="field-label">
                                購買數量
                            </label>
                            <div className="qty-stepper">
                                <button
                                    type="button"
                                    className="qty-btn"
                                    disabled={!canPurchase || quantity <= 1}
                                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                                >
                                    −
                                </button>
                                <input
                                    id="detail-qty"
                                    type="number"
                                    min={1}
                                    max={Math.max(1, product.stock)}
                                    className="qty-input"
                                    disabled={!canPurchase}
                                    value={quantity}
                                    onChange={(e) => {
                                        const val = Number(e.target.value);
                                        if (Number.isNaN(val)) {
                                            return;
                                        }
                                        setQuantity(
                                            Math.max(1, Math.min(product.stock, Math.floor(val))),
                                        );
                                    }}
                                />
                                <button
                                    type="button"
                                    className="qty-btn"
                                    disabled={!canPurchase || quantity >= product.stock}
                                    onClick={() =>
                                        setQuantity((q) => Math.min(product.stock, q + 1))
                                    }
                                >
                                    +
                                </button>
                            </div>
                            <span className="subtotal-preview">
                                小計：{formatCurrency(product.price * quantity)}
                            </span>
                        </div>

                        {disableReason && (
                            <div className="alert alert-muted">
                                {disableReason}
                                {!user && (
                                    <>
                                        {' '}
                                        <Link to="/auth" className="inline-link">
                                            前往登入
                                        </Link>
                                    </>
                                )}
                            </div>
                        )}

                        {actionError && <div className="alert alert-error">{actionError}</div>}

                        {actionNotice && (
                            <div className="alert alert-success">
                                <span>{actionNotice}</span>
                                <button
                                    type="button"
                                    className="link-btn"
                                    onClick={() => setDrawerOpen(true)}
                                >
                                    開啟選購清單
                                </button>
                            </div>
                        )}

                        <div className="purchase-actions">
                            <button
                                type="button"
                                className="btn btn-secondary"
                                disabled={!canPurchase || buyingNow}
                                onClick={handleAddToCart}
                            >
                                加入選購清單
                            </button>
                            <button
                                type="button"
                                className="btn btn-primary"
                                disabled={!canPurchase || buyingNow}
                                onClick={handleBuyNow}
                            >
                                {buyingNow ? '建立訂單中...' : '立即下單'}
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
