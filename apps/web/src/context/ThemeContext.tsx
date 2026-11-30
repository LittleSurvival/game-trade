import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useState,
    type ReactNode,
} from 'react';
import { flushSync } from 'react-dom';

export type ThemeMode = 'light' | 'dark';

export interface ThemeTransitionOrigin {
    x: number;
    y: number;
}

const THEME_STORAGE_KEY = 'gametrade_theme';

interface ThemeContextValue {
    theme: ThemeMode;
    isDark: boolean;
    setTheme: (next: ThemeMode, origin?: ThemeTransitionOrigin) => void;
    toggleTheme: (origin?: ThemeTransitionOrigin) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function resolveInitialTheme(): ThemeMode {
    if (typeof document !== 'undefined') {
        const attr = document.documentElement.getAttribute('data-theme');
        if (attr === 'light' || attr === 'dark') {
            return attr;
        }
    }
    try {
        const stored = localStorage.getItem(THEME_STORAGE_KEY);
        if (stored === 'light' || stored === 'dark') {
            return stored;
        }
    } catch {
        // Ignore storage restrictions
    }
    if (typeof window !== 'undefined' && window.matchMedia) {
        return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    return 'light';
}

export function ThemeProvider({ children }: { children: ReactNode }) {
    const [theme, setThemeState] = useState<ThemeMode>(resolveInitialTheme);

    useEffect(() => {
        document.documentElement.setAttribute('data-theme', theme);
        try {
            localStorage.setItem(THEME_STORAGE_KEY, theme);
        } catch {
            // Ignore storage restrictions
        }
    }, [theme]);

    const applyThemeWithTransition = useCallback(
        (next: ThemeMode, origin?: ThemeTransitionOrigin) => {
            const root = document.documentElement;
            const prefersReduced =
                typeof window !== 'undefined' &&
                window.matchMedia('(prefers-reduced-motion: reduce)').matches;

            if (typeof document.startViewTransition === 'function' && !prefersReduced) {
                const x = origin?.x ?? window.innerWidth - 120;
                const y = origin?.y ?? 34;
                const endRadius = Math.hypot(
                    Math.max(x, window.innerWidth - x),
                    Math.max(y, window.innerHeight - y),
                );

                root.classList.add('vt-theme-wave');
                const transition = document.startViewTransition(() => {
                    root.setAttribute('data-theme', next);
                    flushSync(() => {
                        setThemeState(next);
                    });
                });

                transition.ready
                    .then(() => {
                        root.animate(
                            {
                                clipPath: [
                                    `circle(0px at ${x}px ${y}px)`,
                                    `circle(${endRadius}px at ${x}px ${y}px)`,
                                ],
                            },
                            {
                                duration: 580,
                                easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
                                pseudoElement: '::view-transition-new(root)',
                            },
                        );
                    })
                    .catch(() => {
                        // Fallback if view transition aborts
                    });

                transition.finished
                    .finally(() => {
                        root.classList.remove('vt-theme-wave');
                    })
                    .catch(() => {
                        // Ignore finished rejection
                    });
                return;
            }

            root.classList.add('theme-transitioning');
            setThemeState(next);
            window.setTimeout(() => {
                root.classList.remove('theme-transitioning');
            }, 420);
        },
        [],
    );

    const setTheme = useCallback(
        (next: ThemeMode, origin?: ThemeTransitionOrigin) => {
            applyThemeWithTransition(next, origin);
        },
        [applyThemeWithTransition],
    );

    const toggleTheme = useCallback(
        (origin?: ThemeTransitionOrigin) => {
            applyThemeWithTransition(theme === 'dark' ? 'light' : 'dark', origin);
        },
        [theme, applyThemeWithTransition],
    );

    const value = useMemo<ThemeContextValue>(
        () => ({
            theme,
            isDark: theme === 'dark',
            setTheme,
            toggleTheme,
        }),
        [theme, setTheme, toggleTheme],
    );

    return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
    const ctx = useContext(ThemeContext);
    if (!ctx) {
        throw new Error('useTheme must be used within ThemeProvider');
    }
    return ctx;
}
