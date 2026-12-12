import type {
    AccountStatus,
    AdminGame,
    CatalogFiltersResponse,
    CatalogQueryParams,
    GameOption,
    OrderDetail,
    OrderRating,
    OrderStatus,
    ProductDetail,
    ProductStatus,
    ProductSummary,
    SellerEditableStatus,
    SellerProductPayload,
    SellerRatingsResponse,
    UserProfile,
} from './types';

const TOKEN_STORAGE_KEY = 'gametrade_token';

const RAW_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '').trim();
const API_BASE_URL = RAW_BASE_URL.endsWith('/')
    ? RAW_BASE_URL.slice(0, -1)
    : RAW_BASE_URL;

export class ApiError extends Error {
    public readonly status: number;

    constructor(message: string, status: number) {
        super(message);
        this.name = 'ApiError';
        this.status = status;
    }
}

export function getStoredToken(): string | null {
    try {
        return localStorage.getItem(TOKEN_STORAGE_KEY);
    } catch {
        return null;
    }
}

export function setStoredToken(token: string | null): void {
    try {
        if (token) {
            localStorage.setItem(TOKEN_STORAGE_KEY, token);
        } else {
            localStorage.removeItem(TOKEN_STORAGE_KEY);
        }
    } catch {
        // Ignore storage quota or privacy-mode errors
    }
}

function buildUrl(path: string, params?: Record<string, string | undefined>): string {
    const query = new URLSearchParams();
    if (params) {
        for (const [key, value] of Object.entries(params)) {
            if (value !== undefined && value !== '') {
                query.set(key, value);
            }
        }
    }
    const qs = query.toString();
    const fullPath = qs ? `${path}?${qs}` : path;
    return `${API_BASE_URL}${fullPath}`;
}

type WakingListener = (waking: boolean) => void;

const wakingListeners = new Set<WakingListener>();
let wakingState = false;
let slowRequestsCount = 0;

function emitWakingState(next: boolean): void {
    if (wakingState === next) {
        return;
    }
    wakingState = next;
    for (const listener of wakingListeners) {
        listener(wakingState);
    }
}

export function subscribeWakingState(listener: WakingListener): () => void {
    wakingListeners.add(listener);
    listener(wakingState);
    return () => {
        wakingListeners.delete(listener);
    };
}

function sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

function isColdStartStatus(status: number): boolean {
    return status === 502 || status === 503 || status === 504;
}

async function request<T>(
    path: string,
    options: {
        method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
        body?: unknown;
        params?: Record<string, string | undefined>;
        signal?: AbortSignal;
    } = {},
): Promise<T> {
    const { method = 'GET', body, params, signal } = options;
    const headers: Record<string, string> = {};
    const token = getStoredToken();

    if (token) {
        headers['Authorization'] = `Bearer ${token}`;
    }
    if (body !== undefined) {
        headers['Content-Type'] = 'application/json';
    }

    const url = buildUrl(path, params);
    const maxRetries = method === 'GET' ? 3 : 0;
    const retryDelaysMs = [2000, 4000, 6000];

    let markedSlow = false;
    const slowTimer = setTimeout(() => {
        markedSlow = true;
        slowRequestsCount += 1;
        emitWakingState(true);
    }, 3000);

    try {
        for (let attempt = 0; attempt <= maxRetries; attempt++) {
            let response: Response;
            try {
                response = await fetch(url, {
                    method,
                    signal,
                    headers,
                    body: body !== undefined ? JSON.stringify(body) : undefined,
                });
            } catch {
                signal?.throwIfAborted();
                if (attempt < maxRetries) {
                    if (!markedSlow) {
                        markedSlow = true;
                        slowRequestsCount += 1;
                        emitWakingState(true);
                    }
                    await sleep(retryDelaysMs[attempt] ?? 4000);
                    continue;
                }
                throw new ApiError('無法連線至伺服器，請稍後再試或確認後端服務狀態', 0);
            }

            if (isColdStartStatus(response.status) && attempt < maxRetries) {
                if (!markedSlow) {
                    markedSlow = true;
                    slowRequestsCount += 1;
                    emitWakingState(true);
                }
                await sleep(retryDelaysMs[attempt] ?? 4000);
                continue;
            }

            let payload: unknown = null;
            const contentType = response.headers.get('content-type') ?? '';
            if (contentType.includes('application/json')) {
                try {
                    payload = await response.json();
                } catch {
                    payload = null;
                }
            }

            if (!response.ok) {
                const message =
                    payload &&
                    typeof payload === 'object' &&
                    'error' in payload &&
                    typeof (payload as { error: unknown }).error === 'string'
                        ? (payload as { error: string }).error
                        : `請求失敗（HTTP ${response.status}）`;
                throw new ApiError(message, response.status);
            }

            return payload as T;
        }

        throw new ApiError('伺服器喚醒逾時，請重新整理頁面再試', 503);
    } finally {
        clearTimeout(slowTimer);
        if (markedSlow) {
            slowRequestsCount = Math.max(0, slowRequestsCount - 1);
            if (slowRequestsCount === 0) {
                emitWakingState(false);
            }
        }
    }
}

