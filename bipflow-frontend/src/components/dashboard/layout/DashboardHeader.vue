<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import {
  ArrowLeftOnRectangleIcon,
  Bars3Icon,
  XMarkIcon,
} from '@heroicons/vue/24/outline';
import { buildStoreBranding } from '@/composables/useStoreBranding';
import type { Store } from '@/types/store';
import DashboardHeaderBranding from './DashboardHeaderBranding.vue';
import DashboardHeaderStorefrontMenu from './DashboardHeaderStorefrontMenu.vue';
import DashboardMobileNav from './DashboardMobileNav.vue';
import { DASHBOARD_NAV_ITEMS } from './dashboardNavigation';

const props = withDefaults(defineProps<{
  userName: string | null
  stores?: Store[]
  selectedStore?: Store | null
  isStoreLoading?: boolean
  storefrontPath?: string
  isStorefrontLinkReady?: boolean
}>(), {
  stores: () => [],
  selectedStore: null,
  isStoreLoading: false,
  storefrontPath: '/produtos',
  isStorefrontLinkReady: true,
});

const emit = defineEmits<{
  'select-store': [storeSlug: string]
  logout: []
}>();

const isMobileNavOpen = ref(false);
const isWelcomeVisible = ref(import.meta.env.MODE === 'test');

const welcomeState = computed(() => {
  const hour = new Date().getHours();

  if (hour < 12) {
    return {
      greeting: 'Bom dia',
      periodLabel: 'Turno da manha',
      emoji: '🌤️',
      prompt: 'Vamos organizar os pedidos de hoje.',
    };
  }

  if (hour < 18) {
    return {
      greeting: 'Boa tarde',
      periodLabel: 'Turno da tarde',
      emoji: '☀️',
      prompt: 'Tudo pronto para manter o fluxo estavel.',
    };
  }

  return {
    greeting: 'Boa noite',
    periodLabel: 'Turno da noite',
    emoji: '🌙',
    prompt: 'Fechamos o dia com consistencia.',
  };
});

const welcomeMessage = computed(() => {
  const { greeting, prompt } = welcomeState.value;

  return props.userName ? `${greeting}, ${props.userName}. ${prompt}` : `${greeting}. ${prompt}`;
});

onMounted(() => {
  requestAnimationFrame(() => {
    isWelcomeVisible.value = true;
  });
});

const activeBranding = computed(() => buildStoreBranding(props.selectedStore));

function closeMobileNav(): void {
  isMobileNavOpen.value = false;
}

function handleMobileStoreSelect(storeSlug: string): void {
  emit('select-store', storeSlug);
  closeMobileNav();
}
</script>

<template>
  <header class="sticky top-0 z-50 border-b border-bip-line bg-white/95 shadow-[0_6px_22px_-20px_rgba(5,5,10,0.35)] backdrop-blur-xl">
    <div class="mx-auto max-w-7xl px-4 py-3 sm:px-6 sm:py-2.5 lg:py-2">
      <div class="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
        <div class="flex min-w-0 items-center">
          <DashboardHeaderBranding :branding="activeBranding" />

        </div>

        <div class="flex w-full min-w-0 items-center justify-end gap-2 lg:w-auto lg:flex-nowrap">
          <DashboardHeaderStorefrontMenu
            :storefront-path="storefrontPath"
            :is-ready="isStorefrontLinkReady"
          />

          <div
            class="welcome-card hidden min-w-0 max-w-full flex-col items-end rounded-xl border border-white/65 bg-white/48 px-3.5 py-1.5 shadow-[0_10px_28px_-24px_rgba(5,5,10,0.45)] backdrop-blur-md xl:flex xl:max-w-[19rem] xl:px-3 xl:py-1"
          >
            <span class="hidden text-3xs font-black uppercase tracking-[0.24em] text-bip-muted xl:block">
              {{ welcomeState.periodLabel }}
            </span>

            <Transition name="welcome-text" appear>
              <span
                v-if="isWelcomeVisible"
                class="w-full max-w-[15rem] whitespace-normal break-words text-right text-[clamp(0.75rem,0.7rem+0.25vw,0.95rem)] font-semibold leading-snug text-bip-black sm:max-w-[22rem] xl:max-w-[22rem]"
              >
                {{ welcomeState.emoji }} {{ welcomeMessage }}
              </span>
            </Transition>
          </div>

          <button
            type="button"
            class="hidden h-10 w-10 items-center justify-center rounded-xl border border-bip-line bg-white text-bip-muted transition-all duration-200 hover:-translate-y-0.5 hover:border-bip-rose/40 hover:bg-bip-blush hover:text-bip-rose focus:outline-none focus:ring-2 focus:ring-bip-blush active:scale-[0.98] lg:flex"
            aria-label="Finalizar sessao"
            title="Finalizar sessao"
            @click="emit('logout')"
          >
            <ArrowLeftOnRectangleIcon class="h-5 w-5" />
          </button>

          <button
            type="button"
            class="group inline-flex h-10 w-10 items-center justify-center rounded-xl border border-bip-line bg-white text-bip-muted transition-all duration-200 hover:-translate-y-0.5 hover:border-bip-rose/40 hover:bg-bip-blush hover:text-bip-rose focus:outline-none focus:ring-2 focus:ring-bip-blush active:scale-[0.98] lg:hidden"
            :aria-expanded="isMobileNavOpen"
            aria-label="Abrir menu de navegacao"
            @click="isMobileNavOpen = !isMobileNavOpen"
          >
            <Bars3Icon v-if="!isMobileNavOpen" class="h-5 w-5 transition-transform group-hover:scale-110" />
            <XMarkIcon v-else class="h-5 w-5" />
          </button>
        </div>
      </div>

    </div>

    <DashboardMobileNav
      :items="DASHBOARD_NAV_ITEMS"
      :is-open="isMobileNavOpen"
      :stores="stores"
      :selected-store="selectedStore"
      :is-store-loading="isStoreLoading"
      @close="closeMobileNav"
      @select-store="handleMobileStoreSelect"
      @logout="emit('logout')"
    />
  </header>
</template>

<style scoped>
.mobile-nav-enter-active,
.mobile-nav-leave-active {
  transition: opacity 0.16s ease;
}

.mobile-nav-enter-from,
.mobile-nav-leave-to {
  opacity: 0;
}

.welcome-text-enter-active,
.welcome-text-appear-active {
  transition: opacity 220ms ease, transform 260ms ease;
}

.welcome-text-enter-from,
.welcome-text-appear-from {
  opacity: 0;
  transform: translateY(4px);
}

.welcome-text-enter-to,
.welcome-text-appear-to {
  opacity: 1;
  transform: translateY(0);
}

nav::-webkit-scrollbar {
  height: 4px;
}

nav::-webkit-scrollbar-thumb {
  background: #d1d5db;
  border-radius: 9999px;
}
</style>
