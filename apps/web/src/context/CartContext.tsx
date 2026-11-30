import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useState,
    type ReactNode,
} from 'react';
import type { CartItem, ProductSummary } from '../types';
import { useAuth } from './AuthContext';

export interface AddItemResult {
    status: 'added' | 'conflict';
}

interface CartContextValue {
    items: CartItem[];
    sellerId: number | null;
    sellerUsername: string | null;
    totalCount: number;
    totalAmount: number;
    drawerOpen: boolean;
    conflictItem: CartItem | null;
    setDrawerOpen: (open: boolean) => void;
    addItem: (product: ProductSummary, quantity: number) => AddItemResult;
    resolveConflictReplace: () => void;
    resolveConflictKeep: () => void;
    updateQuantity: (productId: number, quantity: number) => void;
    removeItem: (productId: number) => void;
    clearCart: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
    const { user } = useAuth();
    const [items, setItems] = useState<CartItem[]>([]);
    const [drawerOpen, setDrawerOpen] = useState<boolean>(false);
    const [conflictItem, setConflictItem] = useState<CartItem | null>(null);

    // Clear temporary cart when switching or logging out user
    useEffect(() => {
        setItems([]);
        setConflictItem(null);
    }, [user?.userId]);

    const sellerId = items.length > 0 ? items[0].sellerId : null;
    const sellerUsername = items.length > 0 ? items[0].sellerUsername : null;

    const addItem = useCallback(
        (product: ProductSummary, quantity: number): AddItemResult => {
            const safeQty = Math.max(1, Math.min(quantity, product.stock));
            const nextItem: CartItem = {
                productId: product.productId,
                sellerId: product.sellerId,
                sellerUsername: product.sellerUsername,
                gameName: product.gameName,
                categoryName: product.categoryName,
                title: product.title,
                price: product.price,
                stock: product.stock,
                quantity: safeQty,
            };

            if (items.length > 0 && items[0].sellerId !== product.sellerId) {
                setConflictItem(nextItem);
                return { status: 'conflict' };
            }

            setItems((prev) => {
                const existing = prev.find((it) => it.productId === product.productId);
                if (existing) {
                    return prev.map((it) =>
                        it.productId === product.productId
                            ? {
                                ...it,
                                stock: product.stock,
                                price: product.price,
                                quantity: Math.min(product.stock, it.quantity + safeQty),
                            }
                            : it,
                    );
                }
                return [...prev, nextItem];
            });
            return { status: 'added' };
        },
        [items],
    );

    const resolveConflictReplace = useCallback(() => {
        if (!conflictItem) {
            return;
        }
        setItems([conflictItem]);
        setConflictItem(null);
        setDrawerOpen(true);
    }, [conflictItem]);

    const resolveConflictKeep = useCallback(() => {
        setConflictItem(null);
    }, []);

    const updateQuantity = useCallback((productId: number, quantity: number) => {
        setItems((prev) => {
            if (quantity <= 0) {
                return prev.filter((it) => it.productId !== productId);
            }
            return prev.map((it) =>
                it.productId === productId
                    ? { ...it, quantity: Math.min(it.stock, Math.max(1, quantity)) }
                    : it,
            );
        });
    }, []);

    const removeItem = useCallback((productId: number) => {
        setItems((prev) => prev.filter((it) => it.productId !== productId));
    }, []);

    const clearCart = useCallback(() => {
        setItems([]);
        setConflictItem(null);
    }, []);

    const totalCount = useMemo(
        () => items.reduce((sum, item) => sum + item.quantity, 0),
        [items],
    );

    const totalAmount = useMemo(
        () => items.reduce((sum, item) => sum + item.price * item.quantity, 0),
        [items],
    );

    const value = useMemo<CartContextValue>(
        () => ({
            items,
            sellerId,
            sellerUsername,
            totalCount,
            totalAmount,
            drawerOpen,
            conflictItem,
            setDrawerOpen,
            addItem,
            resolveConflictReplace,
            resolveConflictKeep,
            updateQuantity,
            removeItem,
            clearCart,
        }),
        [
            items,
            sellerId,
            sellerUsername,
            totalCount,
            totalAmount,
            drawerOpen,
            conflictItem,
            addItem,
            resolveConflictReplace,
            resolveConflictKeep,
            updateQuantity,
            removeItem,
            clearCart,
        ],
    );

    return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
    const ctx = useContext(CartContext);
    if (!ctx) {
        throw new Error('useCart must be used within CartProvider');
    }
    return ctx;
}
