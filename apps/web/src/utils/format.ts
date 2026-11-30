import type { CSSProperties } from 'react';
import type { AccountStatus, OrderStatus, ProductStatus } from '../types';

export function formatCurrency(amount: number): string {
    return `NT$ ${Number(amount).toLocaleString('zh-TW')}`;
}

export function formatDateTime(value: string | null): string {
    if (!value) {
        return '—';
    }
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
        return value;
    }
    return new Intl.DateTimeFormat('zh-TW', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
    }).format(date);
}

export const PRODUCT_STATUS_LABELS: Record<ProductStatus, string> = {
    draft: '草稿',
    active: '販售中',
    inactive: '已下架',
    blocked: '管理員強制下架',
};

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
    pending_payment: '待付款',
    pending_delivery: '待交付',
    delivered: '已交付',
    completed: '已完成',
    cancelled: '已取消',
};

export const ACCOUNT_STATUS_LABELS: Record<AccountStatus, string> = {
    active: '正常',
    suspended: '已停權',
};

interface GameArtTheme {
    gradient: string;
    glow: string;
    accentText: string;
    code: string;
}

const NAMED_GAME_THEMES: Array<{ keywords: string[]; theme: GameArtTheme }> = [
    {
        keywords: ['maple', '楓之谷'],
        theme: {
            gradient: 'linear-gradient(135deg, #432412 0%, #8a4318 52%, #b76724 100%)',
            glow: 'rgba(251, 191, 36, 0.34)',
            accentText: 'rgba(255, 245, 230, 0.92)',
            code: 'MS',
        },
    },
    {
        keywords: ['genshin', '原神'],
        theme: {
            gradient: 'linear-gradient(135deg, #162447 0%, #243b6b 52%, #2c5282 100%)',
            glow: 'rgba(125, 211, 252, 0.34)',
            accentText: 'rgba(232, 244, 255, 0.94)',
            code: 'GI',
        },
    },
    {
        keywords: ['elden', '艾爾登', '法環'],
        theme: {
            gradient: 'linear-gradient(135deg, #1c1917 0%, #3a3022 55%, #5c492d 100%)',
            glow: 'rgba(217, 179, 108, 0.32)',
            accentText: 'rgba(248, 238, 214, 0.92)',
            code: 'ER',
        },
    },
    {
        keywords: ['valorant', '特戰'],
        theme: {
            gradient: 'linear-gradient(135deg, #1e1b29 0%, #4a1c2d 54%, #7c2438 100%)',
            glow: 'rgba(251, 113, 133, 0.3)',
            accentText: 'rgba(255, 236, 240, 0.92)',
            code: 'VL',
        },
    },
    {
        keywords: ['league', 'lol', '英雄聯盟'],
        theme: {
            gradient: 'linear-gradient(135deg, #12213d 0%, #1c355e 52%, #274c77 100%)',
            glow: 'rgba(226, 194, 117, 0.3)',
            accentText: 'rgba(241, 245, 255, 0.94)',
            code: 'LL',
        },
    },
    {
        keywords: ['honkai', '崩壞', '星穹'],
        theme: {
            gradient: 'linear-gradient(135deg, #1b1838 0%, #312a63 54%, #483d8b 100%)',
            glow: 'rgba(165, 180, 252, 0.35)',
            accentText: 'rgba(238, 242, 255, 0.94)',
            code: 'SR',
        },
    },
    {
        keywords: ['diablo', '暗黑'],
        theme: {
            gradient: 'linear-gradient(135deg, #1a1518 0%, #44181e 56%, #682027 100%)',
            glow: 'rgba(248, 113, 113, 0.28)',
            accentText: 'rgba(254, 235, 235, 0.92)',
            code: 'DB',
        },
    },
    {
        keywords: ['warcraft', '魔獸'],
        theme: {
            gradient: 'linear-gradient(135deg, #12282b 0%, #1d4449 54%, #285e61 100%)',
            glow: 'rgba(94, 234, 212, 0.28)',
            accentText: 'rgba(230, 252, 249, 0.92)',
            code: 'WC',
        },
    },
    {
        keywords: ['minecraft', '當個創世神'],
        theme: {
            gradient: 'linear-gradient(135deg, #182b20 0%, #264834 54%, #356347 100%)',
            glow: 'rgba(134, 239, 172, 0.28)',
            accentText: 'rgba(236, 253, 243, 0.92)',
            code: 'MC',
        },
    },
    {
        keywords: ['final fantasy', 'ff14', '最終幻想'],
        theme: {
            gradient: 'linear-gradient(135deg, #19223c 0%, #2b3860 54%, #3e4d7a 100%)',
            glow: 'rgba(199, 210, 254, 0.32)',
            accentText: 'rgba(239, 243, 255, 0.94)',
            code: 'FF',
        },
    },
];

