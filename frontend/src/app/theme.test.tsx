import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from './ThemeProvider';
import { ThemeToggle } from './ThemeToggle';
import { useTheme } from './theme-context';

describe('theme preference', () => {
  let change: ((event: { matches: boolean }) => void) | undefined;
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal(
      'matchMedia',
      vi.fn().mockReturnValue({
        matches: false,
        addEventListener: (_: string, handler: typeof change) => {
          change = handler;
        },
        removeEventListener: vi.fn(),
      }),
    );
  });
  afterEach(() => {
    localStorage.clear();
    change = undefined;
  });

  it('follows the system and persists a manual choice', () => {
    render(
      <ThemeProvider>
        <ThemeToggle />
      </ThemeProvider>,
    );
    expect(document.documentElement.dataset.theme).toBe('light');
    act(() => change?.({ matches: true }));
    expect(document.documentElement.dataset.theme).toBe('dark');
    fireEvent.click(screen.getByRole('button', { name: 'Activar modo claro' }));
    expect(localStorage.getItem('petcare_theme')).toBe('light');
    act(() => change?.({ matches: true }));
    expect(document.documentElement.dataset.theme).toBe('light');
  });

  it('updates preference when another tab changes storage', () => {
    render(
      <ThemeProvider>
        <ThemeToggle />
      </ThemeProvider>,
    );
    localStorage.setItem('petcare_theme', 'dark');
    fireEvent(window, new StorageEvent('storage', { key: 'petcare_theme' }));
    expect(document.documentElement.dataset.theme).toBe('dark');
  });

  it('requires the provider when consuming the theme', () => {
    function Consumer() {
      useTheme();
      return null;
    }
    expect(() => render(<Consumer />)).toThrow();
  });
});
