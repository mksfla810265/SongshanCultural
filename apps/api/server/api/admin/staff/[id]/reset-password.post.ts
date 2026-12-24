import { proxyToBackend } from '../../../../utils/proxy'

export default defineEventHandler(event => proxyToBackend(event, `/admin/staff/${event.context.params?.id}/reset-password`))
