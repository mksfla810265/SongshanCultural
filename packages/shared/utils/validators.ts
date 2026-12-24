/**
 * Validate a Taiwan Unified Business Number (統一編號).
 *
 * The UBN is an 8-digit number. Validation uses a weighted checksum:
 * weights = [1, 2, 1, 2, 1, 2, 4, 1]
 * For each digit, multiply by the weight, then sum the tens and units digits.
 * The total must be divisible by 5 (with a special case when the 7th digit is 7).
 */
export function isValidUnifiedBusinessNumber(ubn: string): boolean {
  if (!/^\d{8}$/.test(ubn)) return false

  const weights = [1, 2, 1, 2, 1, 2, 4, 1]
  const digits = ubn.split('').map(Number)

  function sumDigits(n: number): number {
    return Math.floor(n / 10) + (n % 10)
  }

  const total = digits.reduce((sum, digit, i) => {
    return sum + sumDigits(digit * weights[i])
  }, 0)

  if (total % 5 === 0) return true

  // Special case: when the 7th digit (index 6) is 7,
  // the product 7*4=28 can be split as 2+8=10 or treated as 2+9=11
  // so allow total+1 to be divisible by 5 as well
  if (digits[6] === 7 && (total + 1) % 5 === 0) return true

  return false
}

/**
 * Validate a Taiwan mobile phone number.
 * Accepts formats: 09xx-xxx-xxx, 09xxxxxxxx, 09xx xxx xxx
 */
export function isValidTaiwanPhone(phone: string): boolean {
  const cleaned = phone.replace(/[\s-]/g, '')
  return /^09\d{8}$/.test(cleaned)
}

/**
 * Validate a Taiwan license plate number (basic format check).
 * Supports common formats:
 * - New format: AAA-0000 (3 letters + 4 digits)
 * - Old format: AA-0000 (2 letters + 4 digits)
 * - Motorcycle: AAA-000 or AA-000 (letters + 3 digits)
 * - Other legacy: 0000-AA (4 digits + 2 letters)
 */
export function isValidLicensePlate(plate: string): boolean {
  const cleaned = plate.replace(/[\s-]/g, '').toUpperCase()

  // New car plates: 3 letters + 4 digits
  if (/^[A-Z]{3}\d{4}$/.test(cleaned)) return true

  // Older car plates: 2 letters + 4 digits
  if (/^[A-Z]{2}\d{4}$/.test(cleaned)) return true

  // Legacy: 4 digits + 2 letters
  if (/^\d{4}[A-Z]{2}$/.test(cleaned)) return true

  // Motorcycle: 3 letters + 3 digits
  if (/^[A-Z]{3}\d{3}$/.test(cleaned)) return true

  // Motorcycle: 2 letters + 3 digits
  if (/^[A-Z]{2}\d{3}$/.test(cleaned)) return true

  // Mixed format: letter-digit combos (e.g., A1-2345)
  if (/^[A-Z]\d[A-Z]?\d{3,4}$/.test(cleaned)) return true

  return false
}
