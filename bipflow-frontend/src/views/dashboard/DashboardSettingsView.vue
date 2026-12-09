<script setup lang="ts">
import { computed, nextTick, ref, type Component } from 'vue';
import {
  BanknotesIcon,
  BuildingStorefrontIcon,
  CheckIcon,
  ChevronDownIcon,
  IdentificationIcon,
  PaintBrushIcon,
  PhoneIcon,
  PrinterIcon,
  ShieldCheckIcon,
  TagIcon,
  TruckIcon,
  XMarkIcon,
} from '@heroicons/vue/24/outline';
import { useDialogA11y } from '@/composables/useDialogA11y';
import CategoriesTab from '@/components/dashboard/settings/CategoriesTab.vue';
import CommerceSettingsTab from '@/components/dashboard/settings/CommerceSettingsTab.vue';
import DeliveryRegionsTab from '@/components/dashboard/settings/DeliveryRegionsTab.vue';
import MerchantProfileTab from '@/components/dashboard/settings/MerchantProfileTab.vue';
import ReceiptSettingsTab from '@/components/dashboard/settings/ReceiptSettingsTab.vue';
import SecurityTab from '@/components/dashboard/settings/SecurityTab.vue';
import StorefrontAppearanceTab from '@/components/dashboard/settings/StorefrontAppearanceTab.vue';
import StoresTab from '@/components/dashboard/settings/StoresTab.vue';
import WhatsappTab from '@/components/dashboard/settings/WhatsappTab.vue';

type SettingsTab =
  | 'perfil'
  | 'categorias'
  | 'vendas'
  | 'frete'
  | 'whatsapp'
  | 'lojas'
  | 'recibo'
  | 'seguranca'
  | 'aparencia';

type SettingsGroup = 'Loja' | 'Vendas e atendimento' | 'Acesso';

const TABS: {
  value: SettingsTab;
  label: string;
  icon: typeof TagIcon;
  component: Component;
  group: SettingsGroup;
}[] = [
  { value: 'perfil', label: 'Perfil da loja', icon: IdentificationIcon, component: MerchantProfileTab, group: 'Loja' },
  { value: 'categorias', label: 'Categorias', icon: TagIcon, component: CategoriesTab, group: 'Loja' },
  { value: 'aparencia', label: 'Aparencia da vitrine', icon: PaintBrushIcon, component: StorefrontAppearanceTab, group: 'Loja' },
  { value: 'vendas', label: 'Vendas online', icon: BanknotesIcon, component: CommerceSettingsTab, group: 'Vendas e atendimento' },
  { value: 'frete', label: 'Frete', icon: TruckIcon, component: DeliveryRegionsTab, group: 'Vendas e atendimento' },
  { value: 'whatsapp', label: 'WhatsApp', icon: PhoneIcon, component: WhatsappTab, group: 'Vendas e atendimento' },
  { value: 'lojas', label: 'Lojas', icon: BuildingStorefrontIcon, component: StoresTab, group: 'Loja' },
  { value: 'recibo', label: 'Recibo', icon: PrinterIcon, component: ReceiptSettingsTab, group: 'Vendas e atendimento' },
  { value: 'seguranca', label: 'Seguranca', icon: ShieldCheckIcon, component: SecurityTab, group: 'Acesso' },
];

const activeTab = ref<SettingsTab>('perfil');
const isSectionPickerOpen = ref(false);
const sectionPickerButtonRef = ref<HTMLButtonElement | null>(null);
const sectionSheetRef = ref<HTMLElement | null>(null);
const sectionSheetCloseButtonRef = ref<HTMLButtonElement | null>(null);

const activeTabDetails = computed(() => {
  const tab = TABS.find((item) => item.value === activeTab.value);
  if (!tab) {
    throw new Error(`No settings tab configured for "${activeTab.value}"`);
  }
  return tab;
});

const groupedTabs = computed(() => {
  const groups: SettingsGroup[] = ['Loja', 'Vendas e atendimento', 'Acesso'];
  return groups.map((group) => ({
    label: group,
    tabs: TABS.filter((tab) => tab.group === group),
  }));
});

const closeSectionPicker = (): void => {
  isSectionPickerOpen.value = false;
  void nextTick(() => sectionPickerButtonRef.value?.focus());
};

const selectMobileTab = (tab: SettingsTab): void => {
  activeTab.value = tab;
  closeSectionPicker();
};

useDialogA11y(
  isSectionPickerOpen,
  closeSectionPicker,
  sectionSheetRef,
  sectionSheetCloseButtonRef,
);
</script>