export const api = {
    // Health / Warm-up
    health() {
        return request<{ status: string }>('/api/health');
    },

    // Auth
    register(payload: { username: string; email: string; password: string }) {
        return request<{ token: string; user: UserProfile }>('/api/auth/register', {
            method: 'POST',
            body: payload,
        });
    },

    login(payload: { identifier: string; password: string }) {
        return request<{ token: string; user: UserProfile }>('/api/auth/login', {
            method: 'POST',
            body: payload,
        });
    },

    logout() {
        return request<{ ok: true }>('/api/auth/logout', {
            method: 'POST',
        });
    },

    me() {
        return request<{ user: UserProfile }>('/api/auth/me');
    },

    enableSeller() {
        return request<{ user: UserProfile }>('/api/account/enable-seller', {
            method: 'POST',
        });
    },

    updateProfile(payload: { username: string; email: string }) {
        return request<{ user: UserProfile }>('/api/account/profile', {
            method: 'PUT',
            body: payload,
        });
    },

    async changePassword(payload: { currentPassword: string; newPassword: string }) {
        const res = await request<{ ok: true; token?: string }>('/api/account/password', {
            method: 'PUT',
            body: payload,
        });
        if (res.token) {
            setStoredToken(res.token);
        }
        return res;
    },

    // Catalog
    getCatalogFilters() {
        return request<CatalogFiltersResponse>('/api/catalog/filters');
    },

    getCatalogProducts(params: CatalogQueryParams, signal?: AbortSignal) {
        return request<{ products: ProductSummary[] }>('/api/catalog/products', {
            signal,
            params: {
                gameId: params.gameId,
                categoryId: params.categoryId,
                q: params.q,
                minPrice: params.minPrice,
                maxPrice: params.maxPrice,
            },
        });
    },

    getCatalogProduct(productId: number) {
        return request<{ product: ProductDetail }>(`/api/catalog/products/${productId}`);
    },

    // Seller
    getSellerProducts() {
        return request<{ products: ProductSummary[] }>('/api/seller/products');
    },

    createSellerProduct(payload: SellerProductPayload) {
        return request<{ product: ProductSummary }>('/api/seller/products', {
            method: 'POST',
            body: payload,
        });
    },

    updateSellerProduct(productId: number, payload: SellerProductPayload) {
        return request<{ product: ProductSummary }>(`/api/seller/products/${productId}`, {
            method: 'PUT',
            body: payload,
        });
    },

    updateSellerProductStatus(productId: number, status: SellerEditableStatus) {
        return request<{ product: ProductSummary }>(`/api/seller/products/${productId}/status`, {
            method: 'PATCH',
            body: { status },
        });
    },

    getSellerRatings() {
        return request<SellerRatingsResponse>('/api/seller/ratings');
    },

    // Orders
    createOrder(items: Array<{ productId: number; quantity: number }>) {
        return request<{ order: OrderDetail }>('/api/orders', {
            method: 'POST',
            body: { items },
        });
    },

    getOrders(role: 'buyer' | 'seller') {
        return request<{ orders: OrderDetail[] }>('/api/orders', {
            params: { role },
        });
    },

    getOrder(orderId: number) {
        return request<{ order: OrderDetail }>(`/api/orders/${orderId}`);
    },

    payOrder(orderId: number) {
        return request<{ order: OrderDetail }>(`/api/orders/${orderId}/pay`, {
            method: 'POST',
        });
    },

    deliverOrder(orderId: number) {
        return request<{ order: OrderDetail }>(`/api/orders/${orderId}/deliver`, {
            method: 'POST',
        });
    },

    completeOrder(orderId: number) {
        return request<{ order: OrderDetail }>(`/api/orders/${orderId}/complete`, {
            method: 'POST',
        });
    },

    cancelOrder(orderId: number, reason: string) {
        return request<{ order: OrderDetail }>(`/api/orders/${orderId}/cancel`, {
            method: 'POST',
            body: { reason },
        });
    },

    rateOrder(orderId: number, score: number, comment: string) {
        return request<{ rating: OrderRating }>(`/api/orders/${orderId}/rating`, {
            method: 'POST',
            body: { score, comment },
        });
    },

    // Admin
    getAdminGames(signal?: AbortSignal) {
        return request<{ games: AdminGame[] }>('/api/admin/games', { signal });
    },

    createAdminGame(name: string) {
        return request<{ game: GameOption }>('/api/admin/games', { method: 'POST', body: { name } });
    },

    renameAdminGame(gameId: number, name: string) {
        return request<{ game: GameOption }>(`/api/admin/games/${gameId}`, {
            method: 'PATCH', body: { name },
        });
    },

    deleteAdminGame(gameId: number) {
        return request<{ ok: boolean }>(`/api/admin/games/${gameId}`, { method: 'DELETE' });
    },

    forceDeleteAdminGame({ gameId, name, productCount, activeProductCount }: AdminGame) {
        return request<{ ok: boolean }>(`/api/admin/games/${gameId}/force-delete`, {
            method: 'POST',
            body: { name, productCount, activeProductCount },
        });
    },

    getAdminUsers(q?: string) {
        return request<{ users: UserProfile[] }>('/api/admin/users', {
            params: { q },
        });
    },

    updateAdminUserStatus(userId: number, accountStatus: AccountStatus) {
        return request<{ user: UserProfile }>(`/api/admin/users/${userId}/status`, {
            method: 'PATCH',
            body: { accountStatus },
        });
    },

    getAdminProducts(params?: { status?: ProductStatus | ''; q?: string }) {
        return request<{ products: ProductSummary[] }>('/api/admin/products', {
            params: {
                status: params?.status || undefined,
                q: params?.q,
            },
        });
    },

    blockAdminProduct(productId: number) {
        return request<{ product: ProductSummary }>(`/api/admin/products/${productId}/block`, {
            method: 'POST',
        });
    },

    getAdminOrders(status?: OrderStatus | '') {
        return request<{ orders: OrderDetail[] }>('/api/admin/orders', {
            params: {
                status: status || undefined,
            },
        });
    },
};
