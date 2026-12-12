export type AccountStatus = 'active' | 'suspended';

export type ProductStatus = 'draft' | 'active' | 'inactive' | 'blocked';

export type SellerEditableStatus = 'draft' | 'active' | 'inactive';

export type OrderStatus =
    | 'pending_payment'
    | 'pending_delivery'
    | 'delivered'
    | 'completed'
    | 'cancelled';

export interface UserProfile {
    userId: number;
    username: string;
    email: string;
    accountStatus: AccountStatus;
    isAdmin: boolean;
    isSeller: boolean;
    sellerEnabledAt: string | null;
    createdAt: string;
}

export interface GameOption {
    gameId: number;
    name: string;
}

export interface AdminGame extends GameOption {
    productCount: number;
    activeProductCount: number;
}

export interface CategoryOption {
    categoryId: number;
    name: string;
}

export interface CatalogFiltersResponse {
    games: GameOption[];
    categories: CategoryOption[];
}

export interface ProductSummary {
    productId: number;
    sellerId: number;
    sellerUsername: string;
    gameId: number | null;
    gameName: string;
    categoryId: number;
    categoryName: string;
    title: string;
    description: string | null;
    price: number;
    stock: number;
    status: ProductStatus;
    createdAt: string;
}

export interface ProductDetail extends ProductSummary {
    sellerAccountStatus: AccountStatus;
    sellerRatingAvg: number | null;
    sellerRatingCount: number;
}

export interface OrderItem {
    productId: number;
    quantity: number;
    unitPrice: number;
    titleSnapshot: string;
}

export interface OrderRating {
    ratingId: number;
    score: number;
    comment: string | null;
    createdAt: string;
}

export interface OrderDetail {
    orderId: number;
    buyerId: number;
    buyerUsername: string;
    sellerId: number;
    sellerUsername: string;
    totalAmount: number;
    status: OrderStatus;
    createdAt: string;
    simulatedPaidAt: string | null;
    deliveredAt: string | null;
    completedAt: string | null;
    cancelledAt: string | null;
    cancelledBy: number | null;
    cancelReason: string | null;
    items: OrderItem[];
    rating: OrderRating | null;
}

export interface SellerRatingItem {
    ratingId: number;
    orderId: number;
    buyerUsername: string;
    score: number;
    comment: string | null;
    createdAt: string;
}

export interface SellerRatingsResponse {
    averageScore: number | null;
    totalCount: number;
    ratings: SellerRatingItem[];
}

export interface SellerProductPayload {
    gameId: number;
    categoryId: number;
    title: string;
    description: string | null;
    price: number;
    stock: number;
    status: SellerEditableStatus;
}

export interface CatalogQueryParams {
    gameId?: string;
    categoryId?: string;
    q?: string;
    minPrice?: string;
    maxPrice?: string;
}

export interface CartItem {
    productId: number;
    sellerId: number;
    sellerUsername: string;
    gameName: string;
    categoryName: string;
    title: string;
    price: number;
    stock: number;
    quantity: number;
}
