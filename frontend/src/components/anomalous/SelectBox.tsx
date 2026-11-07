// DEPRECIATED!
// ALL FUNCTIONALITY WAS INTEGRATED INTO:
// src/components/layout and src/components/ui
// CHECK docs/ComponentRegistry.md FOR OVERVIEW
// This file expanded src/components/ui/DropdownMenu.tsx

import { ChevronDown } from 'lucide-react'

interface SelectBoxProps {
  options: { value: string; label: string }[]
  value: string
  onChange: (value: string) => void
  ariaLabel: string
  prefix?: string // e.g. "Model: " on the Monitor page
  size?: 'md' | 'lg'
  className?: string
}

// Dropdown styled like the Figma "Model: llama 3.2:1b" box. A real (invisible)
// <select> sits on top of the styled box, so keyboard use, screen readers and
// the option list all work natively without custom popover code.
export function SelectBox({ options, value, onChange, ariaLabel, prefix = '', size = 'md', className = '' }: SelectBoxProps) {
  const selected = options.find((o) => o.value === value)?.label ?? 'Select...'
  const sizing = size === 'lg' ? 'h-[78px] text-[32px] px-4' : 'h-[56px] text-[22px] px-4'

  return (
    <div
      className={`relative flex items-center justify-between gap-4 rounded-[10px] border border-[var(--an-line)] bg-[var(--an-raised)] font-bold focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--an-blue)] ${sizing} ${className}`}
    >
      <span className="truncate">
        {prefix}
        {selected}
      </span>
      <ChevronDown className="h-7 w-7 shrink-0" strokeWidth={1.25} aria-hidden="true" />
      <select
        aria-label={ariaLabel}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  )
}
