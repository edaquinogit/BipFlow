<script setup lang="ts">
import type { Store } from '@/types/store'
import DashboardStoreSelect from './DashboardStoreSelect.vue'
import { DASHBOARD_NAV_ITEMS } from './dashboardNavigation'

withDefaults(defineProps<{
  stores: Store[]
  selectedStore?: Store | null
  isStoreLoading: boolean
}>(), {
  stores: () => [],
  selectedStore: null,
  isStoreLoading: false,
})

const emit = defineEmits<{
  (event: 'select-store', value: string): void
}>()
</script>

<template>
  <aside class="hidden w-64 shrink-0 border-r border-bip-line bg-white lg:block">
    <div class="sticky top-16 flex h-[calc(100vh-4rem)] flex-col gap-7 overflow-y-auto px-4 py-6">
      <DashboardStoreSelect
        :stores="stores"
        :selected-store="selectedStore"
        :is-store-loading="isStoreLoading"
        @select-store="emit('select-store', $event)"
      />

      <nav aria-label="Navegacao principal" class="space-y-1">
        <p class="mb-3 px-3 text-[10px] font-extrabold uppercase tracking-[0.18em] text-bip-muted">
          Operacao
        </p>
        <RouterLink
          v-for="item in DASHBOARD_NAV_ITEMS"
          :key="item.label"
          :to="item.to"
          class="group flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-semibold text-bip-muted transition-colors hover:bg-bip-blush hover:text-bip-black"
          active-class="bg-bip-black text-white shadow-sm hover:bg-bip-black hover:text-white"
          exact-active-class="bg-bip-black text-white shadow-sm hover:bg-bip-black hover:text-white"
        >
          <component :is="item.icon" aria-hidden="true" class="h-[18px] w-[18px] shrink-0" />
          <span>{{ item.label }}</span>
        </RouterLink>
      </nav>
    </div>
  </aside>
</template>
