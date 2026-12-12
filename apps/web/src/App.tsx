import { lazy, Suspense, useEffect, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { api, subscribeWakingState } from './api';
import { CartDrawer } from './components/CartDrawer';
import { Navbar } from './components/Navbar';
import { AuthProvider } from './context/AuthContext';
import { CartProvider } from './context/CartContext';
import { ThemeProvider } from './context/ThemeContext';
import { HomePage } from './pages/HomePage';
import { ProductDetailPage } from './pages/ProductDetailPage';

const OrdersPage = lazy(() => import('./pages/OrdersPage').then(page => ({ default: page.OrdersPage })));
const SellerPage = lazy(() => import('./pages/SellerPage').then(page => ({ default: page.SellerPage })));
const AdminPage = lazy(() => import('./pages/AdminPage').then(page => ({ default: page.AdminPage })));
const ProfilePage = lazy(() => import('./pages/ProfilePage').then(page => ({ default: page.ProfilePage })));
const AuthPage = lazy(() => import('./pages/AuthPage').then(page => ({ default: page.AuthPage })));

function AnimatedRoutes() {
    const location = useLocation();

    useEffect(() => {
        window.scrollTo(0, 0);
    }, [location.pathname]);

    return (
        <AnimatePresence mode="wait">
            <motion.div
                key={location.pathname}
                className="page-transition-frame"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            >
                <Suspense fallback={<div className="loading-state" role="status">載入中…</div>}>
                    <Routes location={location}>
                        <Route path="/" element={<HomePage />} />
                        <Route path="/products/:productId" element={<ProductDetailPage />} />
                        <Route path="/auth" element={<AuthPage />} />
                        <Route path="/profile" element={<ProfilePage />} />
                        <Route path="/seller" element={<SellerPage />} />
                        <Route path="/orders" element={<OrdersPage />} />
                        <Route path="/admin" element={<AdminPage />} />
                        <Route path="*" element={<Navigate to="/" replace />} />
                    </Routes>
                </Suspense>
            </motion.div>
        </AnimatePresence>
    );
}

export function App() {
    const [backendWaking, setBackendWaking] = useState(false);

    useEffect(() => {
        const unsubscribe = subscribeWakingState(setBackendWaking);
        api.health().catch(() => {
            // Warm-up ping; individual pages handle their own error states
        });
        return unsubscribe;
    }, []);

    return (
        <MotionConfig reducedMotion="user">
            <ThemeProvider>
                <BrowserRouter>
                    <AuthProvider>
                        <CartProvider>
                            <div className="app-shell">
                                <a className="skip-link" href="#main">跳至主要內容</a>
                                <Navbar />
                                <AnimatePresence>
                                    {backendWaking && (
                                        <motion.div
                                            className="waking-banner"
                                            role="status"
                                            aria-live="polite"
                                            initial={{ opacity: 0, height: 0 }}
                                            animate={{ opacity: 1, height: 'auto' }}
                                            exit={{ opacity: 0, height: 0 }}
                                            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                                        >
                                            <span className="waking-dot" aria-hidden="true" />
                                            <span>
                                                正在連線到伺服器，首次載入可能需要一分鐘…
                                            </span>
                                        </motion.div>
                                    )}
                                </AnimatePresence>
                                <main className="app-main" id="main">
                                    <AnimatedRoutes />
                                </main>
                                <footer className="site-footer">
                                    <div className="footer-inner">
                                        <span className="footer-brand"><img src="/favicon.svg" alt="" width="22" /> GameTrade</span>
                                        <span>課程專題 · 所有付款皆為模擬交易</span>
                                    </div>
                                </footer>
                                <CartDrawer />
                            </div>
                        </CartProvider>
                    </AuthProvider>
                </BrowserRouter>
            </ThemeProvider>
        </MotionConfig>
    );
}

export default App;
