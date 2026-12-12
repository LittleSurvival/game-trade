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

export function extractErrorMessage(err: unknown): string {
    if (err instanceof Error && err.message) {
        return err.message;
    }
    return '發生未知錯誤，請稍後再試';
}
