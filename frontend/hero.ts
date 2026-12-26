import { heroui } from '@heroui/theme';

// Greys with a little blue, so fields, chips and small text match the pages; dark runs the other way round.
const lightGreys = {
  50: '#f8fafc',
  100: '#f1f5f9',
  200: '#e2e8f0',
  300: '#cbd5e1',
  400: '#94a3b8',
  500: '#5b6b82',
  600: '#475569',
  700: '#334155',
  800: '#1e293b',
  900: '#0f172a',
};
const darkGreys = {
  50: '#151d2b',
  100: '#1e2738',
  200: '#2a3548',
  300: '#3b4860',
  400: '#718096',
  500: '#94a3b8',
  600: '#cbd5e1',
  700: '#e2e8f0',
  800: '#f1f5f9',
  900: '#f8fafc',
};

/** Brand colours of both themes. `link` is for text: the button blue is too dark to read on a dark page. */
export const themeColors = {
  light: {
    background: '#f5f7fa',
    foreground: { ...lightGreys, DEFAULT: '#11181c' },
    content1: { DEFAULT: '#ffffff' },
    content2: { DEFAULT: '#f1f5f9' },
    divider: 'rgba(15, 23, 42, 0.1)',
    default: { ...lightGreys, DEFAULT: '#cbd5e1' },
    primary: { DEFAULT: '#2563eb', foreground: '#ffffff' },
    focus: '#2563eb',
    link: '#2563eb',
  },
  dark: {
    background: '#0c0f1a',
    foreground: { ...darkGreys, DEFAULT: '#ecedee' },
    content1: { DEFAULT: '#121a26' },
    content2: { DEFAULT: '#181e2e' },
    content3: { DEFAULT: '#2a3548' },
    content4: { DEFAULT: '#3b4860' },
    // HeroUI keeps one opacity for both themes, so light uses 10% too
    divider: 'rgba(255, 255, 255, 0.1)',
    default: { ...darkGreys, DEFAULT: '#3b4860' },
    primary: { DEFAULT: '#2563eb', foreground: '#ffffff' },
    focus: '#2563eb',
    link: '#60a5fa',
  },
};

// Loaded by styles/globals.css through @plugin.
export default heroui({
  themes: { light: { colors: themeColors.light }, dark: { colors: themeColors.dark } },
});
