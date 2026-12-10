import { summarizeVenueHandovers, type VenueHandoverRecord } from '~~/shared/utils/venue-handover'

export default defineEventHandler(async (event) => {
  const activityId = getRouterParam(event, 'activityId')
  const { proxyToBackend } = await import('~~/server/utils/proxy')
  const payload: { venues: VenueHandoverRecord[] } = await proxyToBackend(event, `/admin/operations/${activityId}/handover`)

  return summarizeVenueHandovers(payload.venues)
})
