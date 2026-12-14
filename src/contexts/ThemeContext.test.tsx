import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { ThemeProvider, useTheme } from './ThemeContext';

const Probe = () => {
  const { theme, toggleTheme, setTheme } = useTheme();
  return (
    <div>
      <span data-testid="theme-value">{theme}</span>
      <button onClick={toggleTheme}>toggle theme</button>
      <button onClick={() => setTheme('light')}>set light</button>
    </div>
  );
};

type MediaListener = (event: { matches: boolean }) => void;

const installMatchMedia = (initialMatches: boolean) => {
  let matches = initialMatches;
  const listeners: MediaListener[] = [];
  const mediaQuery = {
    get matches() {
      return matches;
    },
    media: '(prefers-color-scheme: dark)',
    onchange: null,
    addEventListener: jest.fn((_event: string, listener: MediaListener) => {
      listeners.push(listener);
    }),
    removeEventListener: jest.fn((_event: string, listener: MediaListener) => {
      const index = listeners.indexOf(listener);
      if (index >= 0) listeners.splice(index, 1);
    }),
    addListener: jest.fn((listener: MediaListener) => {
      listeners.push(listener);
    }),
    removeListener: jest.fn((listener: MediaListener) => {
      const index = listeners.indexOf(listener);
      if (index >= 0) listeners.splice(index, 1);
    }),
    dispatchEvent: jest.fn(() => true),
  };
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: jest.fn(() => mediaQuery),
  });
  const triggerSystemChange = (nextMatches: boolean) => {
    matches = nextMatches;
    act(() => {
      [...listeners].forEach((listener) => listener({ matches: nextMatches }));
    });
  };
  return { triggerSystemChange };
};

const renderProbe = () =>
  render(
    <ThemeProvider>
      <Probe />
    </ThemeProvider>
  );

describe('ThemeProvider storage and system preference handling', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
  });

  afterEach(() => {
    jest.restoreAllMocks();
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
  });

  test('renders with the system fallback when reading storage throws', () => {
    installMatchMedia(false);
    jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError: storage is not available');
    });

    renderProbe();

    expect(screen.getByTestId('theme-value')).toHaveTextContent('light');
    expect(screen.getByRole('button', { name: /toggle theme/i })).toBeInTheDocument();
  });

  test('still changes the theme when writing storage throws', () => {
    installMatchMedia(false);
    jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError: storage is full');
    });

    renderProbe();
    fireEvent.click(screen.getByRole('button', { name: /toggle theme/i }));

    expect(screen.getByTestId('theme-value')).toHaveTextContent('dark');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
  });

  test('keeps following system changes while the user has not chosen a theme', () => {
    const { triggerSystemChange } = installMatchMedia(false);

    renderProbe();
    expect(screen.getByTestId('theme-value')).toHaveTextContent('light');

    triggerSystemChange(true);
    expect(screen.getByTestId('theme-value')).toHaveTextContent('dark');
    expect(localStorage.getItem('theme')).toBeNull();

    triggerSystemChange(false);
    expect(screen.getByTestId('theme-value')).toHaveTextContent('light');
    expect(localStorage.getItem('theme')).toBeNull();
  });

  test('stops following system changes after the user picks a theme', () => {
    const { triggerSystemChange } = installMatchMedia(false);

    renderProbe();
    fireEvent.click(screen.getByRole('button', { name: /toggle theme/i }));
    expect(screen.getByTestId('theme-value')).toHaveTextContent('dark');
    expect(localStorage.getItem('theme')).toBe('dark');

    triggerSystemChange(false);
    expect(screen.getByTestId('theme-value')).toHaveTextContent('dark');
  });

  test('uses a saved preference instead of the system preference on load', () => {
    installMatchMedia(false);
    localStorage.setItem('theme', 'dark');

    renderProbe();

    expect(screen.getByTestId('theme-value')).toHaveTextContent('dark');
  });

  test('ignores an invalid saved value and falls back to the system preference', () => {
    installMatchMedia(true);
    localStorage.setItem('theme', 'sepia');

    renderProbe();

    expect(screen.getByTestId('theme-value')).toHaveTextContent('dark');
  });
});
