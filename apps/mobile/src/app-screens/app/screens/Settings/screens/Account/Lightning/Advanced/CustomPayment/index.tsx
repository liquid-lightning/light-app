import { useLocalSearchParams } from 'expo-router'
import { type ComponentProps, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { AdvancedScreen } from '../components/AdvancedScreen'
import { NativeAssetLoader } from '../components/NativeAssetLoader'
import { PaymentAmount } from './components/PaymentAmount'
import {
  EMPTY_DRAFT,
  type NativeRequest,
  type PaymentDraft,
  PaymentForm,
} from './components/PaymentForm'
import { PaymentOutcome } from './components/PaymentOutcome'
import { RequestForm } from './components/RequestForm'

type Step =
  | { name: 'request'; text: string }
  | { name: 'amount'; request: NativeRequest; draft: PaymentDraft }
  | { name: 'payment'; request: NativeRequest; draft: PaymentDraft }
  | {
      name: 'outcome'
      request: NativeRequest
      draft: PaymentDraft
      paid: ComponentProps<typeof PaymentOutcome>['paid']
    }

/**
 * A Lightning payment with the node's own parameters, which Send leaves out: the request, how
 * much when it names no amount, what the node is told, and how it ended. It stays on this page, since the account it pays from may
 * not be the one Home shows.
 */
export default function CustomPayment() {
  const { t } = useTranslation()
  // A request to fill in, as Send takes one.
  const { request: requested } = useLocalSearchParams<{ request?: string }>()
  const [step, setStep] = useState<Step>({ name: 'request', text: requested ?? '' })

  return (
    <AdvancedScreen title={t('Pay with parameters')}>
      <NativeAssetLoader>
        {native => {
          switch (step.name) {
            case 'request':
              return (
                <RequestForm
                  text={step.text}
                  onRead={request =>
                    setStep(
                      request.amount === null
                        ? { name: 'amount', request, draft: EMPTY_DRAFT }
                        : { name: 'payment', request, draft: EMPTY_DRAFT },
                    )
                  }
                />
              )
            case 'amount':
              return (
                <PaymentAmount
                  request={step.request}
                  native={native}
                  amount={step.draft.amount}
                  onBack={() => setStep({ name: 'request', text: step.request.request })}
                  onSubmit={amount =>
                    setStep({
                      name: 'payment',
                      request: step.request,
                      draft: { ...step.draft, amount },
                    })
                  }
                />
              )
            case 'payment':
              return (
                <PaymentForm
                  request={step.request}
                  native={native}
                  draft={step.draft}
                  onBack={draft =>
                    setStep(
                      step.request.amount === null
                        ? { name: 'amount', request: step.request, draft }
                        : { name: 'request', text: step.request.request },
                    )
                  }
                  onPaid={(paid, draft) =>
                    setStep({ name: 'outcome', request: step.request, draft, paid })
                  }
                />
              )
            case 'outcome':
              return (
                <PaymentOutcome
                  paid={step.paid}
                  native={native}
                  onRetry={() =>
                    setStep({ name: 'payment', request: step.request, draft: step.draft })
                  }
                />
              )
          }
        }}
      </NativeAssetLoader>
    </AdvancedScreen>
  )
}
