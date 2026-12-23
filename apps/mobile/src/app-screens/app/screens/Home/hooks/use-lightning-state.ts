import type { AssetId, LightningScope, LightningStatus } from '@repo/wallet-core'
import { useTranslation } from 'react-i18next'

import { type ChannelRow, useChannelRows } from '@/app-screens/app/hooks/use-channel-rows'
import { useLightningNodeStatus } from '@/app-screens/app/hooks/use-lightning-node-status'

export type LightningTone = 'accent' | 'warning' | 'danger' | 'muted'

/**
 * What the channels' figures can say in a state: `live` what they can pay and be paid now;
 * `pending` committed and not spendable yet; `stale` the last known, unusable now; `empty` none.
 */
export type LightningFigures = 'live' | 'pending' | 'stale' | 'empty'

export type LightningState = {
  tone: LightningTone
  /** The state in a word or two, as the pill shows it. */
  label: string
  /** A working channel: the zap is filled. */
  isFilled: boolean
  /** A state on its way somewhere: a spinner instead of the zap. */
  isChanging: boolean
  figures: LightningFigures
  /** What the state means, where the figures would be; none while they show or load. */
  sentence: string | null
}

type ChannelPhase = 'active' | 'offline' | 'stopped' | 'opening' | 'closing'

// The phase that speaks for the asset: a working channel first, then what asks for attention,
// then what is on its way.
const PHASES: ChannelPhase[] = ['active', 'offline', 'stopped', 'opening', 'closing']

/** Where a channel is in its life, its operation first: it knows more than the node lists. */
export function phaseOf({ channel, operation }: ChannelRow): ChannelPhase {
  if (operation?.status === 'stopped') return 'stopped'
  if (operation?.kind === 'close-channel') return 'closing'
  if (channel?.state === 'normal') return channel.peerConnected ? 'active' : 'offline'

  return channel === null || channel.state === 'opening' ? 'opening' : 'closing'
}

/**
 * One asset's Lightning reduced to one state: the node's while it does not run, then the best
 * of the asset's channels. Returns the reads it comes from too: the node's state (its active
 * read, which wakes it, as looking at the node does), and the asset's channels.
 */
export function useLightningState(scope: LightningScope, assetId: AssetId, symbol: string) {
  const { t } = useTranslation()
  const node = useLightningNodeStatus(scope)
  const isRunning = node.status?.state === 'on'
  const channels = useChannelRows(scope, assetId, isRunning)

  const state = ((): LightningState => {
    const base = { isFilled: false, isChanging: false }
    const status = node.status

    if (!status || status.state === 'failed') {
      return {
        ...base,
        tone: 'danger',
        label: t('Offline'),
        figures: 'empty',
        sentence: t("Can't reach Lightning. Payments and moves wait until it answers."),
      }
    }

    const waits: Partial<Record<LightningStatus['state'], [string, string]>> = {
      connecting: [t('Connecting'), t('Connecting to your node…')],
      starting: [t('Starting'), t('Starting your node. Usually under a minute.')],
      waking: [t('Waking'), t('Waking your node…')],
    }
    const wait = waits[status.state]
    if (wait) {
      return {
        ...base,
        tone: 'warning',
        label: wait[0],
        isChanging: true,
        figures: 'empty',
        sentence: wait[1],
      }
    }
    if (status.state === 'asleep') {
      return {
        ...base,
        tone: 'muted',
        label: t('Idle'),
        figures: 'empty',
        sentence: t('Your node is idle. It wakes when you use Lightning.'),
      }
    }

    // Unread channels say nothing yet: neither "No channel" nor a state.
    if (channels.rows === undefined) {
      return channels.isError
        ? {
            ...base,
            tone: 'muted',
            label: t('Unavailable'),
            figures: 'empty',
            sentence: t("Couldn't load your channels."),
          }
        : {
            ...base,
            tone: 'muted',
            label: t('Loading'),
            isChanging: true,
            figures: 'empty',
            sentence: null,
          }
    }

    const phases = channels.rows.map(phaseOf)

    switch (PHASES.find(phase => phases.includes(phase))) {
      case undefined:
        return {
          ...base,
          tone: 'muted',
          label: t('No channel'),
          figures: 'empty',
          sentence: t('Open a channel to pay with {{symbol}} over Lightning.', { symbol }),
        }
      case 'active':
        return {
          ...base,
          tone: 'accent',
          label: t('Active'),
          isFilled: true,
          figures: 'live',
          sentence: null,
        }
      case 'offline':
        return {
          ...base,
          tone: 'danger',
          label: t('Peer offline'),
          figures: 'stale',
          sentence: t('Payments over your channel wait for its peer.'),
        }
      case 'stopped':
        return {
          ...base,
          tone: 'danger',
          label: t('Stopped'),
          figures: 'empty',
          sentence: t("A step didn't go through. Open Lightning to try it again."),
        }
      case 'opening':
        return {
          ...base,
          tone: 'warning',
          label: t('Opening'),
          isChanging: true,
          figures: 'pending',
          sentence: t('Opening your channel. Ready in a few minutes.'),
        }
      case 'closing':
        return {
          ...base,
          tone: 'muted',
          label: t('Closing'),
          isChanging: true,
          figures: 'empty',
          sentence: t('Closing your channel. Its money is on its way back.'),
        }
    }
  })()

  return { node, isRunning, channels, state }
}
