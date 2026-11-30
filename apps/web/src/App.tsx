import { useEffect, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { api, subscribeWakingState } from './api';
import { CartDrawer } from './components/CartDrawer';
import { Navbar } from './components/Navbar';
import { AuthProvider } from './context/AuthContext';
import { CartProvider } from './context/CartContext';
import { ThemeProvider } from './context/ThemeContext';
import { AdminPage } from './pages/AdminPage';
import { AuthPage } from './pages/AuthPage';
import { HomePage } from './pages/HomePage';
import { OrdersPage } from './pages/OrdersPage';
import { ProductDetailPage } from './pages/ProductDetailPage';
import { ProfilePage } from './pages/ProfilePage';
import { SellerPage } from './pages/SellerPage';

function AnimatedRoutes() {
    const location = useLocation();

    return (
        <AnimatePresence mode="wait">
            <motion.div
                key={location.pathname}
                className="page-transition-frame"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            >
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
                                                正在喚醒雲端後端伺服器（冷啟動約需 20–40 秒），完成後將自動載入資料...
                                            </span>
                                        </motion.div>
                                    )}
                                </AnimatePresence>
                                <main className="app-main">
                                    <AnimatedRoutes />
                                </main>
                                <footer className="site-footer">
                                    <div className="footer-inner">
                                        <span>GameTrade · 遊戲虛擬商品交易平台</span>
                                        <span>模擬交易平台 · 非真實金流</span>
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
