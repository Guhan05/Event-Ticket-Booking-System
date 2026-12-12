import { forwardRef, useId } from 'react'

interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string
  error?: string
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  ({ label, error, className, ...props }, ref) => {
    const generatedId = useId()
    const id = props.id ?? generatedId

    return (
      <div className="mb-4">
        {label && (
          <label htmlFor={id} className="mb-1 block text-sm font-medium text-slate-700">
            {label}
          </label>
        )}
        <select
          ref={ref}
          id={id}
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

Select.displayName = 'Select'