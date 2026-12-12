import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, PencilSimple, Plus, Trash } from '@phosphor-icons/react';
import { api } from '../api';
import { GameIcon } from '../components/GameArt';
import type { AdminGame } from '../types';
import { extractErrorMessage } from '../utils/format';
import './game-management.css';

type GameAction = { type: 'create' } | { type: 'rename' | 'delete'; game: AdminGame };

export function GameManagement() {
    const [games, setGames] = useState<AdminGame[]>();
    const [query, setQuery] = useState('');
    const [action, setAction] = useState<GameAction | null>(null);
    const [notice, setNotice] = useState('');
    const [error, setError] = useState('');
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        const controller = new AbortController();
        setError('');
        api.getAdminGames(controller.signal)
            .then(data => { if (!controller.signal.aborted) setGames(data.games); })
            .catch(err => { if (!controller.signal.aborted) setError(extractErrorMessage(err)); });
        return () => controller.abort();
    }, [attempt]);

    const filter = query.trim().toLowerCase();
    const visible = games?.filter(game => game.name.toLowerCase().includes(filter));

    const save = async (target: GameAction, name: string) => {
        if (target.type === 'create') {
            const { game } = await api.createAdminGame(name);
            setGames(prev => [...(prev ?? []), { ...game, productCount: 0, activeProductCount: 0 }]);
            setNotice(`已新增「${game.name}」，賣家現在可以選擇這款遊戲。`);
            setQuery('');
        } else if (target.type === 'rename') {
            const { game } = await api.renameAdminGame(target.game.gameId, name);
            setGames(prev => prev?.map(row => row.gameId === game.gameId ? { ...row, ...game } : row));
            setNotice(`已將「${target.game.name}」改名為「${game.name}」。`);
            if (!game.name.toLowerCase().includes(filter)) setQuery('');
        } else {
            await api.deleteAdminGame(target.game.gameId);
            setGames(prev => prev?.filter(row => row.gameId !== target.game.gameId));
            setNotice(`已刪除「${target.game.name}」。`);
        }
        setAction(null);
    };

    return (
        <section className="card game-panel" aria-labelledby="games-heading">
            <div className="card-header-row">
                <div>
                    <div className="kicker">市集設定</div>
                    <h2 id="games-heading" className="card-heading">管理遊戲</h2>
                    <p className="muted-sm">名稱會同步顯示在市集與賣家上架表單。只有未關聯任何商品的遊戲可以刪除。</p>
                </div>
                <div className="inline-search">
                    <input type="search" className="text-input compact-input" value={query}
                        onChange={e => setQuery(e.target.value)} placeholder="搜尋遊戲名稱" aria-label="搜尋遊戲名稱" />
                    <button className="btn btn-primary btn-sm" disabled={!games}
                        onClick={() => setAction({ type: 'create' })}>
                        <Plus size={16} weight="bold" /> 新增遊戲
                    </button>
                </div>
            </div>
            {notice && <div className="alert alert-success" role="status">{notice}</div>}
            {error ? (
                <div className="alert alert-error" role="alert">
                    {error} <button className="link-btn" onClick={() => setAttempt(n => n + 1)}>重新載入</button>
                </div>
            ) : !visible ? (
                <div className="loading-state" role="status">載入遊戲中…</div>
            ) : !visible.length ? (
                <div className="empty-box" role="status">
                    {filter ? <>找不到符合的遊戲。<button className="link-btn" onClick={() => setQuery('')}>清除搜尋</button></>
                        : '目前沒有遊戲，請先新增遊戲。'}
                </div>
            ) : (
                <div className="table-wrap">
                    <table className="data-table">
                        <thead>
                            <tr><th>遊戲名稱</th><th>販售中</th><th>全部商品</th><th>操作</th></tr>
                        </thead>
                        <tbody>
                            {visible.map(game => (
                                <tr key={game.gameId}>
                                    <td data-label="遊戲名稱">
                                        <Link className="game-preview" title="在市集查看" to={`/?game=${game.gameId}`}>
                                            <GameIcon name={game.name} /> {game.name}<ArrowUpRight size={15} />
                                        </Link>
                                    </td>
                                    <td data-label="販售中">
                                        <span className={game.activeProductCount ? 'pill pill-ok' : 'pill'}>
                                            {game.activeProductCount} 件
                                        </span>
                                    </td>
                                    <td data-label="全部商品">{game.productCount} 件</td>
                                    <td data-label="操作">
                                        <div className="game-actions">
                                            <button className="btn btn-secondary btn-xs" aria-label={`編輯 ${game.name}`}
                                                onClick={() => setAction({ type: 'rename', game })}>
                                                <PencilSimple size={15} /> 編輯
                                            </button>
                                            <button className="btn btn-danger-outline btn-xs" aria-label={`刪除 ${game.name}`}
                                                disabled={game.productCount > 0}
                                                title={game.productCount ? '仍有關聯商品，包含草稿和已下架商品' : undefined}
                                                onClick={() => setAction({ type: 'delete', game })}>
                                                <Trash size={15} /> 刪除
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
            {action && <GameDialog action={action} onSave={save} onCancel={() => setAction(null)} />}
        </section>
    );
}

function GameDialog({ action, onSave, onCancel }: {
    action: GameAction;
    onSave: (action: GameAction, name: string) => Promise<void>;
    onCancel: () => void;
}) {
    const dialog = useRef<HTMLDialogElement>(null);
    const [name, setName] = useState(action.type === 'create' ? '' : action.game.name);
    const [error, setError] = useState('');
    const [saving, setSaving] = useState(false);
    const deleting = action.type === 'delete';
    const title = deleting ? '刪除遊戲' : action.type === 'create' ? '新增遊戲' : '編輯遊戲';
    const unchanged = action.type === 'rename' && action.game.name === name.trim();
    const tooLong = Array.from(name.trim()).length > 100;

    useEffect(() => {
        const element = dialog.current!;
        element.showModal();
        element.querySelector('input')?.select();
        return () => element.close();
    }, []);

    const submit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (saving || unchanged || !name.trim() || tooLong) return;
        setSaving(true);
        setError('');
        try {
            await onSave(action, name.trim());
        } catch (err) {
            setError(extractErrorMessage(err));
            setSaving(false);
        }
    };

    return (
        <dialog ref={dialog} className="modal-card game-dialog" aria-labelledby="game-dialog-title"
            onCancel={event => { event.preventDefault(); if (!saving) onCancel(); }}>
            <h3 id="game-dialog-title" className="modal-title">{title}</h3>
            <form className="form-stack" onSubmit={submit}>
                {deleting ? (
                    <p className="muted-sm">確定要從市集與賣家上架選單中刪除「{name}」嗎？此操作無法復原。</p>
                ) : (
                    <label className="form-field">
                        <span className="field-label">遊戲名稱</span>
                        <input className="text-input" value={name} required disabled={saving}
                            placeholder="請輸入遊戲名稱" aria-describedby="game-name-help"
                            onChange={e => { setName(e.target.value); setError(''); }} />
                        <span id="game-name-help" className={tooLong ? 'danger-text' : 'muted-xs'}>
                            {tooLong ? '名稱不可超過 100 個字。' : '最多 100 個字，名稱不可重複。'}
                        </span>
                    </label>
                )}
                {error && <div role="alert" className="alert alert-error">{error}</div>}
                <div className="modal-actions">
                    <button type="button" disabled={saving} className="btn btn-secondary" onClick={onCancel}>取消</button>
                    <button type="submit" disabled={saving || !name.trim() || tooLong || unchanged}
                        className={deleting ? 'btn btn-danger' : 'btn btn-primary'}>
                        {saving ? '處理中…' : deleting ? '確認刪除' : action.type === 'create' ? '確認新增' : '儲存變更'}
                    </button>
                </div>
            </form>
        </dialog>
    );
}
