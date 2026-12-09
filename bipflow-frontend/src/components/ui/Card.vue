<script setup lang="ts">
withDefaults(defineProps<{
  as?: string;
  overflowHidden?: boolean;
}>(), {
  as: 'section',
  overflowHidden: false,
});
</script>

<template>
  <component
    :is="as"
    class="rounded-2xl border border-bip-line bg-white p-5 shadow-card"
    :class="overflowHidden ? 'relative overflow-hidden' : ''"
  >
    <slot />
  </component>
</template>
