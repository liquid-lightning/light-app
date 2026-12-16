import { Outlet } from '@tanstack/react-router'

import { AppHeader } from './components/app-header'

export default function AppLayout() {
  return (
    <div className='flex min-h-svh flex-col'>
      <AppHeader />
      <main className='flex flex-1 flex-col'>
        <Outlet />
      </main>
    </div>
  )
}
