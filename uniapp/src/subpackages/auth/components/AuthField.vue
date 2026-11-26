<template>
  <view class="flex flex-col gap-1.5">
    <text class="text-sm font-medium text-ink">{{ label }}</text>
    <view class="flex flex-row items-center gap-2">
      <view :class="inputWrapperClasses">
        <input
          v-if="isPassword"
          v-model="localValue"
          password
          :cursor-spacing="24"
          :maxlength="maxlength"
          :placeholder="placeholder"
          placeholder-class="text-subtle"
          :disabled="disabled"
          :confirm-type="confirmType"
          class="h-[88rpx] min-h-[88rpx] flex-1 bg-transparent text-sm text-ink"
          @focus="handleFocus"
          @blur="handleBlur"
          @confirm="handleConfirm"
        />
        <input
          v-else
          v-model="localValue"
          :type="inputType"
          :cursor-spacing="24"
          :maxlength="maxlength"
          :placeholder="placeholder"
          placeholder-class="text-subtle"
          :disabled="disabled"
          :confirm-type="confirmType"
          class="h-[88rpx] min-h-[88rpx] flex-1 bg-transparent text-sm text-ink"
          @focus="handleFocus"
          @blur="handleBlur"
          @confirm="handleConfirm"
        />
      </view>
      <slot name="suffix" />
    </view>
    <text v-if="error" class="text-xs leading-normal text-danger">{{ error }}</text>
    <text v-else-if="hint" class="text-xs leading-normal text-subtle">{{ hint }}</text>
  </view>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'

defineOptions({
  options: {
    virtualHost: true,
    styleIsolation: 'shared',
  },
})

type InputType = 'text' | 'number' | 'idcard' | 'digit'
type ConfirmType = 'done' | 'next' | 'send' | 'search' | 'go'

interface Props {
  modelValue: string
  label: string
  placeholder?: string
  isPassword?: boolean
  inputType?: InputType
  maxlength?: number
  error?: string
  hint?: string
  disabled?: boolean
  confirmType?: ConfirmType
}

const props = withDefaults(defineProps<Props>(), {
  placeholder: '',
  isPassword: false,
  inputType: 'text',
  maxlength: 140,
  error: '',
  hint: '',
  disabled: false,
  confirmType: 'done',
})

const emit = defineEmits<{
  'update:modelValue': [value: string]
  focus: []
  blur: []
  confirm: []
}>()

const isFocused = ref(false)

const localValue = computed({
  get: () => props.modelValue,
  set: (value: string) => {
    emit('update:modelValue', value)
  },
})

const inputWrapperClasses = computed(() => [
  'flex min-h-[88rpx] min-w-0 flex-1 flex-row items-center rounded-xl border bg-surface-pure px-3.5 transition-colors',
  props.error ? 'border-danger' : isFocused.value ? 'border-focus' : 'border-line-warm',
  props.disabled ? 'opacity-60' : '',
])

interface InputConfirmEvent {
  detail?: {
    value?: unknown
  }
}

function handleFocus(): void {
  isFocused.value = true
  emit('focus')
}

function handleBlur(): void {
  isFocused.value = false
  emit('blur')
}

function handleConfirm(event: InputConfirmEvent): void {
  const confirmedValue = event?.detail?.value
  if (typeof confirmedValue === 'string' && confirmedValue !== props.modelValue) {
    emit('update:modelValue', confirmedValue)
  }
  emit('confirm')
}
</script>
