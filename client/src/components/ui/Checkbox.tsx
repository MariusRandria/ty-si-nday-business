import type { InputHTMLAttributes, ReactNode } from 'react'
import './ui.css'

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & { label: ReactNode }

export function Checkbox({ label, className = '', ...props }: Props) {
  return (
    <label className="ui-checkbox">
      <input {...props} type="checkbox" className={`ui-checkbox-input ${className}`} />
      <span>{label}</span>
    </label>
  )
}
