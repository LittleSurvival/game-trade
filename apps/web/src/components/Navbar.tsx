import { motion } from 'framer-motion';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { ShoppingCartSimple, UserCircle, SignOut } from '@phosphor-icons/react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { PlayerIcon } from './GameArt';
import { ThemeWheelToggle } from './ThemeWheelToggle';

export function Navbar() {
    const { user, logout } = useAuth();
    const { totalCount, setDrawerOpen } = useCart();
    const navigate = useNavigate();
    const { pathname } = useLocation();

    const links = [
        { to: '/', label: '商品市集' },
        { to: '/orders', label: '我的訂單' },
        { to: '/seller', label: '賣家中心' },
    ];
    if (user?.isAdmin) links.push({ to: '/admin', label: '管理後台' });

    return (
        <>
            <header className="site-header">
                <div className="header-inner">
                    <Link to="/" className="brand">
                        <img src="/favicon.svg" alt="" width="36" height="33" />
                        <span>Game<span>Trade</span></span>
                    </Link>
                    <nav className="main-nav" aria-label="主要導覽">
                        {links.map(({ to, label }) => {
                            const active = pathname === to || (to === '/' && pathname.startsWith('/products/'));
                            return (
                                <Link to={to} key={to} className="nav-link" aria-current={active ? 'page' : undefined}>
                                    {label}
                                    {active && <motion.span layoutId="nav-line" className="nav-line" />}
                                </Link>
                            );
                        })}
                    </nav>
                    <div className="header-actions">
                        <ThemeWheelToggle />
                        <button type="button" className="icon-action cart-trigger" onClick={() => setDrawerOpen(true)}
                            aria-label={`開啟選購清單，${totalCount} 件`} title="選購清單">
                            <ShoppingCartSimple size={24} />
                            {totalCount > 0 && <span className="cart-badge">{totalCount}</span>}
                        </button>
                        <span className="header-divider" />
                        {user ? (
                            <>
                                <NavLink to="/profile" className="account-link" aria-label={user.username + ' 的個人資料'}
                                    title={user.username + ' · ' + (user.isAdmin ? '管理員' : user.isSeller ? '賣家' : '買家')}>
                                    <PlayerIcon id={user.userId} /><span className="user-chip-name">{user.username}</span>
                                </NavLink>
                                <button className="icon-action" aria-label="登出" title="登出" onClick={async () => {
                                    await logout();
                                    navigate('/');
                                }}><SignOut size={21} /></button>
                            </>
                        ) : (
                            <Link to="/auth" className="btn btn-primary auth-link">
                                <UserCircle size={20} />登入 / 註冊
                            </Link>
                        )}
                    </div>
                </div>
            </header>
            {user?.accountStatus === 'suspended' && (
                <div className="suspended-banner" role="alert">
                    <div className="suspended-banner-inner">
                        帳號已停權，無法新增商品或訂單。你仍可完成或取消既有訂單。
                    </div>
                </div>
            )}
        </>
    );
}
