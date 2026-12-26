/** Share of passed cases, rounded down so that only a full pass reads 100%. */
export function passRate(passed: number, total: number): string {
  return total > 0 ? `${Math.floor((passed * 100) / total)}%` : '-';
}
