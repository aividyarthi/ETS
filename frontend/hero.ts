import { heroui } from '@heroui/theme';

// Brand colours; loaded by styles/globals.css through @plugin.
export default heroui({
  themes: {
    light: {
      colors: {
        primary: { DEFAULT: '#030712', foreground: '#FFFFFF' },
        focus: '#030712',
      },
    },
    dark: {
      colors: {
        primary: { DEFAULT: '#1F883D', foreground: '#FFFFFF' },
        focus: '#1F883D',
      },
    },
  },
});
