import { motion } from 'framer-motion';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { getAvatarInitial } from '../utils/format';
import { ThemeWheelToggle } from './ThemeWheelToggle';

interface NavItem {
    to: string;
    label: string;
    end?: boolean;
}

export function Navbar() {
    const { user, logout } = useAuth();
    const { totalCount, setDrawerOpen } = useCart();
    const navigate = useNavigate();
    const location = useLocation();

    const handleLogout = async () => {
        await logout();
        navigate('/');
    };

    const roleLabel = user
        ? user.isAdmin
            ? '管理員'
            : user.isSeller
                ? '賣家'
                : '買家'
        : null;

    const navItems: NavItem[] = [
        { to: '/', label: '商品瀏覽', end: true },
        { to: '/orders', label: '我的訂單' },
        { to: '/seller', label: '賣家中心' },
    ];
    if (user?.isAdmin) {
        navItems.push({ to: '/admin', label: '管理員後台' });
    }

    const isItemActive = (item: NavItem) => {
        if (item.end) {
            return location.pathname === item.to || location.pathname.startsWith('/products/');
        }
        return location.pathname.startsWith(item.to);
    };

    return (
        <>
            <header className="site-header">
                <div className="header-inner">
                    <Link to="/" className="brand">
                        <motion.span
                            className="brand-mark"
                            aria-hidden="true"
                            whileHover={{ rotate: 12, scale: 1.06 }}
                            transition={{ type: 'spring', stiffness: 420, damping: 20 }}
                        >
                            <svg
                                viewBox="0 0 24 24"
                                width="17"
                                height="17"
                                fill="none"
                                xmlns="http://www.w3.org/2000/svg"
                            >
                                <path
                                    d="M12 2.5L20.5 7.4V16.6L12 21.5L3.5 16.6V7.4L12 2.5Z"
                                    stroke="currentColor"
                                    strokeWidth="1.9"
                                    strokeLinejoin="round"
                                />
                                <path
                                    d="M12 12L20.5 7.4M12 12V21.5M12 12L3.5 7.4"
                                    stroke="currentColor"
                                    strokeWidth="1.7"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                />
                            </svg>
                        </motion.span>
                        <span className="brand-text">GameTrade</span>
                    </Link>

                    <nav className="main-nav" aria-label="主要導覽">
                        {navItems.map((item) => {
                            const active = isItemActive(item);
                            return (
                                <NavLink
                                    key={item.to}
                                    to={item.to}
                                    end={item.end}
                                    className={active ? 'nav-link active' : 'nav-link'}
                                >
                                    {active && (
                                        <motion.span
                                            layoutId="nav-active-pill"
                                            className="nav-active-pill"
                                            transition={{
                                                type: 'spring',
                                                stiffness: 420,
                                                damping: 32,
                                            }}
                                        />
                                    )}
                                    <span className="nav-link-label">{item.label}</span>
                                    {active && (
                                        <motion.span
                                            layoutId="nav-active-underline"
                                            className="nav-active-underline"
                                            transition={{
                                                type: 'spring',
                                                stiffness: 420,
                                                damping: 32,
                                            }}
                                        />
                                    )}
                                </NavLink>
                            );
                        })}
                    </nav>

                    <div className="header-actions">
                        <ThemeWheelToggle />

                        <motion.button
                            type="button"
                            className="cart-trigger"
                            onClick={() => setDrawerOpen(true)}
                            whileHover={{ y: -1 }}
                            whileTap={{ scale: 0.96 }}
                            aria-label="開啟選購清單"
                        >
                            <svg
                                viewBox="0 0 20 20"
                                width="15"
                                height="15"
                                fill="none"
                                aria-hidden="true"
                            >
                                <path
                                    d="M5.5 6.5H14.5L15.4 16H4.6L5.5 6.5Z"
                                    stroke="currentColor"
                                    strokeWidth="1.5"
                                    strokeLinejoin="round"
                                />
                                <path
                                    d="M7.5 6.5V5.2C7.5 3.82 8.62 2.7 10 2.7C11.38 2.7 12.5 3.82 12.5 5.2V6.5"
                                    stroke="currentColor"
                                    strokeWidth="1.5"
                                    strokeLinecap="round"
                                />
                            </svg>
                            <span>選購清單</span>
                            <motion.span
                                key={totalCount}
                                initial={{ scale: 0.72 }}
                                animate={{ scale: 1 }}
                                transition={{ type: 'spring', stiffness: 520, damping: 22 }}
                                className={
                                    totalCount > 0
                                        ? 'cart-badge has-items tabular-nums'
                                        : 'cart-badge tabular-nums'
                                }
                            >
                                {totalCount}
                            </motion.span>
                        </motion.button>

                        {user ? (
                            <div className="user-controls">
                                <NavLink
                                    to="/profile"
                                    className={({ isActive }) =>
                                        isActive
                                            ? 'user-profile-chip active'
                                            : 'user-profile-chip'
                                    }
                                    title="管理個人帳號設定"
                                >
                                    <span className="user-avatar-sm" aria-hidden="true">
                                        {getAvatarInitial(user.username)}
                                    </span>
                                    <span className="user-chip-name">{user.username}</span>
                                    {user.accountStatus === 'suspended' ? (
                                        <span className="pill pill-danger">已停權</span>
                                    ) : (
                                        roleLabel && (
                                            <span className="user-chip-role">{roleLabel}</span>
                                        )
                                    )}
                                </NavLink>
                                <button
                                    type="button"
                                    className="btn btn-ghost btn-sm"
                                    onClick={handleLogout}
                                >
                                    登出
                                </button>
                            </div>
                        ) : (
                            <Link to="/auth" className="btn btn-primary btn-sm">
                                登入／註冊
                            </Link>
                        )}
                    </div>
                </div>
            </header>

            {user?.accountStatus === 'suspended' && (
                <motion.div
                    className="suspended-banner"
                    role="alert"
                    initial={{ opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                >
                    <div className="suspended-banner-inner">
                        此帳號目前已停權：禁止建立新商品或新訂單，但仍可完成或取消既有訂單
                    </div>
                </motion.div>
            )}
        </>
    );
}
