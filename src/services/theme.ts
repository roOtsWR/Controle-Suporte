import { useEffect, useState } from 'react';

export type ThemeMode = 'day' | 'night';

const THEME_STORAGE_KEY = 'antares_theme_mode';

export function loadThemeMode(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    return saved === 'night' ? 'night' : 'day';
  } catch {
    return 'day';
  }
}

export function applyThemeMode(mode: ThemeMode): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, mode);
  } catch {
    // ignore storage quota / private mode
  }
  if (typeof document !== 'undefined') {
    document.documentElement.classList.toggle('dark', mode === 'night');
  }
}

export function useThemeMode(): [ThemeMode, () => void, (next: ThemeMode) => void] {
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => loadThemeMode());

  useEffect(() => {
    applyThemeMode(themeMode);
  }, [themeMode]);

  const toggleThemeMode = () => {
    setThemeMode((prev) => (prev === 'day' ? 'night' : 'day'));
  };

  return [themeMode, toggleThemeMode, setThemeMode];
}
