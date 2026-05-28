import type { Ref } from 'vue'
import type { BasicInfo, Venue } from '~~/shared/types'
import { VENUES } from '~~/shared/constants/venues'

export interface ConditionalFieldsInput {
  basicInfo: BasicInfo
  /** Whether the user selected "需要用電" */
  needsElectricity?: boolean
  /** Whether the user selected "需要車輛進場" */
  needsVehicleEntry?: boolean
  /** Whether the user has outdoor installations */
  hasOutdoorInstallations?: boolean
}

export function useConditionalFields(applicationData: Ref<ConditionalFieldsInput>) {
  /** Resolve selected venues from venue IDs */
  const selectedVenues = computed<Venue[]>(() => {
    const ids = applicationData.value.basicInfo.venueIds ?? []
    return ids
      .map((id) => VENUES.find((v) => v.id === id))
      .filter((v): v is Venue => v !== undefined)
  })

  /** Calculate rental duration in days */
  const rentalDays = computed(() => {
    const { moveInStartDate, moveOutEndDate } = applicationData.value.basicInfo
    if (!moveInStartDate || !moveOutEndDate) return 0

    const start = new Date(moveInStartDate)
    const end = new Date(moveOutEndDate)
    const diffMs = end.getTime() - start.getTime()
    return Math.ceil(diffMs / (1000 * 60 * 60 * 24))
  })

  /** Whether any selected venue is an indoor warehouse type */
  const hasIndoorWarehouse = computed(() =>
    selectedVenues.value.some(
      (v) => v.category === 'indoor' && v.id.startsWith('warehouse'),
    ),
  )

  /** Whether any selected venue has a fire protection system */
  const hasFireProtectionVenue = computed(() =>
    selectedVenues.value.some((v) => v.hasFireProtection),
  )

  /** Whether any selected venue is outdoor */
  const hasOutdoorVenue = computed(() =>
    selectedVenues.value.some((v) => v.category === 'outdoor'),
  )

  // ── Visibility flags ────────────────────────────────────────────

  /** Electricity form section visible if user selected "需要用電" */
  const showElectricity = computed(() =>
    applicationData.value.needsElectricity === true,
  )

  /** Vehicle entry form section visible if user selected "需要車輛進場" */
  const showVehicle = computed(() =>
    applicationData.value.needsVehicleEntry === true,
  )

  /**
   * Fire protection form section visible if venue is indoor warehouse type
   * AND rental duration exceeds 7 days
   */
  const showFireProtection = computed(() =>
    hasIndoorWarehouse.value && rentalDays.value > 7,
  )

  /** Fire isolation form section visible if any selected venue has fire system */
  const showFireIsolation = computed(() =>
    hasFireProtectionVenue.value,
  )

  /** Outdoor installations form section visible if user has outdoor installations */
  const showOutdoor = computed(() =>
    applicationData.value.hasOutdoorInstallations === true,
  )

  return {
    showElectricity,
    showVehicle,
    showFireProtection,
    showFireIsolation,
    showOutdoor,
    // Expose helpers for consumer convenience
    selectedVenues,
    rentalDays,
    hasOutdoorVenue,
  }
}
