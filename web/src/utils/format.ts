const currencyFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
})

export function formatCents(cents: number): string {
  return currencyFormatter.format(cents / 100)
}

/**
 * Parses a positive dollar string (e.g. "10", "10.5", "10.50") into integer cents.
 * Returns null if the input is not a valid positive monetary amount with up to 2 decimals.
 */
export function parseDollarsToCents(raw: string): number | null {
  const trimmed = raw.trim()
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) {
    return null
  }

  const [wholePart = '0', fracPart = ''] = trimmed.split('.')
  const whole = Number.parseInt(wholePart, 10)
  const frac = Number.parseInt(fracPart.padEnd(2, '0'), 10)
  const totalCents = whole * 100 + frac

  if (!Number.isSafeInteger(totalCents) || totalCents <= 0) {
    return null
  }

  return totalCents
}

/**
 * Parses a non-negative dollar/rupee string (including "0" or "0.00") into integer cents/paise.
 */
export function parseNonNegativeToCents(raw: string): number | null {
  const trimmed = raw.trim()
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) {
    return null
  }

  const [wholePart = '0', fracPart = ''] = trimmed.split('.')
  const whole = Number.parseInt(wholePart, 10)
  const frac = Number.parseInt(fracPart.padEnd(2, '0'), 10)
  const totalCents = whole * 100 + frac

  if (!Number.isSafeInteger(totalCents) || totalCents < 0) {
    return null
  }

  return totalCents
}

export function formatPaidTimestamp(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) {
    return iso
  }
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}
