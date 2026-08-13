export function apiErrorCode(error: any): string | undefined {
  return error?.response?._data?.data?.code
    ?? error?.response?._data?.code
    ?? error?.data?.data?.code
    ?? error?.data?.code
}

export function apiErrorMessage(error: any): string | undefined {
  return error?.response?._data?.data?.message
    ?? error?.response?._data?.message
    ?? error?.data?.data?.message
    ?? error?.data?.message
    ?? error?.message
}

export function isCaseClosureLockedError(error: any): boolean {
  const status = error?.response?.status
    ?? error?.statusCode
    ?? error?.status
    ?? error?.data?.statusCode
  const message = apiErrorMessage(error) || ''

  return apiErrorCode(error) === 'CASE_CLOSURE_LOCKED'
    || (status === 423 && message.includes('案件已送交管理人員審核'))
    || message.includes('退回承辦人員後才可再次調整')
}

export function handleCaseClosureLockedError(error: any): boolean {
  if (!isCaseClosureLockedError(error)) return false

  useCaseClosureLockStore().show(apiErrorMessage(error))
  return true
}

export function inlineApiErrorMessage(error: any, fallback: string): string {
  if (handleCaseClosureLockedError(error)) return ''
  return apiErrorMessage(error) || fallback
}
