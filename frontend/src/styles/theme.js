// QuantumNeuronalView Terminal — TradingView-grade tokens
// Mood: TradingView density × Neural Tree intelligence (no AI purple glow)

const commonTheme = {
  fonts: {
    family: {
      primary: "'Inter', 'Segoe UI', system-ui, sans-serif",
      mono: "'JetBrains Mono', 'IBM Plex Mono', ui-monospace, monospace",
    },
    size: {
      xs: '10px',
      sm: '11px',
      base: '12px',
      lg: '13px',
      xl: '15px',
      '2xl': '18px',
      '3xl': '22px',
      '4xl': '28px',
    },
    weight: {
      light: 300,
      normal: 400,
      medium: 500,
      semibold: 600,
      bold: 700,
    },
  },

  spacing: {
    xs: '2px',
    sm: '4px',
    md: '8px',
    lg: '12px',
    xl: '16px',
    '2xl': '24px',
    '3xl': '32px',
  },

  radius: {
    sm: '2px',
    md: '4px',
    lg: '6px',
    xl: '8px',
    full: '9999px',
  },

  shadows: {
    sm: 'none',
    md: '0 1px 0 rgba(0,0,0,0.35)',
    lg: '0 4px 12px rgba(0,0,0,0.35)',
    xl: '0 8px 24px rgba(0,0,0,0.45)',
    glow: 'none',
  },

  transitions: {
    fast: '120ms ease',
    base: '160ms ease',
    slow: '220ms ease',
  },

  layout: {
    topbar: '44px',
    statusline: '22px',
    sidebar: '196px',
    sidebarCollapsed: '48px',
  },
};

export const darkTheme = {
  ...commonTheme,
  colors: {
    // Bullish/bearish: buy=#26A69A green, sell=#EF5350 red (never inverted)
    primary: '#2962FF',
    primaryDark: '#1E53E5',
    primaryLight: '#5B8CFF',
    secondary: '#26A69A',
    secondaryDark: '#1E8A80',
    success: '#26A69A',
    danger: '#EF5350',
    warning: '#FF9800',
    info: '#2962FF',
    background: '#0B0E11',
    surface: '#131722',
    surfaceLight: '#1E222D',
    border: '#2A2E39',
    text: '#D1D4DC',
    textSecondary: '#C0C3CE',
    textMuted: '#A1A4B0',
    panelHeader: '#1A1E29',
    chartGrid: '#1E222D',
    buy: '#26A69A',
    sell: '#EF5350',
    gradientUp: 'none',
    gradientDown: 'none',
    gradientPrimary: 'none',
  },
};

export const lightTheme = {
  ...commonTheme,
  colors: {
    primary: '#2962FF',
    primaryDark: '#1E53E5',
    primaryLight: '#5B8CFF',
    secondary: '#26A69A',
    secondaryDark: '#1E8A80',
    success: '#26A69A',
    danger: '#EF5350',
    warning: '#FF9800',
    info: '#2962FF',
    background: '#F0F3FA',
    surface: '#FFFFFF',
    surfaceLight: '#F8F9FD',
    border: '#E0E3EB',
    text: '#131722',
    textSecondary: '#5A5D68',
    textMuted: '#6A6D78',
    panelHeader: '#F8F9FD',
    chartGrid: '#E0E3EB',
    buy: '#26A69A',
    sell: '#EF5350',
    gradientUp: 'none',
    gradientDown: 'none',
    gradientPrimary: 'none',
  },
};

export const theme = darkTheme;

export const getTheme = (isDark = true) => (isDark ? darkTheme : lightTheme);

export const GlobalStyles = `
  :root {
    --background: ${darkTheme.colors.background};
    --surface: ${darkTheme.colors.surface};
    --surface-light: ${darkTheme.colors.surfaceLight};
    --border: ${darkTheme.colors.border};
    --text: ${darkTheme.colors.text};
    --text-secondary: ${darkTheme.colors.textSecondary};
    --text-muted: ${darkTheme.colors.textMuted};
    --primary: ${darkTheme.colors.primary};
    --primary-light: ${darkTheme.colors.primaryLight};
    --secondary: ${darkTheme.colors.secondary};
    --success: ${darkTheme.colors.success};
    --danger: ${darkTheme.colors.danger};
    --warning: ${darkTheme.colors.warning};
    --info: ${darkTheme.colors.info};
    --panel-header: ${darkTheme.colors.panelHeader};
    --buy: ${darkTheme.colors.buy};
    --sell: ${darkTheme.colors.sell};
    --font-family-primary: ${commonTheme.fonts.family.primary};
    --font-family-mono: ${commonTheme.fonts.family.mono};
    --radius-sm: ${commonTheme.radius.sm};
    --topbar-h: ${commonTheme.layout.topbar};
    --statusline-h: ${commonTheme.layout.statusline};
    --sidebar-w: ${commonTheme.layout.sidebar};
    --sidebar-collapsed-w: ${commonTheme.layout.sidebarCollapsed};
  }

  * {
    margin: 0;
    padding: 0;
    box-sizing: border-box;
  }

  body {
    font-family: var(--font-family-primary);
    font-size: 12px;
    line-height: 1.35;
    background-color: var(--background);
    color: var(--text);
    overflow: hidden;
    -webkit-font-smoothing: antialiased;
    text-rendering: optimizeLegibility;
  }

  button, input, select, textarea {
    font-family: inherit;
  }

  button {
    -webkit-tap-highlight-color: transparent;
  }

  /* Keyboard users get a visible ring; mouse users never see it. */
  :focus { outline: none; }
  :focus-visible {
    outline: 2px solid color-mix(in srgb, var(--primary) 70%, transparent);
    outline-offset: 1px;
    border-radius: 3px;
  }

  h1, h2, h3, h4 {
    font-weight: 700;
    letter-spacing: -0.2px;
  }

  @media (prefers-reduced-motion: reduce) {
    *, *::before, *::after {
      animation-duration: 0.001ms !important;
      animation-iteration-count: 1 !important;
      transition-duration: 0.001ms !important;
    }
  }

  ::-webkit-scrollbar {
    width: 6px;
    height: 6px;
  }

  ::-webkit-scrollbar-track {
    background: transparent;
  }

  ::-webkit-scrollbar-thumb {
    background: var(--border);
    border-radius: 0;
  }

  ::-webkit-scrollbar-thumb:hover {
    background: var(--text-muted);
  }

  ::selection {
    background-color: color-mix(in srgb, var(--primary) 45%, transparent);
    color: #fff;
  }

  .text-success { color: var(--success); }
  .text-danger { color: var(--danger); }
  .text-warning { color: var(--warning); }
  .text-info { color: var(--info); }

  /* Cross-module link highlight: Tree ↔ Heatmap ↔ Quant ↔ Analysis */
  .qnv-linked {
    box-shadow: inset 0 0 0 2px color-mix(in srgb, var(--primary) 80%, transparent);
  }
`;
