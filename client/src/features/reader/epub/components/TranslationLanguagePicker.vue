<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Check, ChevronsUpDown, Search } from '@lucide/vue'
import { ListboxContent, ListboxFilter, ListboxItem, ListboxRoot, type ListboxItemSelectEvent } from 'reka-ui'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import type { SupportedLanguage } from '../services/translation.types'

const props = defineProps<{
  modelValue: string
  languages: readonly SupportedLanguage[]
}>()

const emit = defineEmits<{
  'update:modelValue': [code: string]
}>()

const { t, locale } = useI18n()

const open = ref(false)
const query = ref('')

// Intl resolves the bare tag to plain "Chinese", which reads as the parent of both scripts.
const DISPLAY_TAGS: Record<string, string> = { zh: 'zh-Hans', 'zh-TW': 'zh-Hant' }

function normalize(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLocaleLowerCase()
}

const options = computed(() => {
  const display = new Intl.DisplayNames([locale.value], { type: 'language', fallback: 'none' })
  const collator = new Intl.Collator(locale.value)
  return props.languages
    .map(({ code, name }) => {
      const label = (locale.value !== 'en' && display.of(DISPLAY_TAGS[code] ?? code)) || name
      return { code, label, searchText: normalize(`${label} ${name}`) }
    })
    .sort((a, b) => collator.compare(a.label, b.label))
})

const matches = computed(() => {
  const needle = normalize(query.value.trim())
  if (!needle) {
    const current = options.value.filter((option) => option.code === props.modelValue)
    return [...current, ...options.value.filter((option) => option.code !== props.modelValue)]
  }
  return options.value.filter((option) => option.searchText.includes(needle) || option.code.toLowerCase() === needle)
})

const selectedLabel = computed(() => options.value.find((option) => option.code === props.modelValue)?.label ?? props.modelValue)

watch(open, () => {
  query.value = ''
})

function handleSelect(event: ListboxItemSelectEvent<string>) {
  // The parent owns the target; selecting the current one again must not clear it.
  event.preventDefault()
  const code = event.detail.value
  open.value = false
  if (code && code !== props.modelValue) emit('update:modelValue', code)
}
</script>

<template>
  <Popover v-model:open="open">
    <PopoverTrigger as-child>
      <button
        type="button"
        class="flex flex-1 min-w-0 items-center gap-1 text-xs bg-muted text-foreground rounded-xs px-2 py-1 border border-border focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer"
        :aria-label="t('reader.translation.targetLanguage', { language: selectedLabel })"
        :title="selectedLabel"
      >
        <span class="min-w-0 flex-1 truncate text-start">{{ selectedLabel }}</span>
        <ChevronsUpDown :size="12" class="shrink-0 text-muted-foreground" aria-hidden="true" />
      </button>
    </PopoverTrigger>
    <PopoverContent align="start" :collision-padding="8" class="z-[63] w-64 max-w-[calc(100vw-16px)] p-0">
      <ListboxRoot :model-value="modelValue" highlight-on-hover class="flex flex-col">
        <label class="flex items-center gap-2 border-b border-border px-3">
          <Search :size="14" class="shrink-0 text-muted-foreground" aria-hidden="true" />
          <ListboxFilter
            v-model="query"
            auto-focus
            :placeholder="t('reader.translation.searchLanguages')"
            :aria-label="t('reader.translation.searchLanguages')"
            class="h-9 min-w-0 flex-1 bg-transparent text-base text-foreground outline-none placeholder:text-muted-foreground sm:text-sm"
          />
        </label>
        <ListboxContent class="max-h-56 overflow-y-auto overscroll-contain p-1 outline-none">
          <ListboxItem
            v-for="option in matches"
            :key="option.code"
            :value="option.code"
            class="flex min-h-8 cursor-pointer items-center gap-2 rounded-sm px-2 text-sm text-foreground outline-none select-none data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground max-sm:min-h-10"
            @select="handleSelect"
          >
            <span class="min-w-0 flex-1 truncate">{{ option.label }}</span>
            <Check v-if="option.code === modelValue" :size="14" class="shrink-0 text-primary" aria-hidden="true" />
          </ListboxItem>
          <p v-if="matches.length === 0" class="px-2 py-4 text-center text-sm text-muted-foreground">
            {{ t('reader.translation.noLanguageMatch', { query: query.trim() }) }}
          </p>
        </ListboxContent>
      </ListboxRoot>
    </PopoverContent>
  </Popover>
</template>