<template>
  <div>
    <header>
      <p class="text-xs font-bold uppercase tracking-[0.12em] text-bip-muted">Operação</p>
      <h1 class="mt-1 text-2xl font-black tracking-tight text-[#05050A]">Configurações</h1>
      <p class="mt-1 text-sm text-bip-muted">Gerencie sua loja e os canais de venda.</p>
    </header>

    <button
      ref="sectionPickerButtonRef"
      type="button"
      aria-label="Escolher seção de configurações"
      aria-haspopup="dialog"
      :aria-expanded="isSectionPickerOpen"
      :aria-controls="isSectionPickerOpen ? 'settings-section-sheet' : undefined"
      class="mt-5 flex min-h-14 w-full items-center justify-between rounded-xl border border-[#E5E7EB] bg-white px-4 py-3 text-left shadow-sm md:hidden"
      @click="isSectionPickerOpen = true"
    >
      <span class="flex min-w-0 items-center gap-3">
        <component :is="activeTabDetails.icon" class="h-5 w-5 shrink-0 text-[#111827]" aria-hidden="true" />
        <span class="min-w-0">
          <span class="block text-xs text-bip-muted">Seção atual</span>
          <span class="block truncate text-sm font-bold text-[#05050A]">{{ activeTabDetails.label }}</span>
        </span>
      </span>
      <ChevronDownIcon class="h-5 w-5 shrink-0 text-bip-muted" aria-hidden="true" />
    </button>

    <nav
      role="tablist"
      aria-label="Secoes de configuracao"
      class="mt-6 hidden flex-wrap items-center gap-1 rounded-2xl border border-[#E5E7EB] bg-zinc-100 p-2 md:inline-flex"
    >
      <button
        v-for="tab in TABS"
        :key="tab.value"
        type="button"
        :data-cy="`settings-tab-${tab.value}`"
        role="tab"
        :aria-selected="activeTab === tab.value"
        class="flex min-h-11 items-center gap-2 rounded-xl px-3 py-2 text-xs font-bold transition-colors"
        :class="activeTab === tab.value ? 'bg-[#111827] text-white shadow-sm' : 'text-bip-muted hover:bg-white hover:text-[#05050A]'"
        @click="activeTab = tab.value"
      >
        <component :is="tab.icon" class="h-4 w-4" aria-hidden="true" />
        {{ tab.label }}
      </button>
    </nav>

    <component :is="activeTabDetails.component" class="mt-5 md:mt-8" />

    <div v-if="isSectionPickerOpen" class="fixed inset-0 z-[60] md:hidden">
      <button
        type="button"
        class="absolute inset-0 h-full w-full bg-[#05050A]/45"
        aria-label="Fechar seções de configuração"
        @click="closeSectionPicker"
      />

      <section
        id="settings-section-sheet"
        ref="sectionSheetRef"
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-section-sheet-title"
        class="absolute inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto rounded-t-2xl border border-bip-line bg-white pb-6 shadow-2xl"
      >
        <div class="sticky top-0 z-10 border-b border-bip-line bg-white px-5 pb-3 pt-3">
          <div class="mx-auto mb-3 h-1 w-10 rounded-full bg-zinc-300" aria-hidden="true" />
          <div class="flex items-center justify-between gap-4">
            <div>
              <h2 id="settings-section-sheet-title" class="text-lg font-bold text-[#05050A]">
                Seções de configuração
              </h2>
              <p class="mt-0.5 text-sm text-bip-muted">Escolha o que deseja ajustar.</p>
            </div>
            <button
              ref="sectionSheetCloseButtonRef"
              type="button"
              aria-label="Fechar seções de configuração"
              class="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-bip-line text-bip-muted"
              @click="closeSectionPicker"
            >
              <XMarkIcon class="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div class="space-y-5 px-4 pt-4">
          <section v-for="group in groupedTabs" :key="group.label">
            <h3 class="px-2 text-xs font-bold uppercase tracking-[0.1em] text-bip-muted">
              {{ group.label }}
            </h3>
            <div class="mt-2 space-y-1">
              <button
                v-for="tab in group.tabs"
                :key="tab.value"
                type="button"
                :aria-pressed="activeTab === tab.value"
                class="flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-semibold transition-colors"
                :class="activeTab === tab.value ? 'bg-[#F3F4F6] text-[#05050A]' : 'text-[#4B5563] hover:bg-zinc-50'"
                @click="selectMobileTab(tab.value)"
              >
                <component :is="tab.icon" class="h-5 w-5 shrink-0" aria-hidden="true" />
                <span class="flex-1">{{ tab.label }}</span>
                <CheckIcon
                  v-if="activeTab === tab.value"
                  class="h-5 w-5 shrink-0 text-[#111827]"
                  aria-hidden="true"
                />
              </button>
            </div>
          </section>
        </div>
      </section>
    </div>
  </div>
</template>
