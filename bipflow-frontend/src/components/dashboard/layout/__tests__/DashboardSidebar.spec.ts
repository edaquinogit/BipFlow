import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import DashboardSidebar from '../DashboardSidebar.vue'

const stores = [
  {
    id: 1,
    name: 'Loja A',
    slug: 'loja-a',
    whatsapp_phone: '5511999999999',
    is_active: true,
    receipt_exchange_policy: '',
    receipt_paper_format: '80mm' as const,
  },
  {
    id: 2,
    name: 'Loja B',
    slug: 'loja-b',
    whatsapp_phone: '5511888888888',
    is_active: true,
    receipt_exchange_policy: '',
    receipt_paper_format: '80mm' as const,
  },
]

describe('DashboardSidebar', () => {
  it('renders all dashboard destinations and forwards store selection', async () => {
    const wrapper = mount(DashboardSidebar, {
      props: {
        stores,
        selectedStore: stores[0],
        isStoreLoading: false,
      },
      global: {
        stubs: {
          RouterLink: {
            props: ['to'],
            template: '<a><slot /></a>',
          },
        },
      },
    })

    const navigationLinks = wrapper.findAll('nav[aria-label="Navegacao principal"] a')
    expect(navigationLinks).toHaveLength(7)
    expect(wrapper.text()).toContain('Visao geral')
    expect(wrapper.text()).toContain('Configuracoes')

    await wrapper.find('select').setValue('loja-b')
    expect(wrapper.emitted('select-store')?.[0]).toEqual(['loja-b'])
  })
})
