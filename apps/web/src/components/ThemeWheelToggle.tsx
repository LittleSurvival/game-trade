import type { MouseEvent } from 'react';
import { motion } from 'framer-motion';
import { useTheme } from '../context/ThemeContext';

export function ThemeWheelToggle() {
    const { isDark, toggleTheme } = useTheme();
    const label = isDark ? '切換淺色主題' : '切換深色主題';

    const handleClick = (e: MouseEvent<HTMLButtonElement>) => {
        const rect = e.currentTarget.getBoundingClientRect();
        toggleTheme({
            x: rect.left + rect.width / 2,
            y: rect.top + rect.height / 2,
        });
    };

    return (
        <motion.button
            type="button"
            className={isDark ? 'theme-wheel-btn is-dark' : 'theme-wheel-btn is-light'}
            onClick={handleClick}
            whileHover={{ scale: 1.07 }}
            whileTap={{ scale: 0.92 }}
            transition={{ type: 'spring', stiffness: 460, damping: 24 }}
            aria-label={label}
            aria-pressed={isDark}
            title={label}
        >
            <span className="theme-wheel-sky-day" aria-hidden="true" />
            <span className="theme-wheel-sky-night" aria-hidden="true" />
            <span className="theme-wheel-ring" aria-hidden="true" />

            <motion.span
                className="theme-wheel-rotor"
                aria-hidden="true"
                initial={false}
                animate={{ rotate: isDark ? 180 : 0 }}
                transition={{ type: 'spring', stiffness: 170, damping: 18, mass: 0.9 }}
            >
                <span className="theme-wheel-pole theme-wheel-pole-sun">
                    <motion.svg
                        viewBox="0 0 24 24"
                        width="19"
                        height="19"
                        fill="none"
                        xmlns="http://www.w3.org/2000/svg"
                        animate={{ rotate: isDark ? -45 : 0, scale: isDark ? 0.75 : 1 }}
                        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
                    >
                        <circle cx="12" cy="12" r="4.4" fill="currentColor" />
                        <g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                            <line x1="12" y1="2.4" x2="12" y2="4.7" />
                            <line x1="12" y1="19.3" x2="12" y2="21.6" />
                            <line x1="2.4" y1="12" x2="4.7" y2="12" />
                            <line x1="19.3" y1="12" x2="21.6" y2="12" />
                            <line x1="5.2" y1="5.2" x2="6.85" y2="6.85" />
                            <line x1="17.15" y1="17.15" x2="18.8" y2="18.8" />
                            <line x1="18.8" y1="5.2" x2="17.15" y2="6.85" />
                            <line x1="6.85" y1="17.15" x2="5.2" y2="18.8" />
                        </g>
                    </motion.svg>
                </span>

                <span className="theme-wheel-pole theme-wheel-pole-moon">
                    <motion.svg
                        viewBox="0 0 24 24"
                        width="18"
                        height="18"
                        fill="none"
                        xmlns="http://www.w3.org/2000/svg"
                        animate={{ rotate: isDark ? 0 : 45, scale: isDark ? 1 : 0.75 }}
                        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
                    >
                        <path
                            d="M15.6 4.4C14.7 4.1 13.7 4 12.7 4.1C8.3 4.5 5 8.3 5.2 12.7C5.4 17.3 9.3 20.8 13.9 20.5C16.7 20.3 19.1 18.7 20.3 16.4C19.3 16.7 18.2 16.8 17.1 16.6C13.3 15.9 10.8 12.2 11.5 8.4C11.9 6.6 13.4 5.2 15.6 4.4Z"
                            fill="currentColor"
                        />
                        <path
                            className="moon-sparkle"
                            d="M18.2 5.2L18.7 6.5L20 7L18.7 7.5L18.2 8.8L17.7 7.5L16.4 7L17.7 6.5L18.2 5.2Z"
                            fill="currentColor"
                        />
                        <circle cx="15.4" cy="10.2" r="0.85" fill="currentColor" opacity="0.72" />
                    </motion.svg>
                </span>
            </motion.span>

            <span className="theme-wheel-horizon" aria-hidden="true" />
        </motion.button>
    );
}
