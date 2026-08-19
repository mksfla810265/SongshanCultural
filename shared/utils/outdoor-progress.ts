export interface OutdoorProgressInput {
  hasOutdoorInstallations?: 'yes' | 'no' | '' | null
  outdoorDescriptionFileId?: string | null
  hasOutdoorTent?: 'yes' | 'no' | '' | null
  heightOver2m?: 'yes' | 'no' | '' | null
  structuralSafetyCertFileId?: string | null
  typhoonCooperation?: boolean | null
}

function hasText(value: unknown) {
  return typeof value === 'string' && value.trim().length > 0
}

function hasYesNoSelection(value: unknown) {
  return value === 'yes' || value === 'no'
}

export function calculateOutdoorCompletionPercent(
  data: OutdoorProgressInput | null | undefined,
) {
  if (!data) return 0

  const requiredItemStates = [
    hasYesNoSelection(data.hasOutdoorInstallations),
    hasYesNoSelection(data.hasOutdoorTent),
    hasYesNoSelection(data.heightOver2m),
    data.typhoonCooperation === true,
  ]

  if (data.hasOutdoorInstallations === 'yes') {
    requiredItemStates.push(hasText(data.outdoorDescriptionFileId))
  }

  if (data.heightOver2m === 'yes') {
    requiredItemStates.push(hasText(data.structuralSafetyCertFileId))
  }

  return Math.round(
    (requiredItemStates.filter(Boolean).length / requiredItemStates.length) * 100,
  )
}
