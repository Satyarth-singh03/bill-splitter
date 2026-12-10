import { AppError } from './errors'

export function validateNonEmptyName(value: unknown, label: string): string {
  if (typeof value !== 'string') {
    throw new AppError(400, `${label} must be a string`)
  }

  const trimmed = value.trim()
  if (trimmed.length === 0) {
    throw new AppError(400, `${label} cannot be empty`)
  }

  if (trimmed.length > 100) {
    throw new AppError(400, `${label} must be 100 characters or fewer`)
  }

  return trimmed
}

export function validatePositiveWholeCents(value: unknown): number {
  if (
    typeof value !== 'number' ||
    !Number.isFinite(value) ||
    !Number.isInteger(value) ||
    !Number.isSafeInteger(value) ||
    value <= 0
  ) {
    throw new AppError(422, 'totalCents must be a positive whole number')
  }

  return value
}
