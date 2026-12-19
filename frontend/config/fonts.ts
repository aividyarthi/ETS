import { Fira_Code as FontMono, Inter as FontSans } from 'next/font/google';

export const fontSans = FontSans({
  subsets: ['latin'],
  // Not --font-sans: Tailwind 4's font-sans reads that variable, and the app has always rendered the system font.
  variable: '--font-inter',
});

export const fontMono = FontMono({
  subsets: ['latin'],
  variable: '--font-mono',
});
