import { Moon, Sun } from '@phosphor-icons/react';
import { motion } from 'framer-motion';
import { useTheme } from '../context/ThemeContext';

export function ThemeWheelToggle() {
    const { isDark, toggleTheme } = useTheme();
    const label = isDark ? '切換淺色主題' : '切換深色主題';
    return (
        <motion.button className="icon-action" aria-label={label} title={label}
            onClick={toggleTheme}
            whileTap={{ scale: 0.9 }} animate={{ rotate: isDark ? 0 : -30 }}>
            {isDark ? <Sun size={23} /> : <Moon size={22} />}
        </motion.button>
    );
}
