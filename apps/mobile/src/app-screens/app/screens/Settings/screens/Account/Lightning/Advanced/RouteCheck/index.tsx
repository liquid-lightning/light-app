import type { RouteCheck as RouteCheckAnswer } from '@repo/wallet-core'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { AdvancedScreen } from '../components/AdvancedScreen'
import { NativeAssetLoader } from '../components/NativeAssetLoader'
import { DestinationStep } from './components/DestinationStep'
import { DetailsStep } from './components/DetailsStep'
import { RouteCheckResult } from './components/RouteCheckResult'
import { DEFAULT_ROUTE, type RouteDraft } from './route-check'

type Step =
  | { name: 'destination'; route: RouteDraft }
  | { name: 'details'; route: RouteDraft }
  | { name: 'result'; route: RouteDraft; result: RouteCheckAnswer }

/**
 * A dry run of routing a payment between two nodes (light-app `CheckRouteSheet`), step by step as
 * a payment goes: whom to, how much and with what limits, then the routes the node found.
 */
export default function RouteCheck() {
  const { t } = useTranslation()
  const [step, setStep] = useState<Step>({ name: 'destination', route: DEFAULT_ROUTE })
  const { route } = step

  return (
    <AdvancedScreen title={t('Check route')}>
      <NativeAssetLoader>
        {native => {
          switch (step.name) {
            case 'destination':
              return (
                <DestinationStep
                  destination={route.destination}
                  onSubmit={destination =>
                    setStep({ name: 'details', route: { ...route, destination } })
                  }
                />
              )
            case 'details':
              return (
                <DetailsStep
                  route={route}
                  native={native}
                  onBack={changed => setStep({ name: 'destination', route: changed })}
                  onFound={(result, checked) => setStep({ name: 'result', route: checked, result })}
                />
              )
            case 'result':
              return (
                <RouteCheckResult
                  route={route}
                  result={step.result}
                  native={native}
                  onBack={() => setStep({ name: 'details', route })}
                />
              )
          }
        }}
      </NativeAssetLoader>
    </AdvancedScreen>
  )
}
