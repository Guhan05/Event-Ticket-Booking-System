/** Client-side validation rules that mirror the FastAPI schemas. */

const PASSWORD_RULES: Array<{ test: (value: string) => boolean; message: string }> = [
  { test: (v) => v.length >= 8, message: 'Password must be at least 8 characters' },
  {
    test: (v) => /[A-Z]/.test(v),
    message: 'Password must contain at least one uppercase letter',
  },
  {
    test: (v) => /[a-z]/.test(v),
    message: 'Password must contain at least one lowercase letter',
  },
  { test: (v) => /[0-9]/.test(v), message: 'Password must contain at least one digit' },
  {
    test: (v) => /[!@#$%^&*()_+\-=[\]{}|;:,.<>?]/.test(v),
    message: 'Password must contain at least one special character',
  },
]

/** Returns every rule the password breaks (empty list means it is valid). */
export function validatePassword(password: string): string[] {
  return PASSWORD_RULES.filter((rule) => !rule.test(password)).map((rule) => rule.message)
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function isValidEmail(email: string): boolean {
  return EMAIL_PATTERN.test(email.trim())
}