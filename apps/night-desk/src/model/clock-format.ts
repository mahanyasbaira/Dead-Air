/** Minutes after midnight to "11:10 pm". Wraps past midnight; rounds down to a whole minute. */
export function formatClock(minutes: number): string {
  const total = ((Math.floor(minutes) % 1440) + 1440) % 1440;
  const h24 = Math.floor(total / 60);
  const m = total % 60;
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${h24 < 12 ? "am" : "pm"}`;
}

/** A night's place on the clock, "11:10 to 11:30 pm". The am or pm is said once when both times share it. */
export function formatClockSpan(start: number, end: number): string {
  const from = formatClock(start);
  const to = formatClock(end);
  const shared = from.slice(-2) === to.slice(-2);
  return `${shared ? from.slice(0, -3) : from} to ${to}`;
}
