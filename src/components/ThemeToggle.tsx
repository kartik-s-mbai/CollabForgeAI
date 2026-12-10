import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../contexts/ThemeContext';

interface ThemeToggleProps {
  compact?: boolean;
  className?: string;
}

export function ThemeToggle({ compact = false, className = '' }: ThemeToggleProps) {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === 'dark';

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
      title={isDark ? 'Switch to Light Mode (Classroom / Daylight)' : 'Switch to Dark Mode'}
      className={`inline-flex items-center justify-center gap-1.5 border border-[var(--cf-border)] bg-[var(--cf-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--cf-text-secondary)] hover:border-[var(--cf-gold)] hover:text-[var(--cf-text)] transition-colors whitespace-nowrap ${className}`}
    >
      {isDark ? (
        <Sun className="h-3.5 w-3.5 text-[var(--cf-gold-text)]" />
      ) : (
        <Moon className="h-3.5 w-3.5 text-[var(--cf-gold-text)]" />
      )}
      {!compact && <span>{isDark ? 'Light Mode' : 'Dark Mode'}</span>}
    </button>
  );
}