const FALLBACK_ART_THEMES: GameArtTheme[] = [
    {
        gradient: 'linear-gradient(135deg, #1b2238 0%, #2c385c 54%, #3c4b7a 100%)',
        glow: 'rgba(129, 140, 248, 0.3)',
        accentText: 'rgba(238, 242, 255, 0.94)',
        code: 'GT',
    },
    {
        gradient: 'linear-gradient(135deg, #182a2c 0%, #244246 54%, #315a5f 100%)',
        glow: 'rgba(94, 234, 212, 0.28)',
        accentText: 'rgba(236, 253, 249, 0.94)',
        code: 'GT',
    },
    {
        gradient: 'linear-gradient(135deg, #271e38 0%, #3d2f58 54%, #524075 100%)',
        glow: 'rgba(196, 181, 253, 0.3)',
        accentText: 'rgba(245, 243, 255, 0.94)',
        code: 'GT',
    },
    {
        gradient: 'linear-gradient(135deg, #2b221e 0%, #48362e 54%, #664c40 100%)',
        glow: 'rgba(253, 186, 116, 0.28)',
        accentText: 'rgba(255, 247, 237, 0.94)',
        code: 'GT',
    },
    {
        gradient: 'linear-gradient(135deg, #1d2633 0%, #2f3e52 54%, #425670 100%)',
        glow: 'rgba(147, 197, 253, 0.28)',
        accentText: 'rgba(239, 246, 255, 0.94)',
        code: 'GT',
    },
    {
        gradient: 'linear-gradient(135deg, #291c2a 0%, #462c47 54%, #613d62 100%)',
        glow: 'rgba(240, 171, 252, 0.26)',
        accentText: 'rgba(253, 244, 255, 0.94)',
        code: 'GT',
    },
];

function hashString(input: string): number {
    let hash = 0;
    for (let i = 0; i < input.length; i += 1) {
        hash = (hash * 31 + input.charCodeAt(i)) | 0;
    }
    return Math.abs(hash);
}

export function getProductArtStyle(
    productId: number,
    gameName?: string,
): CSSProperties & { '--art-glow'?: string } {
    const normalized = (gameName ?? '').trim().toLowerCase();
    if (normalized) {
        const matched = NAMED_GAME_THEMES.find((entry) =>
            entry.keywords.some((kw) => normalized.includes(kw)),
        );
        if (matched) {
            return {
                backgroundImage: matched.theme.gradient,
                color: matched.theme.accentText,
                '--art-glow': matched.theme.glow,
            };
        }
    }

    const seed = normalized ? hashString(normalized) : Math.abs(productId);
    const theme = FALLBACK_ART_THEMES[seed % FALLBACK_ART_THEMES.length];
    return {
        backgroundImage: theme.gradient,
        color: theme.accentText,
        '--art-glow': theme.glow,
    };
}

export function getProductMonogram(gameName: string, title: string): string {
    const source = (gameName || title || 'G').trim();
    const words = source.split(/\s+/).filter(Boolean);
    if (words.length >= 2 && /^[A-Za-z0-9]/.test(words[0]) && /^[A-Za-z0-9]/.test(words[1])) {
        return `${words[0][0]}${words[1][0]}`.toUpperCase();
    }
    const asciiMatch = source.match(/[A-Za-z0-9]{1,2}/);
    if (asciiMatch) {
        return asciiMatch[0].toUpperCase();
    }
    return source.slice(0, 1);
}

export function getAvatarInitial(name: string): string {
    const trimmed = name.trim();
    if (!trimmed) {
        return 'U';
    }
    return trimmed.slice(0, 1).toUpperCase();
}

export function extractErrorMessage(err: unknown): string {
    if (err instanceof Error && err.message) {
        return err.message;
    }
    return '發生未知錯誤，請稍後再試';
}
