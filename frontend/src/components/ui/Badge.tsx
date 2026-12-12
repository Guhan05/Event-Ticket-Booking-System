interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?:
    | 'concert'
    | 'conference'
    | 'sports'
    | 'theatre'
    | 'confirmed'
    | 'cancelled'
    | 'sold_out'
    | 'started'
  children?: React.ReactNode
}

const variantStyles: Record<string, string> = {
  concert: 'bg-violet-100 text-violet-700',
  conference: 'bg-sky-100 text-sky-700',
  sports: 'bg-emerald-100 text-emerald-700',
  theatre: 'bg-rose-100 text-rose-700',
  confirmed: 'bg-emerald-100 text-emerald-700',
  cancelled: 'bg-slate-100 text-slate-600',
  sold_out: 'bg-rose-100 text-rose-700',
  started: 'bg-amber-100 text-amber-700',
}

export function Badge({ className, variant, children, ...props }: BadgeProps) {
  const base =
    'inline-flex items-center rounded-md px-2.5 py-0.5 text-xs font-medium capitalize'
  const variantStyle = variant ? (variantStyles[variant] ?? 'bg-slate-100 text-slate-700') : ''
  return (
    <span
      className={[base, variantStyle, className].filter(Boolean).join(' ')}
      {...props}
    >
      {children}
    </span>
  )
}