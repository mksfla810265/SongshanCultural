export function isHalfHourDateTime(value: unknown) {
  return typeof value === 'string'
    && /^\d{4}-\d{2}-\d{2}T\d{2}:(?:00|30)(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})?$/.test(value.trim())
}

export function calculateInspectionCompletionPercent() {
  return 100
}
