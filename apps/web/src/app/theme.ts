import {
  type CSSVariablesResolver,
  createTheme,
  type MantineColorScheme,
  type MantineColorsTuple,
} from '@mantine/core';

// MantineProvider and the boot script in the locale layout must share this
// value. A mismatch is the usual cause of a flash of the wrong scheme on a
// Next.js refresh.
export const DEFAULT_COLOR_SCHEME: MantineColorScheme = 'auto';

export const MANTINE_COLOR_SCHEME_STORAGE_KEY = 'mantine-color-scheme-value';

/**
 * Inline boot script for `data-mantine-color-scheme`.
 *
 * Mantine's `ColorSchemeScript` is a client component that renders a `<script>`
 * tag. React 19 warns (and does not re-execute) when that tag is created during
 * a client render. Emitting the same script from a Server Component layout
 * keeps the pre-hydration behaviour without that warning.
 */
export const getMantineColorSchemeBootScript = (
  defaultColorScheme: MantineColorScheme = DEFAULT_COLOR_SCHEME,
): string => {
  const fallback = ['light', 'dark', 'auto'].includes(defaultColorScheme)
    ? defaultColorScheme
    : 'light';
  return `try {
  var _colorScheme = window.localStorage.getItem("${MANTINE_COLOR_SCHEME_STORAGE_KEY}");
  var colorScheme = _colorScheme === "light" || _colorScheme === "dark" || _colorScheme === "auto" ? _colorScheme : "${fallback}";
  var computedColorScheme = colorScheme !== "auto" ? colorScheme : window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  document.documentElement.setAttribute("data-mantine-color-scheme", computedColorScheme);
} catch (e) {}`;
};

// Accent — readable on both light panels and dark chrome.
const navy: MantineColorsTuple = [
  '#eef3fb',
  '#d5e0f2',
  '#aec2e3',
  '#7f9fcc',
  '#567db5',
  '#3d649c',
  '#2f5082',
  '#243f68',
  '#1b3254',
  '#12243d',
];

// Replace stock near-black dark scale with navy-tinted surfaces so body/paper/inputs match.
const dark: MantineColorsTuple = [
  '#e8ecf4',
  '#c5ccd9',
  '#9aa3b5',
  '#6b7589',
  '#4a5366',
  '#343c4f',
  '#252d40',
  '#1a2233',
  '#121929',
  '#0c111c',
];

export interface ThemeSurfaceColors {
  panelBg: { light: string; dark: string };
  pageBg: { light: string; dark: string };
  chromeBg: { light: string; dark: string };
  inputBg: { light: string; dark: string };
}

declare module '@mantine/core' {
  export interface MantineThemeOther {
    panelBg: ThemeSurfaceColors['panelBg'];
    pageBg: ThemeSurfaceColors['pageBg'];
    chromeBg: ThemeSurfaceColors['chromeBg'];
    inputBg: ThemeSurfaceColors['inputBg'];
  }
}

const controlDefaults = { size: 'lg' as const, radius: 'sm' as const };

export const theme = createTheme({
  primaryColor: 'navy',
  primaryShade: { light: 6, dark: 4 },
  colors: { navy, dark },
  // Tight corners on controls; panels use md via Paper defaults (style C).
  defaultRadius: 'sm',
  fontFamily: 'var(--font-plus-jakarta), sans-serif',
  headings: {
    fontFamily: 'var(--font-plus-jakarta), sans-serif',
    fontWeight: '600',
  },
  fontSizes: {
    md: '1.0625rem',
    lg: '1.1875rem',
  },
  shadows: {
    sm: '0 1px 2px rgba(12, 17, 28, 0.06)',
    md: '0 4px 12px rgba(12, 17, 28, 0.08)',
    lg: '0 10px 28px rgba(12, 17, 28, 0.1)',
  },
  other: {
    pageBg: { light: '#e9eef6', dark: '#0c111c' },
    panelBg: { light: '#ffffff', dark: '#1a2233' },
    chromeBg: { light: '#1b3254', dark: '#121929' },
    inputBg: { light: '#f4f7fb', dark: '#252d40' },
  },
  components: {
    Button: {
      defaultProps: { ...controlDefaults, color: 'navy' },
    },
    TextInput: {
      defaultProps: controlDefaults,
      styles: {
        input: {
          backgroundColor: 'var(--bga-input-bg)',
          borderColor: 'color-mix(in srgb, var(--mantine-color-navy-filled) 18%, transparent)',
        },
      },
    },
    Textarea: {
      defaultProps: controlDefaults,
      styles: {
        input: {
          backgroundColor: 'var(--bga-input-bg)',
          borderColor: 'color-mix(in srgb, var(--mantine-color-navy-filled) 18%, transparent)',
        },
      },
    },
    Select: { defaultProps: controlDefaults },
    Autocomplete: { defaultProps: controlDefaults },
    InputBase: {
      defaultProps: controlDefaults,
      styles: {
        input: {
          backgroundColor: 'var(--bga-input-bg)',
          borderColor: 'color-mix(in srgb, var(--mantine-color-navy-filled) 18%, transparent)',
        },
      },
    },
    Checkbox: { defaultProps: { size: 'md', radius: 'sm' } },
    Switch: { defaultProps: { size: 'md', radius: 'xl' } },
    SegmentedControl: { defaultProps: { size: 'md', radius: 'sm' } },
    NativeSelect: { defaultProps: controlDefaults },
    ActionIcon: { defaultProps: { size: 'lg', radius: 'sm', color: 'navy' } },
    NavLink: {
      defaultProps: { radius: 'sm' },
    },
    Paper: {
      defaultProps: {
        radius: 'sm',
        p: 'md',
        withBorder: false,
        shadow: 'sm',
      },
      styles: {
        root: {
          backgroundColor: 'var(--bga-panel-bg)',
        },
      },
    },
    Card: {
      defaultProps: {
        radius: 'sm',
        padding: 'md',
        withBorder: false,
        shadow: 'sm',
      },
      styles: {
        root: {
          backgroundColor: 'var(--bga-panel-bg)',
        },
      },
    },
    Alert: {
      defaultProps: { radius: 'sm' },
    },
    Fieldset: {
      defaultProps: { radius: 'sm', variant: 'filled' },
      styles: {
        root: {
          backgroundColor: 'var(--bga-panel-bg)',
          border: 'none',
        },
      },
    },
  },
});

export const cssVariablesResolver: CSSVariablesResolver = (mantineTheme) => ({
  variables: {},
  light: {
    '--mantine-color-body': mantineTheme.other.pageBg.light,
    '--bga-page-bg': mantineTheme.other.pageBg.light,
    '--bga-panel-bg': mantineTheme.other.panelBg.light,
    '--bga-chrome-bg': mantineTheme.other.chromeBg.light,
    '--bga-input-bg': mantineTheme.other.inputBg.light,
  },
  dark: {
    '--mantine-color-body': mantineTheme.other.pageBg.dark,
    '--bga-page-bg': mantineTheme.other.pageBg.dark,
    '--bga-panel-bg': mantineTheme.other.panelBg.dark,
    '--bga-chrome-bg': mantineTheme.other.chromeBg.dark,
    '--bga-input-bg': mantineTheme.other.inputBg.dark,
  },
});
