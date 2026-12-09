<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { useCurrentStore } from '@/composables/useCurrentStore';
import { useCurrentUser } from '@/composables/useCurrentUser';
import { useToast } from '@/composables/useToast';
import { authService } from '@/services/auth.service';

import DashboardHeader from '@/components/dashboard/layout/DashboardHeader.vue';
import DashboardSidebar from '@/components/dashboard/layout/DashboardSidebar.vue';

const {
  stores,
  selectedStore,
  storefrontPath,
  loading: isCurrentStoreLoading,
  error: currentStoreError,
  fetchCurrentStore,
  selectStore,
} = useCurrentStore();
const { currentUserName, fetchCurrentUser } = useCurrentUser();
const { success } = useToast();
const router = useRouter();
const isDashboardScopeReady = ref(false);
const isStorefrontLinkReady = computed(() => (
  isDashboardScopeReady.value && Boolean(selectedStore.value?.slug)
));

const handleSelectStore = (storeSlug: string): void => {
  if (storeSlug === selectedStore.value?.slug) {
    return;
  }

  selectStore(storeSlug);
  success('Loja ativa atualizada.');
};

const handleLogout = async (): Promise<void> => {
  await authService.logout();
};

onMounted(async () => {
  const canAccessDashboard = await fetchCurrentUser();

  if (!canAccessDashboard) {
    await router.replace('/403');
    return;
  }

  await fetchCurrentStore();
  isDashboardScopeReady.value = true;
});
</script>

<template>
  <div class="min-h-screen bg-bip-soft font-sans text-bip-black antialiased selection:bg-bip-blush" data-cy="dashboard-view">
    <DashboardHeader
      :user-name="currentUserName"
      :stores="stores"
      :selected-store="selectedStore"
      :is-store-loading="isCurrentStoreLoading"
      :storefront-path="isStorefrontLinkReady ? storefrontPath : ''"
      :is-storefront-link-ready="isStorefrontLinkReady"
      @select-store="handleSelectStore"
      @logout="handleLogout"
    />

    <div class="mx-auto flex max-w-[1600px]">
      <DashboardSidebar
        :stores="stores"
        :selected-store="selectedStore"
        :is-store-loading="isCurrentStoreLoading"
        @select-store="handleSelectStore"
      />

      <div class="min-w-0 flex-1">
        <div
          v-if="currentStoreError"
          class="mx-auto mt-5 w-full max-w-7xl px-4 sm:px-6 lg:px-8"
        >
          <div class="rounded-xl border border-warning-border bg-warning-soft px-4 py-3 text-sm font-semibold text-warning">
            {{ currentStoreError }}
          </div>
        </div>

        <main
          v-if="isDashboardScopeReady"
          class="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8"
        >
          <RouterView />
        </main>
      </div>
    </div>
  </div>
</template>
