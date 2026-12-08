// Money helpers. Everything is integer cents inside the app.

/** "1,200" / "$1200.5" / "1200" → 120050 etc. Empty or junk → null. */
export function parseDollars(text: string): number | null {
  const cleaned = text.replace(/[$,\s]/g, '')
  if (cleaned === '') return null
  if (!/^\d+(\.\d{0,2})?$/.test(cleaned)) return null
  const [whole, frac = ''] = cleaned.split('.')
  const cents = Number(whole) * 100 + Number((frac + '00').slice(0, 2))
  return Number.isSafeInteger(cents) ? cents : null
}

/** 120000 → "$1,200"; 56250 → "$562.50"; -35000 → "−$350". */
export function money(cents: number, opts: { alwaysCents?: boolean } = {}): string {
  const neg = cents < 0
  const abs = Math.abs(cents)
  const whole = Math.floor(abs / 100)
  const rest = abs % 100
  const showCents = opts.alwaysCents || rest !== 0
  const s = '$' + whole.toLocaleString('en-US') + (showCents ? '.' + String(rest).padStart(2, '0') : '')
  return neg ? '−' + s : s
}

/** Value to put back into an input box: 120000 → "1,200", 56250 → "562.50". */
export function centsToInput(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) return ''
  return money(cents).replace('$', '')
}
