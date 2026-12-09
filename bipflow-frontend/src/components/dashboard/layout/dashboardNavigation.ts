import type { Component } from 'vue'
import type { RouteLocationRaw } from 'vue-router'
import {
  ChartBarIcon,
  ChatBubbleBottomCenterTextIcon,
  ChatBubbleLeftRightIcon,
  Cog6ToothIcon,
  QrCodeIcon,
  ReceiptPercentIcon,
  ShoppingBagIcon,
} from '@heroicons/vue/24/outline'
import { DashboardRoutes } from '@/router/dashboard.routes'

export interface DashboardNavigationItem {
  label: string
  to: RouteLocationRaw
  icon: Component
}

export const DASHBOARD_NAV_ITEMS: DashboardNavigationItem[] = [
  { label: 'Visao geral', to: { name: DashboardRoutes.Overview }, icon: ChartBarIcon },
  { label: 'Produtos', to: { name: DashboardRoutes.Products }, icon: ShoppingBagIcon },
  { label: 'PDV', to: { name: DashboardRoutes.Pdv }, icon: QrCodeIcon },
  { label: 'Pedidos', to: { name: DashboardRoutes.Orders }, icon: ReceiptPercentIcon },
  { label: 'Atendimento', to: { name: DashboardRoutes.Support }, icon: ChatBubbleLeftRightIcon },
  { label: 'Feedbacks', to: { name: DashboardRoutes.Feedback }, icon: ChatBubbleBottomCenterTextIcon },
  { label: 'Configuracoes', to: { name: DashboardRoutes.Settings }, icon: Cog6ToothIcon },
]
