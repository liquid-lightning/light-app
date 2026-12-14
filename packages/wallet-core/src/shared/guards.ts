export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Whether `data` is an object whose `kind` is `kind`: how a confirmation page picks its data. */
export function hasKind(data: unknown, kind: string): data is { kind: string } {
  return typeof data === 'object' && data !== null && 'kind' in data && data.kind === kind
}
