import { z } from 'astro/zod'

/** Raw content labels, never pre-encoded URL segments. */
export const urlSegment = (label: string, { allowSpaces = false } = {}) => {
  const forbidden = allowSpaces
    ? /[/\\?#%\r\n\t\v\f\u0000-\u001f\u007f]/
    : /[/\\?#\s%\u0000-\u001f\u007f]/
  const message = allowSpaces
    ? `${label} cannot contain slashes, '?', '#', '%', tabs, newlines or control characters`
    : `${label} cannot contain slashes, '?', '#', '%', whitespace or control characters — use hyphens`
  return z
    .string()
    .trim()
    .min(1, `${label} cannot be empty`)
    .refine((value) => !forbidden.test(value), message)
    .refine(
      (value) => value !== '.' && value !== '..',
      `${label} cannot be '.' or '..'`
    )
}

export function taxonomyHref(kind: 'tags' | 'categories', label: string): string {
  return `/${kind}/${encodeURIComponent(label)}`
}
