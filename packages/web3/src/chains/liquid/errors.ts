/** EIP-1193 code a CAIP-25 wallet uses when the user declines a session request. */
const SESSION_REJECTED_CODE = 4001
/** ELIP-0207 `error.data.reason` when the user declines a method request. */
const METHOD_REJECTED_REASON = 'user_rejected'

/** The user rejected the request in the Liquid wallet. */
export function isLiquidUserRejection(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false
  if ('code' in error && error.code === SESSION_REJECTED_CODE) return true

  const data = 'data' in error ? error.data : undefined

  return (
    typeof data === 'object' &&
    data !== null &&
    'reason' in data &&
    data.reason === METHOD_REJECTED_REASON
  )
}
