import { themeColors } from '@/hero';

/** ApexCharts draws outside the theme, so it is given the theme's colours. */
export function chartColors(theme: string | undefined) {
  const colors = theme === 'light' ? themeColors.light : themeColors.dark;
  return { text: colors.foreground[600], line: colors.divider, card: colors.content1.DEFAULT };
}
