import type { Msat, PaymentResult } from '@repo/wallet-core'
import { router, Stack } from 'expo-router'
import { Button } from 'heroui-native'
import { XIcon, ZapIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'

import { ActionPage } from '@/app-screens/app/components/ActionPage'
import { useLightningErrorMessage } from '@/app-screens/app/hooks/use-lightning-error-message'
import { CopyFactRow } from '@/common/CopyFactRow'
import { DetailList } from '@/common/DetailList'
import { DetailRow } from '@/common/DetailRow'
import type { LightningDisplayAsset } from '@/common/lightning/use-lightning-assets'
import { useMsatFormat } from '@/common/lightning/use-msat-format'
import { MoneyHead, MoneyMark } from '@/common/MoneyHead'

type Props = {
  /** What the node answered, and what it was asked to pay. */
  paid: { result: PaymentResult; amount: Msat }
  native: LightningDisplayAsset
  /** Back to the payment as it was set, after one that failed. */
  onRetry: () => void
}

/** How the payment ended, or that it is still on its way. */
export function PaymentOutcome({ paid: { result, amount }, native, onRetry }: Props) {
  const { t } = useTranslation()
  const { format, unitLabel } = useMsatFormat()
  const errorMessage = useLightningErrorMessage()

  const head = (() => {
    switch (result.status) {
      case 'complete':
        return {
          mark: <MoneyMark icon={ZapIcon} tone='accent' isFilled />,
          label: t('Paid'),
        }
      case 'pending':
        return {
          mark: <MoneyMark icon={ZapIcon} isPending />,
          label: t('Payment in progress'),
          description: t(
            'The payment is still on its way. The account activity shows how it ends.',
          ),
        }
      case 'failed':
        return {
          mark: <MoneyMark icon={XIcon} tone='danger' />,
          label: t('Payment failed'),
          description: errorMessage.ofCode(
            result.code,
            t("The payment didn't go through. Nothing was paid."),
          ),
        }
    }
  })()

  return (
    <ActionPage
      actions={
        <>
          {result.status === 'failed' && (
            <Button size='lg' onPress={onRetry}>
              {t('Try again')}
            </Button>
          )}
          <Button size='lg' variant='tertiary' onPress={() => router.back()}>
            {t('Done')}
          </Button>
        </>
      }
    >
      <Stack.Screen options={{ gestureEnabled: true }} />
      <MoneyHead
        {...head}
        amount={{
          value: format(amount, native, { bare: true, hideable: false }),
          unit: unitLabel(native),
        }}
      />
      <DetailList>
        {result.status === 'complete' && (
          <DetailRow
            label={t('Fee')}
            value={format(result.fee, native, { full: true, hideable: false })}
          />
        )}
        <CopyFactRow
          label={t('Payment hash')}
          value={result.paymentHash}
          copiedMessage={t('Payment hash copied')}
        />
        {result.status === 'complete' && (
          <CopyFactRow
            label={t('Preimage')}
            value={result.preimage}
            copiedMessage={t('Preimage copied')}
          />
        )}
      </DetailList>
    </ActionPage>
  )
}
