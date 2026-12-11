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

export function validateEmail(value: unknown): string {
  if (typeof value !== 'string') {
    throw new AppError(400, 'Email must be a string')
  }

  const normalized = value.trim().toLowerCase()
  if (
    normalized.length === 0 ||
    normalized.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)
  ) {
    throw new AppError(400, 'Please enter a valid email address')
  }

  return normalized
}

export function validatePassword(value: unknown): string {
  if (typeof value !== 'string') {
    throw new AppError(400, 'Password must be a string')
  }

  if (value.length < 8) {
    throw new AppError(400, 'Password must be at least 8 characters long')
  }

  if (value.length > 128) {
    throw new AppError(400, 'Password must be 128 characters or fewer')
  }

  return value
}

export function validateOptionalText(
  value: unknown,
  label: string,
  maxLength = 500,
): string | null {
  if (value === undefined || value === null) return null
  if (typeof value !== 'string') {
    throw new AppError(400, `${label} must be a string`)
  }
  const trimmed = value.trim()
  if (trimmed.length === 0) return null
  if (trimmed.length > maxLength) {
    throw new AppError(400, `${label} must be ${maxLength} characters or fewer`)
  }
  return trimmed
}

export function validateOptionalDate(value: unknown): string {
  if (value === undefined || value === null || value === '') {
    return new Date().toISOString().slice(0, 10)
  }
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new AppError(400, 'Expense date must be in YYYY-MM-DD format')
  }
  return value
}
