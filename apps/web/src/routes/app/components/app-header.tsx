import { DropletIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { Link } from '@tanstack/react-router'

import { useLiquidNetwork } from '@/core/web3/use-liquid-network'
import { config } from '@config'

export function AppHeader() {
  const network = useLiquidNetwork()

  return (
    <header className='flex h-14 shrink-0 items-center gap-6 px-6'>
      <Link to='/' className='flex items-center gap-2'>
        <HugeiconsIcon icon={DropletIcon} strokeWidth={2} className='size-5' />
        {config.VITE_APP_NAME}
      </Link>

      <span className='ml-auto'>{network.name}</span>
    </header>
  )
}
