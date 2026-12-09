import { describe, expect, it } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import DashboardSettingsView from '../DashboardSettingsView.vue';

const mountSettings = () =>
  mount(DashboardSettingsView, {
    global: {
      stubs: {
        CategoriesTab: true,
        CommerceSettingsTab: true,
        DeliveryRegionsTab: true,
        MerchantProfileTab: true,
        ReceiptSettingsTab: true,
        SecurityTab: true,
        StorefrontAppearanceTab: true,
        StoresTab: true,
        WhatsappTab: true,
      },
    },
  });

describe('DashboardSettingsView', () => {
  it('opens the mobile section sheet and switches the active settings panel', async () => {
    const wrapper = mountSettings();

    await wrapper.get('[aria-label="Escolher seção de configurações"]').trigger('click');
    const sheet = wrapper.get('[role="dialog"]');

    expect(sheet.text()).toContain('Vendas e atendimento');

    const categoriesButton = sheet
      .findAll('button')
      .find((button) => button.text().includes('Categorias'));
    expect(categoriesButton).toBeDefined();
    await categoriesButton!.trigger('click');
    await flushPromises();

    expect(wrapper.find('[role="dialog"]').exists()).toBe(false);
    expect(wrapper.get('[aria-label="Escolher seção de configurações"]').text()).toContain('Categorias');
  });

  it('closes the mobile section sheet with Escape', async () => {
    const wrapper = mountSettings();

    await wrapper.get('[aria-label="Escolher seção de configurações"]').trigger('click');
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await flushPromises();

    expect(wrapper.find('[role="dialog"]').exists()).toBe(false);
  });
});
