<script setup lang="ts">
import type { Component } from 'vue';

interface Props {
  label: string;
  value: string | number;
  icon: Component;
  color?: 'indigo' | 'orange' | 'emerald' | 'rose' | 'amber' | 'cyan';
  clickable?: boolean;
}

// Default values seguindo Clean Code
const props = withDefaults(defineProps<Props>(), {
  color: 'indigo',
  clickable: false,
});

const emit = defineEmits<{ click: [] }>();

// Mapeamento de cores para manter o CSS limpo no template
const colorMap = {
  indigo: 'text-bip-rose bg-bip-blush border-bip-rose/20',
  orange: 'text-amber-700 bg-amber-50 border-amber-200',
  emerald: 'text-emerald-700 bg-emerald-50 border-emerald-200',
  rose: 'text-bip-rose bg-bip-blush border-bip-rose/20',
  amber: 'text-amber-700 bg-amber-50 border-amber-200',
  cyan: 'text-cyan-700 bg-cyan-50 border-cyan-200',
};
</script>

<template>
  <component
    :is="clickable ? 'button' : 'div'"
    :type="clickable ? 'button' : undefined"
    :role="clickable ? undefined : 'group'"
    :aria-label="`${label}: ${value}`"
    class="group relative min-h-32 overflow-hidden rounded-2xl border border-bip-line bg-white p-4 text-left shadow-sm transition-colors hover:border-bip-rose/30 hover:shadow-card-hover"
    :class="clickable ? 'cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bip-black focus-visible:ring-offset-2' : ''"
    @click="clickable && emit('click')"
  >
    <div class="absolute -right-10 -top-10 h-32 w-32 rounded-full bg-bip-rose/[0.06] opacity-0 blur-3xl transition-opacity duration-700 group-hover:opacity-100"></div>

    <div class="relative z-10 flex items-center gap-3">
      <div :class="['rounded-xl border p-2.5 shadow-sm', colorMap[props.color]]">
        <component :is="icon" class="w-5 h-5" aria-hidden="true" />
      </div>

      <p class="text-xs font-bold uppercase tracking-[0.08em] text-bip-muted">{{ label }}</p>
    </div>

    <span class="relative z-10 mt-2 block text-3xl font-black italic tracking-tighter text-bip-black">
      {{ value }}
    </span>
  </component>
</template>
