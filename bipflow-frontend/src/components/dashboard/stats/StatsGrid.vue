<script setup lang="ts">
import type { Component } from 'vue';
import { useRouter } from 'vue-router';
import StatCard from './StatCard.vue';
import StatSkeleton from './StatSkeleton.vue';
import RevenueCard from './RevenueCard.vue';
import {
  ShoppingBagIcon,
  ExclamationTriangleIcon
} from '@heroicons/vue/24/outline';
import { DashboardRoutes } from '@/router/dashboard.routes';

// Contrato de Interface (BipFlow Standard)
interface InventoryStats {
  totalItems: number;
  lowStockCount: number;
}

defineProps<{
  stats: InventoryStats | null;
  revenue: string | number;
  revenueComparison?: number | null;
  // Online-sales foundation: confirmed-money vs pending split, so the volume
  // number above it is never read as "revenue received".
  revenueSubtitle?: string | null;
  revenueError?: string | null;
  isLoading: boolean;
}>();

const emit = defineEmits<{ openStockAlerts: [] }>();

const router = useRouter();

const goToProducts = (): void => {
  router.push({ name: DashboardRoutes.Products });
};
</script>

<template>
  <section
    aria-label="Indicadores da loja"
    :aria-busy="isLoading"
    class="stats-grid"
  >
    <template v-if="isLoading">
      <span class="sr-only col-span-full" role="status">Carregando indicadores da loja</span>
      <StatSkeleton v-for="i in 3" :key="i" aria-hidden="true" />
    </template>

    <template v-else>
      <StatCard
        label="Itens em estoque"
        :value="stats?.totalItems ?? 0"
        :icon="ShoppingBagIcon as Component"
        color="rose"
        clickable
        @click="goToProducts"
      />

      <StatCard
        label="Alertas criticos"
        :value="stats?.lowStockCount ?? 0"
        :icon="ExclamationTriangleIcon as Component"
        color="orange"
        clickable
        @click="emit('openStockAlerts')"
      />

      <div class="stats-grid-revenue">
        <RevenueCard
          :value="revenue"
          :comparison="revenueComparison ?? null"
          :subtitle="revenueSubtitle ?? null"
        />
      </div>
      <p
        v-if="revenueError"
        role="alert"
        class="stats-grid-error rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm leading-6 text-rose-900"
      >
        {{ revenueError }}
      </p>
    </template>
  </section>
</template>

<style scoped>
.stats-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 1rem;
}

.stats-grid-error {
  grid-column: 1 / -1;
}

@media (min-width: 640px) {
  .stats-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .stats-grid-revenue {
    grid-column: 1 / -1;
  }
}

@media (min-width: 1152px) {
  .stats-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 1.5rem;
  }

  .stats-grid-revenue {
    grid-column: auto;
  }
}
</style>
