export interface PersonnelProgressEntry {
  name?: string | null
  phone?: string | null
  responsibility?: string | null
}

export interface PersonnelProgressInput {
  personnel?: Array<PersonnelProgressEntry | null> | null
}

function hasText(value: unknown) {
  return typeof value === 'string' && value.trim().length > 0
}

function hasValidPhone(value: unknown) {
  return typeof value === 'string' && /^\d{10}$/.test(value.trim())
}

export function calculatePersonnelCompletionPercent(
  data: PersonnelProgressInput | null | undefined,
) {
  const personnel = Array.isArray(data?.personnel) && data.personnel.length > 0
    ? data.personnel
    : [{}]

  const totalRequired = personnel.length * 3
  const completedRequired = personnel.reduce((count, entry) => {
    return count
      + (hasText(entry?.name) ? 1 : 0)
      + (hasValidPhone(entry?.phone) ? 1 : 0)
      + (hasText(entry?.responsibility) ? 1 : 0)
  }, 0)

  return Math.round((completedRequired / totalRequired) * 100)
}
