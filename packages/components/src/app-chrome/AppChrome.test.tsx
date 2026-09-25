import en from '@bga-web-i18n/locales/en/common.json';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, userEvent } from '../test-utils';
import { AppChrome } from './AppChrome';
import { SIDEBAR_COLLAPSED_KEY } from './sidebar-prefs';

const push = vi.fn();

vi.mock('next/navigation', () => ({
  usePathname: () => '/en/check-rule',
  useRouter: () => ({ push, replace: vi.fn() }),
}));

const mockMatchMedia = (desktop: boolean): void => {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => {
      const isMinMd = query.includes('min-width');
      return {
        matches: desktop ? isMinMd : false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      };
    }),
  });
};

describe('AppChrome', () => {
  beforeEach(() => {
    push.mockClear();
    window.localStorage.clear();
  });

  it('shows the sidebar on desktop and collapses to icons', async () => {
    mockMatchMedia(true);
    render(
      <AppChrome>
        <p>Content</p>
      </AppChrome>,
      'en',
    );

    expect(screen.getByRole('navigation', { name: en.appNav.label })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: en.appNav.learn })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: en.appNav.checkRule })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: en.appChrome.collapseNav }));
    expect(window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY)).toBe('1');
    expect(screen.getByRole('button', { name: en.appChrome.expandNav })).toBeInTheDocument();
  });

  it('opens learn when the desktop nav item is used', async () => {
    mockMatchMedia(true);
    render(
      <AppChrome>
        <p>Content</p>
      </AppChrome>,
      'en',
    );

    await userEvent.click(screen.getByRole('link', { name: en.appNav.learn }));
    expect(push).toHaveBeenCalledWith('/en/learn');
  });

  it('shows bottom tabs on a narrow viewport', async () => {
    mockMatchMedia(false);
    render(
      <AppChrome>
        <p>Content</p>
      </AppChrome>,
      'en',
    );

    expect(screen.getByRole('navigation', { name: en.appNav.label })).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: en.appChrome.collapseNav }),
    ).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: en.appNav.addGame }));
    expect(push).toHaveBeenCalledWith('/en/add-game');
  });

  it('keeps the same glyph and fills it when the route is active', () => {
    mockMatchMedia(true);
    render(
      <AppChrome>
        <p>Content</p>
      </AppChrome>,
      'en',
    );
    const active = screen.getByRole('link', { name: en.appNav.checkRule });
    expect(active).toHaveAttribute('data-active', 'true');
    const svg = active.querySelector('svg');
    expect(svg).not.toBeNull();
    expect(svg?.getAttribute('fill')).toBe('currentColor');
  });

  it('renders main content inside the floating stage', () => {
    mockMatchMedia(true);
    render(
      <AppChrome>
        <p>stage-child</p>
      </AppChrome>,
      'en',
    );
    expect(screen.getByText('stage-child').closest('[data-bga-stage]')).not.toBeNull();
  });
});
