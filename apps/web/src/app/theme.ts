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

// Vivid navy / royal blue — soft-minimal accent (not muted slate-navy).
const navy: MantineColorsTuple = [
  '#e8f1ff',
  '#d0e4ff',
  '#a8cbff',
  '#75a8ff',
  '#4586ff',
  '#2f6fff',
  '#1a56e8',
  '#1646c2',
  '#13389a',
  '#0f2b72',
];

// Neutral dark surfaces — blue stays for accents only (`navy`), not the shell.
const dark: MantineColorsTuple = [
  '#f2f2f3',
  '#d8d8da',
  '#b0b0b4',
  '#84848a',
  '#5c5c62',
  '#3f3f44',
  '#2c2c30',
  '#222226',
  '#18181b',
  '#111113',
];

export interface ThemeSurfaceColors {
  panelBg: { light: string; dark: string };
  pageBg: { light: string; dark: string };
  chromeBg: { light: string; dark: string };
  stageBg: { light: string; dark: string };
  inputBg: { light: string; dark: string };
}

declare module '@mantine/core' {
  export interface MantineThemeOther {
    panelBg: ThemeSurfaceColors['panelBg'];
    pageBg: ThemeSurfaceColors['pageBg'];
    chromeBg: ThemeSurfaceColors['chromeBg'];
    stageBg: ThemeSurfaceColors['stageBg'];
    inputBg: ThemeSurfaceColors['inputBg'];
  }

  /** Keep in sync with `createTheme({ breakpoints })` and `postcss.config.cjs`. */
  export interface MantineThemeSizesOverride {
    breakpoints: {
      xxs: string;
      xs: string;
      sm: string;
      md: string;
      lg: string;
      xl: string;
      xxl: string;
    };
  }
}

/** Mantine media queries use `em`; keep PostCSS `$mantine-breakpoint-*` identical. */
export const themeBreakpoints = {
  xxs: '23em',
  xs: '36em',
  sm: '48em',
  md: '64em',
  lg: '75em',
  xl: '88em',
  xxl: '120em',
} as const;

const controlDefaults = { size: 'lg' as const, radius: 'lg' as const };

export const theme = createTheme({
  primaryColor: 'navy',
  primaryShade: { light: 6, dark: 5 },
  colors: { navy, dark },
  defaultRadius: 'lg',
  breakpoints: themeBreakpoints,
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
    sm: '0 1px 3px rgba(15, 23, 42, 0.03)',
    md: '0 4px 18px rgba(15, 23, 42, 0.04)',
    lg: '0 10px 32px rgba(15, 23, 42, 0.05)',
  },
  other: {
    // Light: page and stage stay close so the floating card does not “punch out”.
    // Dark: near-black shell — frosted Electron overrides with translucent washes.
    pageBg: { light: '#f6f7f9', dark: '#0a0a0c' },
    panelBg: { light: '#ffffff', dark: '#141416' },
    chromeBg: { light: '#ffffff', dark: '#0c0c0e' },
    stageBg: { light: '#fbfbfc', dark: '#121214' },
    inputBg: { light: '#eef0f3', dark: '#1c1c20' },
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
    Checkbox: { defaultProps: { size: 'md', radius: 'md' } },
    Switch: { defaultProps: { size: 'md', radius: 'xl' } },
    SegmentedControl: {
      defaultProps: { size: 'md', radius: 'lg', withItemsBorders: false },
      styles: {
        root: {
          backgroundColor: 'light-dark(#e9ecef, color-mix(in srgb, #000000 18%, transparent))',
        },
        indicator: {
          /* Darker than the track — black veil, not a light grey chip. */
          backgroundColor: 'light-dark(#ffffff, color-mix(in srgb, #000000 32%, transparent))',
          boxShadow: 'light-dark(0 1px 3px rgba(15, 23, 42, 0.08), none)',
        },
      },
    },
    NativeSelect: { defaultProps: controlDefaults },
    ActionIcon: { defaultProps: { size: 'lg', radius: 'lg', color: 'navy' } },
    NavLink: {
      defaultProps: { radius: 'lg' },
    },
    Paper: {
      defaultProps: {
        radius: 'xl',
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
        radius: 'xl',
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
      defaultProps: { radius: 'xl' },
    },
    Fieldset: {
      defaultProps: { radius: 'xl', variant: 'filled' },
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
    '--bga-stage-bg': mantineTheme.other.stageBg.light,
    '--bga-input-bg': mantineTheme.other.inputBg.light,
    '--bga-overlay-bg': mantineTheme.other.pageBg.light,
    '--bga-stage-radius': '0.875rem',
    '--bga-stage-shadow': mantineTheme.shadows.md,
  },
  dark: {
    '--mantine-color-body': mantineTheme.other.pageBg.dark,
    '--bga-page-bg': mantineTheme.other.pageBg.dark,
    '--bga-panel-bg': mantineTheme.other.panelBg.dark,
    '--bga-chrome-bg': mantineTheme.other.chromeBg.dark,
    '--bga-stage-bg': mantineTheme.other.stageBg.dark,
    '--bga-input-bg': mantineTheme.other.inputBg.dark,
    '--bga-overlay-bg': mantineTheme.other.pageBg.dark,
    '--bga-stage-radius': '0.875rem',
    '--bga-stage-shadow': mantineTheme.shadows.md,
  },
});
