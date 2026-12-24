import { defineEventHandler } from 'h3'
import { userPayload } from '../../utils/authUser'
import { requireSessionUser } from '../../utils/session'

/** The signed-in user; the auth middleware has already refused anyone else. */
export default defineEventHandler((event) => ({ user: userPayload(requireSessionUser(event)) }))
