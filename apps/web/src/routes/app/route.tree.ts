import { Route as homeRoute } from '@/routes/app/pages/Home/route'
import { appLayoutRoute } from '@/routes/app/route'

export const appTree = appLayoutRoute.addChildren([homeRoute])
