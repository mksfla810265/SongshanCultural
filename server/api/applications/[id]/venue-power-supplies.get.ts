export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')

  return proxyToBackend(event, `/applications/${id}/venue-power-supplies`)
})
