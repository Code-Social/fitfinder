import React, { createContext, useCallback, useContext, useEffect, useRef, useState, ReactNode } from 'react';

type Theme = 'light' | 'dark';

interface ThemeContextType {
  theme: Theme;
  toggleTheme: () => void;
  setTheme: (theme: Theme) => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

const STORAGE_KEY = 'theme';

const isTheme = (value: string | null): value is Theme =>
  value === 'light' || value === 'dark';

// Storage can throw in private browsing, with site data blocked, in some
// embedded web views, or when the quota is full. A failure here must never
// stop the app from rendering, so every access goes through these helpers.
const readStoredTheme = (): Theme | null => {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    return isTheme(saved) ? saved : null;
  } catch {
    return null;
  }
};

const storeTheme = (theme: Theme) => {
  try {
    window.localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // The in-memory theme still changes. Only persistence is lost, and a
    // later successful write (or the next visit) picks the choice up again.
  }
};

const getSystemTheme = (): Theme => {
  if (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)')?.matches
  ) {
    return 'dark';
  }
  return 'light';
};

export const useTheme = () => {
  const context = useContext(ThemeContext);
  if (context === undefined) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
};

interface ThemeProviderProps {
  children: ReactNode;
}

export const ThemeProvider: React.FC<ThemeProviderProps> = ({ children }) => {
  const [theme, setThemeState] = useState<Theme>(() => {
    const savedTheme = readStoredTheme();
    if (savedTheme) {
      return savedTheme;
    }
    return getSystemTheme();
  });

  // True only when the theme came from a saved preference or from an explicit
  // action in this session. While it stays false the provider follows the
  // operating system, and those system values are never written to storage.
  // Keeping this in a ref lets the media listener read the latest value
  // without being re-registered on every theme change.
  const hasUserPreferenceRef = useRef<boolean>(readStoredTheme() !== null);

  const applyTheme = useCallback((nextTheme: Theme) => {
    setThemeState(nextTheme);
    document.documentElement.setAttribute('data-theme', nextTheme);
  }, []);

  const setTheme = useCallback(
    (newTheme: Theme) => {
      hasUserPreferenceRef.current = true;
      storeTheme(newTheme);
      applyTheme(newTheme);
    },
    [applyTheme]
  );

  const toggleTheme = useCallback(() => {
    setThemeState((currentTheme) => {
      const nextTheme: Theme = currentTheme === 'light' ? 'dark' : 'light';
      hasUserPreferenceRef.current = true;
      storeTheme(nextTheme);
      document.documentElement.setAttribute('data-theme', nextTheme);
      return nextTheme;
    });
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    if (!mediaQuery) {
      return;
    }

    const handleChange = (event: MediaQueryListEvent) => {
      if (!hasUserPreferenceRef.current) {
        // Intentionally bypass setTheme: saving here would turn a system
        // value into a stored preference and stop all later system changes.
        applyTheme(event.matches ? 'dark' : 'light');
      }
    };

    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', handleChange);
      return () => mediaQuery.removeEventListener('change', handleChange);
    }

    if (typeof mediaQuery.addListener === 'function') {
      mediaQuery.addListener(handleChange);
      return () => mediaQuery.removeListener(handleChange);
    }

    return undefined;
  }, [applyTheme]);

  const value = {
    theme,
    toggleTheme,
    setTheme,
  };

  return (
    <ThemeContext.Provider value={value}>
      {children}
    </ThemeContext.Provider>
  );
};
