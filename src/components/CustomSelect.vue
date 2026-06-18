<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { Check, ChevronsUpDown } from '@lucide/vue'

export interface SelectOption {
  value: string
  label: string
  meta?: string
}

const props = defineProps<{
  modelValue: string
  options: SelectOption[]
  placeholder?: string
  label?: string
}>()

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

const open = ref(false)
const root = ref<HTMLElement>()

const selected = computed(() => props.options.find((option) => option.value === props.modelValue))

function choose(value: string) {
  emit('update:modelValue', value)
  open.value = false
}

function handleClickOutside(event: MouseEvent) {
  if (!root.value?.contains(event.target as Node)) open.value = false
}

onMounted(() => document.addEventListener('click', handleClickOutside))
onBeforeUnmount(() => document.removeEventListener('click', handleClickOutside))
</script>

<template>
  <div ref="root" class="custom-select">
    <span v-if="label" class="custom-select-label">{{ label }}</span>
    <button
      class="select-trigger"
      :class="{ open }"
      type="button"
      :aria-expanded="open"
      @click.stop="open = !open"
    >
      <span>
        <strong>{{ selected?.label ?? placeholder ?? 'Select' }}</strong>
        <small v-if="selected?.meta">{{ selected.meta }}</small>
      </span>
      <ChevronsUpDown :size="16" stroke-width="2.2" />
    </button>

    <div v-if="open" class="select-content" role="listbox">
      <button
        v-for="option in options"
        :key="option.value"
        class="select-option"
        :class="{ selected: option.value === modelValue }"
        type="button"
        role="option"
        :aria-selected="option.value === modelValue"
        @click="choose(option.value)"
      >
        <span>
          <strong>{{ option.label }}</strong>
          <small v-if="option.meta">{{ option.meta }}</small>
        </span>
        <Check v-if="option.value === modelValue" :size="16" stroke-width="2.4" />
      </button>
    </div>
  </div>
</template>

<style scoped>
.custom-select {
  position: relative;
  display: grid;
  gap: 0.45rem;
  min-width: 0;
}

.custom-select-label {
  color: #5f5f59;
  font-size: 0.75rem;
  font-weight: 760;
}

.select-trigger,
.select-option {
  width: 100%;
  border: 1px solid #c9c7bd;
  border-radius: 7px;
  background: #fbfaf6;
  color: #22221f;
  min-height: 2.75rem;
  padding: 0.68rem 0.75rem;
  text-align: left;
}

.select-trigger {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}

.select-trigger.open,
.select-trigger:hover {
  border-color: #5f5f59;
  background: #f0eee7;
}

.select-trigger span,
.select-option span {
  display: grid;
  gap: 0.12rem;
  min-width: 0;
}

.select-trigger strong,
.select-option strong {
  overflow: hidden;
  color: inherit;
  font-size: 0.9rem;
  font-weight: 760;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.select-trigger small,
.select-option small {
  overflow: hidden;
  color: #696963;
  font-size: 0.73rem;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.select-content {
  position: absolute;
  top: calc(100% + 0.35rem);
  right: 0;
  left: 0;
  z-index: 20;
  max-height: 18rem;
  overflow: auto;
  border: 1px solid #b7b4aa;
  border-radius: 7px;
  background: #fffefa;
  padding: 0.35rem;
  box-shadow: 0 18px 48px rgba(48, 47, 43, 0.16);
}

.select-option {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  border-color: transparent;
  background: transparent;
}

.select-option:hover,
.select-option.selected {
  background: #ebe8df;
  color: #11110f;
}
</style>
