import { PlayerIcon } from '../components/GameArt';
import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import {
    ACCOUNT_STATUS_LABELS,
    extractErrorMessage,
    formatDateTime,
} from '../utils/format';

export function ProfilePage() {
    const { user, loading: authLoading, updateProfile, enableSeller } = useAuth();

    const [username, setUsername] = useState('');
    const [email, setEmail] = useState('');
    const [savingProfile, setSavingProfile] = useState(false);
    const [profileError, setProfileError] = useState<string | null>(null);
    const [profileNotice, setProfileNotice] = useState<string | null>(null);

    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [savingPassword, setSavingPassword] = useState(false);
    const [passwordError, setPasswordError] = useState<string | null>(null);
    const [passwordNotice, setPasswordNotice] = useState<string | null>(null);

    const [enablingSeller, setEnablingSeller] = useState(false);
    const [sellerError, setSellerError] = useState<string | null>(null);
    const [sellerNotice, setSellerNotice] = useState<string | null>(null);

    useEffect(() => {
        if (user) {
            setUsername(user.username);
            setEmail(user.email);
        }
    }, [user]);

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
                    <h2>請先登入以管理個人資料</h2>
                    <p className="muted-sm">
                        登入後可查看帳號身分、更新基本資料與變更登入密碼。
                    </p>
                    <Link to="/auth" state={{ returnTo: '/profile' }} className="btn btn-primary">
                        前往登入／註冊
                    </Link>
                </div>
            </div>
        );
    }

    const trimmedUsername = username.trim();
    const trimmedEmail = email.trim();
    const hasProfileChanged =
        trimmedUsername !== user.username || trimmedEmail !== user.email;

    const handleEnableSeller = async () => {
        setEnablingSeller(true);
        setSellerError(null);
        setSellerNotice(null);
        try {
            await enableSeller();
            setSellerNotice('已成功啟用賣家資格！您現在可以前往賣家中心上架商品。');
        } catch (err) {
            setSellerError(extractErrorMessage(err));
        } finally {
            setEnablingSeller(false);
        }
    };

    const handleProfileSubmit = async (e: FormEvent) => {
        e.preventDefault();
        setProfileError(null);
        setProfileNotice(null);

        if (trimmedUsername.length < 3 || trimmedUsername.length > 30) {
            setProfileError('帳號名稱長度需介於 3 至 30 字元之間。');
            return;
        }
        if (!trimmedEmail || !trimmedEmail.includes('@')) {
            setProfileError('請輸入有效的電子郵件地址。');
            return;
        }

        setSavingProfile(true);
        try {
            await updateProfile(trimmedUsername, trimmedEmail);
            setProfileNotice('個人基本資料已更新。');
        } catch (err) {
            setProfileError(extractErrorMessage(err));
        } finally {
            setSavingProfile(false);
        }
    };

    const handlePasswordSubmit = async (e: FormEvent) => {
        e.preventDefault();
        setPasswordError(null);
        setPasswordNotice(null);

        if (!currentPassword) {
            setPasswordError('請輸入目前使用的密碼。');
            return;
        }
        if (newPassword.length < 6) {
            setPasswordError('新密碼長度至少需 6 個字元。');
            return;
        }
        if (newPassword !== confirmPassword) {
            setPasswordError('新密碼與確認新密碼不一致，請重新確認。');
            return;
        }
        if (newPassword === currentPassword) {
            setPasswordError('新密碼不可與目前密碼相同。');
            return;
        }

        setSavingPassword(true);
        try {
            await api.changePassword({
                currentPassword,
                newPassword,
            });
            setCurrentPassword('');
            setNewPassword('');
            setConfirmPassword('');
            setPasswordNotice('密碼已成功變更，下次登入請使用新密碼。');
        } catch (err) {
            setPasswordError(extractErrorMessage(err));
        } finally {
            setSavingPassword(false);
        }
    };

    return (
        <div className="page-container">
            <section className="hero-head">
                <div className="kicker">ACCOUNT SETTINGS</div>
                <h1 className="page-title">帳號與個人資料</h1>
                <p className="page-subtitle">
                    管理您的個人檔案、帳號安全設定與賣家資格狀態
                </p>
            </section>

            <section className="card profile-hero-card">
                <div className="profile-hero-main">
                    <div className="profile-avatar-lg" aria-hidden="true">
                        <PlayerIcon id={user.userId} />
                    </div>
                    <div className="profile-identity">
                        <div className="profile-name-row">
                            <h2 className="profile-username">{user.username}</h2>
                            <span className="profile-uid tabular-nums">#{user.userId}</span>
                            <span
                                className={
                                    user.accountStatus === 'suspended'
                                        ? 'pill pill-danger'
                                        : 'pill pill-ok'
                                }
                            >
                                {ACCOUNT_STATUS_LABELS[user.accountStatus]}
                            </span>
                        </div>
                        <p className="profile-email">{user.email}</p>
                        <div className="role-pills">
                            <span className="pill">買家</span>
                            {user.isSeller && <span className="pill pill-accent">賣家</span>}
                            {user.isAdmin && <span className="pill pill-dark">管理員</span>}
                        </div>
                    </div>

                    {!user.isSeller && user.accountStatus === 'active' && (
                        <div className="profile-hero-cta">
                            <button
                                type="button"
                                className="btn btn-primary"
                                disabled={enablingSeller}
                                onClick={() => void handleEnableSeller()}
                            >
                                {enablingSeller ? '啟用中...' : '啟用賣家資格'}
                            </button>
                        </div>
                    )}
                </div>

                {sellerError && <div className="alert alert-error">{sellerError}</div>}
                {sellerNotice && (
                    <div className="alert alert-success">
                        <span>{sellerNotice}</span>
                        <Link to="/seller" className="inline-link">
                            前往賣家中心
                        </Link>
                    </div>
                )}

                <div className="profile-meta-strip">
                    <div className="profile-meta-item">
                        <span className="profile-meta-label">加入日期</span>
                        <span className="profile-meta-value tabular-nums">
                            {formatDateTime(user.createdAt)}
                        </span>
                    </div>
                    <div className="profile-meta-item">
                        <span className="profile-meta-label">賣家資格啟用時間</span>
                        <span className="profile-meta-value tabular-nums">
                            {user.isSeller && user.sellerEnabledAt
                                ? formatDateTime(user.sellerEnabledAt)
                                : '尚未啟用'}
                        </span>
                    </div>
                    <div className="profile-meta-item">
                        <span className="profile-meta-label">快捷前往</span>
                        <div className="profile-quick-links">
                            <Link to="/orders" className="inline-link">
                                我的訂單
                            </Link>
                            {user.isSeller && (
                                <Link to="/seller" className="inline-link">
                                    賣家中心
                                </Link>
                            )}
                            {user.isAdmin && (
                                <Link to="/admin" className="inline-link">
                                    管理員後台
                                </Link>
                            )}
                        </div>
                    </div>
                </div>
            </section>

            <div className="profile-grid">
                <section className="card profile-section-card">
                    <div className="kicker">PROFILE INFORMATION</div>
                    <h2 className="card-heading">基本資料設定</h2>
                    <p className="muted-sm">
                        修改後將立即同步至您的帳號顯示名稱與通知信箱。
                    </p>

                    {profileError && <div className="alert alert-error">{profileError}</div>}
                    {profileNotice && <div className="alert alert-success">{profileNotice}</div>}

                    <form className="form-stack profile-form" onSubmit={handleProfileSubmit}>
                        <div className="form-field">
                            <label htmlFor="profile-username" className="field-label">
                                帳號名稱
                            </label>
                            <input
                                id="profile-username"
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
                            <label htmlFor="profile-email" className="field-label">
                                電子郵件
                            </label>
                            <input
                                id="profile-email"
                                type="email"
                                required
                                className="text-input"
                                placeholder="name@example.com"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                            />
                        </div>

                        <div className="form-actions">
                            <button
                                type="submit"
                                className="btn btn-primary"
                                disabled={savingProfile || !hasProfileChanged}
                            >
                                {savingProfile ? '儲存中...' : '儲存基本資料'}
                            </button>
                        </div>
                    </form>
                </section>

                <section className="card profile-section-card">
                    <div className="kicker">SECURITY &amp; PASSWORD</div>
                    <h2 className="card-heading">安全與密碼變更</h2>
                    <p className="muted-sm">
                        建議定期更新密碼，新密碼長度需至少 6 個字元。
                    </p>

                    {passwordError && <div className="alert alert-error">{passwordError}</div>}
                    {passwordNotice && <div className="alert alert-success">{passwordNotice}</div>}

                    <form className="form-stack profile-form" onSubmit={handlePasswordSubmit}>
                        <div className="form-field">
                            <label htmlFor="profile-current-pw" className="field-label">
                                目前密碼
                            </label>
                            <input
                                id="profile-current-pw"
                                type="password"
                                required
                                autoComplete="current-password"
                                className="text-input"
                                placeholder="請輸入目前密碼"
                                value={currentPassword}
                                onChange={(e) => setCurrentPassword(e.target.value)}
                            />
                        </div>

                        <div className="form-field">
                            <label htmlFor="profile-new-pw" className="field-label">
                                新密碼
                            </label>
                            <input
                                id="profile-new-pw"
                                type="password"
                                required
                                minLength={6}
                                autoComplete="new-password"
                                className="text-input"
                                placeholder="請輸入至少 6 碼新密碼"
                                value={newPassword}
                                onChange={(e) => setNewPassword(e.target.value)}
                            />
                        </div>

                        <div className="form-field">
                            <label htmlFor="profile-confirm-pw" className="field-label">
                                確認新密碼
                            </label>
                            <input
                                id="profile-confirm-pw"
                                type="password"
                                required
                                minLength={6}
                                autoComplete="new-password"
                                className="text-input"
                                placeholder="請再次輸入新密碼"
                                value={confirmPassword}
                                onChange={(e) => setConfirmPassword(e.target.value)}
                            />
                        </div>

                        <div className="form-actions">
                            <button
                                type="submit"
                                className="btn btn-primary"
                                disabled={savingPassword}
                            >
                                {savingPassword ? '更新密碼中...' : '更新密碼'}
                            </button>
                        </div>
                    </form>
                </section>
            </div>
        </div>
    );
}
