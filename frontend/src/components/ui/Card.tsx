import type { ReactNode } from 'react'

interface CardProps {
  children: ReactNode
  className?: string
}

export function Card({ children, className }: CardProps) {
  return (
    <div
      className={[
        'rounded-xl border border-slate-200 bg-white shadow-sm',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {children}
    </div>
  )
}

/** Alias kept for the previous API (`<Pane>` read better inside modals). */
export function Pane({ children, className }: CardProps) {
  return <Card className={className}>{children}</Card>
}

interface CardSectionProps {
  children: ReactNode
  className?: string
}

export function CardHeader({ children, className }: CardSectionProps) {
  return (
    <div
      className={['border-b border-slate-200 p-6', className].filter(Boolean).join(' ')}
    >
      {children}
    </div>
  )
}

export function CardBody({ children, className }: CardSectionProps) {
  return <div className={['p-6', className].filter(Boolean).join(' ')}>{children}</div>
}

export function CardFooter({ children, className }: CardSectionProps) {
  return (
    <div
      className={[
        'flex justify-end gap-2 border-t border-slate-200 p-6',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {children}
    </div>
  )
}