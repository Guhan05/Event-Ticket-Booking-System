interface EmptyStateProps {
  title: string
  hint?: string
  action?: React.ReactNode
  icon?: React.ReactNode
}

export function EmptyState({ title, hint, action, icon }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center px-4 py-12 text-center">
      <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-slate-100 text-slate-400">
        {icon ?? (
          <svg
            className="h-7 w-7"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="1.8"
              d="M4 6h16M4 12h16M4 18h10"
            />
          </svg>
        )}
      </div>
      <h3 className="text-lg font-semibold text-slate-900">{title}</h3>
      {hint && <p className="mt-2 max-w-md text-sm text-slate-600">{hint}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  )
}