import type { DappVerification } from '../../../dapps/contract'
import type { AccountGroupId, ChainId, DappSessionId } from './identifiers'
import type { TimestampMs } from './time'

/** What a session may do on one chain. */
export type DappSessionChainScope = {
  /** The chain family that serves the chain. */
  familyId: string
  /** Per granted method: whether it runs without asking (pre-approvable reads only). */
  methods: Record<string, boolean>
  events: string[]
}

/** One dapp session of one transport (a WalletConnect topic). */
export type DappSessionRecord = {
  id: DappSessionId
  transport: string
  transportSessionId: string
  origin: string
  verification: DappVerification
  name?: string
  iconUrl?: string
  accountGroupIds: AccountGroupId[]
  scopes: Record<ChainId, DappSessionChainScope>
  createdAt: TimestampMs
  updatedAt: TimestampMs
  /** Last use plus the session lifetime. */
  expiresAt: TimestampMs
}

export function isLiveDappSession(session: DappSessionRecord, now: number): boolean {
  return session.expiresAt > now
}
