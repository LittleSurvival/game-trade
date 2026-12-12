import { GameController } from '@phosphor-icons/react';
import type { ProductSummary } from '../types';

type Item = Pick<ProductSummary, 'categoryName' | 'title'>;

// The catalog has no image field. These are illustrative category covers.
export function itemCover(item: Item) {
    switch (item.categoryName) {
        case '遊戲幣': return '/art/coins.webp';
        case '素材': return '/art/crystals.webp';
        case '裝備': return /武器|劍|刀/.test(item.title) ? '/art/relic.webp' : '/art/helm.webp';
        case '道具': return '/art/potions.webp';
        default: return '/art/chest.webp';
    }
}

export function PixelStars() {
    return (
        <svg className="pixel-stars" aria-hidden="true" viewBox="0 0 34 28" fill="#ffcf67">
            <path d="M8 6h4v6h4v2h4v4h-4v2h-4v6H8v-6H4v-2H0v-4h4v-2h4z"/>
            <path d="M24 0h3v5h5v3h-5v5h-3V8h-5V5h5z" fill="#fff3bf"/>
        </svg>
    );
}

const emblems: Record<string, React.ReactNode> = {
    MapleStory: <>
        <path fill="#ff6842" d="M9 0h2v3h2v3h2V4h2v5h3v3h-3v2h-3v2h-4v4H8v-4H5v-2H2v-2H0V9h3V4h2v2h2V3h2z"/>
        <path fill="#ffbe56" d="M9 3h2v8h2V9h2v3h-2v2H7v-2H5v-2h2v1h2z"/>
    </>,
    'Genshin Impact': <>
        <path fill="#59dedb" d="M9 0h2v4h2v2h2v2h3v1h2v2h-4v2h-2v2h-2v2h-1v3H9v-3H8v-2H6v-2H4v-2H0V9h3V8h2V6h2V4h2z"/>
        <path fill="#f0fffd" d="M9 5h2v3h2v1h2v2h-3v2h-1v2H9v-2H8v-2H5V9h3V8h1zM16 1h2v2h-2z"/>
    </>,
    'Elden Ring': <>
        <path stroke="#f5c46b" strokeWidth="1.8" fill="none" d="M10 1v18M5 2h10M4 17h12M5 7h2V5h6v2h2v6h-2v2H7v-2H5zM1 10h18"/>
        <path fill="#fff1be" d="M9 7h2v6H9z"/>
    </>,
    Valorant: <path fill="#ff586b" d="M0 2h2v2h2v2h2v2h2v2h2v2h2v2h2v3H8v-2H6v-2H4v-2H2V9H0zm18 0h2v7h-2v2h-5V8h2V6h2V4h1z"/>,
};

export function GameIcon({ name }: { name: string }) {
    if (!Object.hasOwn(emblems, name)) return <GameController size={20} aria-hidden="true" />;
    return <svg viewBox="0 0 20 20" className="game-icon" shapeRendering="crispEdges" aria-hidden="true">{emblems[name]}</svg>;
}

export function PlayerIcon({ id }: { id: number }) {
    const tone = ['#67d5bc', '#f6ab79', '#bba2fc', '#82befc'][id % 4];
    return (
        <svg className="player-icon" viewBox="0 0 16 16" fill={tone} aria-hidden="true" shapeRendering="crispEdges">
            <path d="M3 2h2v2h6V2h2v3h1v2h2v5h-2v-2h-1v3h-2v-1H5v1H3v-3H2v2H0V7h2V5h1zM5 13v2H2v-2zm6 0h3v2h-3z"/>
            <path fill="#28223f" d="M4 6h2v3H4zM10 6h2v3h-2zM7 9h2v1H7z"/>
        </svg>
    );
}
