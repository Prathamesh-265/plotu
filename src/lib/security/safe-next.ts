/** Only same-site paths are allowed as post-login redirects (blocks //host and /\host). */
export function safeNextPath(value: string | null | undefined, fallback = '/'): string {
  if (!value || !value.startsWith('/') || /^\/[\/\\]/.test(value) || /[\u0000-\u001f]/.test(value)) {
    return fallback;
  }
  return value;
}
