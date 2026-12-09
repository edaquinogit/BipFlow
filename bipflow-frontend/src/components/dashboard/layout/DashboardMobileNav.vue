<template>
  <Transition name="mobile-nav">
    <nav
      v-if="isOpen"
      aria-label="Secoes do dashboard (mobile)"
      class="max-h-[calc(100dvh-5rem)] overflow-y-auto border-t border-bip-line bg-white px-4 py-4 shadow-lg lg:hidden sm:px-6"
    >
      <div class="mb-4 rounded-xl bg-bip-blush/50 p-3">
        <DashboardStoreSelect
          :stores="stores"
          :selected-store="selectedStore"
          :is-store-loading="isStoreLoading"
          @select-store="emit('select-store', $event)"
        />
      </div>

      <RouterLink
        v-for="item in items"
        :key="item.label"
        :to="item.to"
        class="flex min-h-11 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-bip-muted transition-colors hover:bg-bip-blush hover:text-bip-black"
        active-class="bg-bip-black text-white hover:bg-bip-black hover:text-white"
        exact-active-class="bg-bip-black text-white hover:bg-bip-black hover:text-white"
        @click="closeMenu"
      >
        <component :is="item.icon" aria-hidden="true" class="h-[18px] w-[18px]" />
        {{ item.label }}
      </RouterLink>

      <button
        type="button"
        class="mt-3 flex min-h-11 w-full items-center gap-3 rounded-xl border border-bip-line px-3 py-2.5 text-sm font-semibold text-bip-muted transition-colors hover:bg-bip-blush hover:text-bip-black"
        @click="logout"
      >
        <ArrowLeftOnRectangleIcon class="h-5 w-5" />
        Finalizar sessao
      </button>
    </nav>
  </Transition>
</template>

<script setup lang="ts">
import { ArrowLeftOnRectangleIcon } from '@heroicons/vue/24/outline';
import type { Store } from '@/types/store';
import type { DashboardNavigationItem } from './dashboardNavigation';
import DashboardStoreSelect from './DashboardStoreSelect.vue';

withDefaults(defineProps<{
  items: DashboardNavigationItem[];
  isOpen: boolean;
  stores?: Store[];
  selectedStore?: Store | null;
  isStoreLoading?: boolean;
}>(), {
  items: () => [],
  isOpen: false,
  stores: () => [],
  selectedStore: null,
  isStoreLoading: false,
});

const emit = defineEmits<{
  (event: 'close'): void;
  (event: 'logout'): void;
  (event: 'select-store', value: string): void;
}>();

const closeMenu = (): void => emit('close');
const logout = (): void => emit('logout');
</script>
