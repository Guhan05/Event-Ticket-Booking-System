import { useState } from 'react'
import { useAuth } from '@/context/AuthContext'
import { validatePassword } from '@/lib/validation'
import { errorMessage } from '@/lib/format'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'

/**
 * Change the signed-in user's password.
 *
 * Talks to POST /api/auth/change-password, which requires the current password
 * so a leaked access token alone cannot take over the account.
 */
export function ChangePassword() {
  const { api } = useAuth()
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [errors, setErrors] = useState<string[]>([])
  const [apiError, setApiError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const validate = (): string[] => {
    const messages: string[] = []
    if (!currentPassword) messages.push('Current password is required')
    if (!newPassword) messages.push('New password is required')
    else messages.push(...validatePassword(newPassword))
    if (newPassword && confirmPassword && newPassword !== confirmPassword) {
      messages.push('Passwords do not match')
    }
    if (currentPassword && newPassword && currentPassword === newPassword) {
      messages.push('The new password must be different from the current password')
    }
    return messages
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (isSubmitting) return

    const validationErrors = validate()
    if (validationErrors.length > 0) {
      setErrors(validationErrors)
      setApiError(null)
      setSuccess(false)
      return
    }

    setErrors([])
    setApiError(null)
    setSuccess(false)
    setIsSubmitting(true)
    try {
      await api.post('/api/auth/change-password', {
        current_password: currentPassword,
        new_password: newPassword,
      })
      setSuccess(true)
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
    } catch (err: unknown) {
      setApiError(errorMessage(err, 'Could not change the password. Please try again.'))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-10 sm:px-6">
      <h1 className="text-2xl font-bold text-slate-900">Change password</h1>
      <p className="mt-1 text-sm text-slate-600">
        Enter your current password, then choose a new one.
      </p>

      <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
        <Input
          id="current_password"
          label="Current password"
          type="password"
          autoComplete="current-password"
          value={currentPassword}
          onChange={(e) => setCurrentPassword(e.target.value)}
        />
        <Input
          id="new_password"
          label="New password"
          type="password"
          autoComplete="new-password"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
        />
        <Input
          id="confirm_password"
          label="Confirm new password"
          type="password"
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
        />
        <p className="text-xs text-slate-500">
          At least 8 characters with an uppercase letter, a lowercase letter, a number and a
          special character, and it must differ from your current password.
        </p>

        {errors.length > 0 && (
          <ul className="space-y-1 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
            {errors.map((message) => (
              <li key={message}>{message}</li>
            ))}
          </ul>
        )}

        {apiError && (
          <p
            className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700"
            role="alert"
          >
            {apiError}
          </p>
        )}

        {success && (
          <p
            className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700"
            role="status"
          >
            Password changed. Use the new password next time you sign in.
          </p>
        )}

        <Button type="submit" className="w-full" loading={isSubmitting}>
          {isSubmitting ? 'Changing...' : 'Change password'}
        </Button>
      </form>
    </div>
  )
}