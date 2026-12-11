const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

export function formatCents(paise: number): string {
  return inrFormatter.format(paise / 100)
}

/**
 * Parses a positive INR string (e.g. "100", "100.5", "100.50") into integer paise.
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
  const totalPaise = whole * 100 + frac

  if (!Number.isSafeInteger(totalPaise) || totalPaise <= 0) {
    return null
  }

  return totalPaise
}

/**
 * Parses a non-negative INR string (including "0" or "0.00") into integer paise.
 */
export function parseNonNegativeToCents(raw: string): number | null {
  const trimmed = raw.trim()
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) {
    return null
  }

  const [wholePart = '0', fracPart = ''] = trimmed.split('.')
  const whole = Number.parseInt(wholePart, 10)
  const frac = Number.parseInt(fracPart.padEnd(2, '0'), 10)
  const totalPaise = whole * 100 + frac

  if (!Number.isSafeInteger(totalPaise) || totalPaise < 0) {
    return null
  }

  return totalPaise
}

export function formatPaidTimestamp(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) {
    return iso
  }
  return date.toLocaleString('en-IN', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}
