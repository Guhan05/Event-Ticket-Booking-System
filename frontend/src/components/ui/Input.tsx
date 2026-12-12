import { forwardRef, useId } from 'react'

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string
  error?: string
  /** Rendered inside the label, e.g. a required marker. */
  labelSuffix?: React.ReactNode
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ label, error, className, labelSuffix, ...props }, ref) => {
    const generatedId = useId()
    const id = props.id ?? generatedId

    return (
      <div className="mb-4">
        {label && (
          <label htmlFor={id} className="mb-1 block text-sm font-medium text-slate-700">
            {label}
            {labelSuffix}
          </label>
        )}
        <input
          ref={ref}
          id={id}
          aria-invalid={error ? true : undefined}
          className={[
            'block w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900',
            'focus-visible:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-500',
            error && 'border-rose-500 focus-visible:ring-rose-500',
            className,
          ]
            .filter(Boolean)
            .join(' ')}
          {...props}
        />
        {error && <p className="mt-1 text-xs text-rose-600">{error}</p>}
      </div>
    )
  },
)

Input.displayName = 'Input'