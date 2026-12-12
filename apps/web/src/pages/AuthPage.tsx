import { useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { extractErrorMessage } from '../utils/format';

interface DemoAccount {
    username: string;
    roleLabel: string;
    note: string;
}

const DEMO_ACCOUNTS: DemoAccount[] = [
    {
        username: 'Buyer01',
        roleLabel: '一般買家',
        note: '可瀏覽、下單、模擬付款與評價',
    },
    {
        username: 'Player01',
        roleLabel: '活躍賣家',
        note: '已啟用賣家資格，可管理商品與交付訂單',
    },
    {
        username: 'Admin01',
        roleLabel: '平台管理員',
        note: '可管理會員、遊戲與商品，並檢視訂單',
    },
    {
        username: 'Suspended1',
        roleLabel: '停權帳號',
        note: '禁止新建商品與訂單，仍可處理既有訂單',
    },
];

export function AuthPage() {
    const { user, login, register } = useAuth();
    const navigate = useNavigate();
    const { state } = useLocation();

    const [mode, setMode] = useState<'login' | 'register'>('login');
    const [identifier, setIdentifier] = useState('');
    const [username, setUsername] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');

    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [demoHint, setDemoHint] = useState<string | null>(null);

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();
        setError(null);
        setDemoHint(null);
        setSubmitting(true);

        try {
            if (mode === 'login') {
                await login(identifier.trim(), password);
            } else {
                await register(username.trim(), email.trim(), password);
            }
            const target = state?.returnTo;
            if (typeof target === 'string' && /^\/(products\/\d+|orders|seller|profile|admin\?tab=(users|games|products|orders))$/.test(target)) {
                navigate(target, { replace: true, state: { marketSearch: state?.marketSearch } });
            } else {
                navigate('/', { replace: true });
            }
        } catch (err) {
            setError(extractErrorMessage(err));
        } finally {
            setSubmitting(false);
        }
    };

    const handleQuickFill = (account: DemoAccount) => {
        setMode('login');
        setIdentifier(account.username);
        setPassword('password123');
        setError(null);
        setDemoHint(`已填入測試帳號 ${account.username}（${account.roleLabel}），點擊登入即可進入。`);
    };

    return (
        <div className="page-container auth-page">
            <div className="auth-layout">
                <div className="card auth-card">
                    <img className="auth-mark" src="/favicon.svg" width="44" alt="" />
                    <h1 className="page-title">
                        {mode === 'login' ? '登入 GameTrade' : '註冊新帳號'}
                    </h1>
                    <p className="page-subtitle">
                        {mode === 'login'
                            ? '使用帳號名稱或 Email 登入，開始購買或管理商品。'
                            : '建立一般會員帳號，之後可隨時一鍵啟用賣家資格。'}
                    </p>

                    {user && (
                        <div className="alert alert-muted">
                            您目前已登入為 <strong>{user.username}</strong>。
                        </div>
                    )}

                    <div className="tab-strip">
                        <button
                            type="button"
                            className={mode === 'login' ? 'tab-btn active' : 'tab-btn'}
                            onClick={() => {
                                setMode('login');
                                setError(null);
                            }}
                        >
                            登入
                        </button>
                        <button
                            type="button"
                            className={mode === 'register' ? 'tab-btn active' : 'tab-btn'}
                            onClick={() => {
                                setMode('register');
                                setError(null);
                                setDemoHint(null);
                            }}
                        >
                            註冊
                        </button>
                    </div>

                    {error && <div role="alert" className="alert alert-error">{error}</div>}
                    {demoHint && <div className="alert alert-success">{demoHint}</div>}

                    <form className="form-stack" onSubmit={handleSubmit}>
                        {mode === 'login' ? (
                            <div className="form-field">
                                <label htmlFor="auth-identifier" className="field-label">
                                    帳號名稱或 Email
                                </label>
                                <input
                                    id="auth-identifier"
                                    type="text"
                                    required
                                    className="text-input"
                                    placeholder="輸入帳號或電子郵件" autoComplete="username"
                                    value={identifier}
                                    onChange={(e) => setIdentifier(e.target.value)}
                                />
                            </div>
                        ) : (
                            <>
                                <div className="form-field">
                                    <label htmlFor="auth-username" className="field-label">
                                        帳號名稱
                                    </label>
                                    <input
                                        id="auth-username" autoComplete="username"
                                        type="text"
                                        required
                                        minLength={3}
                                        maxLength={30}
                                        className="text-input"
                                        placeholder="請輸入 3–30 字元帳號名稱"
                                        value={username}
                                        onChange={(e) => setUsername(e.target.value)}
                                    />
                                </div>
                                <div className="form-field">
                                    <label htmlFor="auth-email" className="field-label">
                                        電子郵件
                                    </label>
                                    <input
                                        id="auth-email" autoComplete="email"
                                        type="email"
                                        required
                                        className="text-input"
                                        placeholder="name@example.com"
                                        value={email}
                                        onChange={(e) => setEmail(e.target.value)}
                                    />
                                </div>
                            </>
                        )}

                        <div className="form-field">
                            <label htmlFor="auth-password" className="field-label">
                                密碼
                            </label>
                            <input
                                id="auth-password"
                                autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                                type="password"
                                required
                                minLength={6}
                                className="text-input"
                                placeholder="請輸入密碼（至少 6 碼）"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                            />
                        </div>

                        <button
                            type="submit"
                            className="btn btn-primary btn-block"
                            disabled={submitting}
                        >
                            {submitting
                                ? '處理中...'
                                : mode === 'login'
                                    ? '登入帳號'
                                    : '建立帳號'}
                        </button>
                    </form>
                </div>

                {import.meta.env.DEV ? (
                    <aside className="card demo-card">
                        <div className="kicker">DEMO QUICK FILL</div>
                        <h2 className="card-heading">測試帳號快速填入</h2>
                        <p className="muted-sm">
                            點擊以下預設測試帳號即可自動填入登入表單（統一密碼：
                            <code>password123</code>）。
                        </p>

                        <div className="demo-account-list">
                            {DEMO_ACCOUNTS.map((acc) => (
                                <button
                                    key={acc.username}
                                    type="button"
                                    className="demo-account-btn"
                                    onClick={() => handleQuickFill(acc)}
                                >
                                    <div className="demo-account-top">
                                        <strong>{acc.username}</strong>
                                        <span className="pill">{acc.roleLabel}</span>
                                    </div>
                                    <div className="demo-account-note">{acc.note}</div>
                                </button>
                            ))}
                        </div>
                    </aside>
                ) : (
                    <aside className="auth-art">
                        <h2>交易前，先了解流程</h2>
                        <ol>
                            <li>同一位賣家的商品可合併下單。</li>
                            <li>訂單採模擬付款，不會實際扣款。</li>
                            <li>由賣家在平台外交付，收到後再確認完成並評價。</li>
                        </ol>
                    </aside>
                )}
            </div>
        </div>
    );
}
