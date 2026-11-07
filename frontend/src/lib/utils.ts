import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

/**
 * Merges conditional Tailwind utility tokens cleanly.
 * Replaces conflicting styling parameters with the last declared rule.
 * TODO: We might be able to replace this with best-practice implementation.
 */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
