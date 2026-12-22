<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Copy, RefreshCw } from '@lucide/vue'
import TranslationLanguagePicker from './TranslationLanguagePicker.vue'
import type { SupportedLanguage, TranslationResult } from '../services/translation.types'

const { t } = useI18n()

const props = defineProps<{
  originalText: string
  /** The sentence the selected word came from. */
  context?: string | null
  loading: boolean
  error: string | null
  result: TranslationResult | null
  targetLang: string
  languages: readonly SupportedLanguage[]
}>()

const emit = defineEmits<{
  changeLanguage: [code: string]
  retry: []
  copy: []
  translateContext: []
}>()

const contextParts = computed(() => {
  const context = props.context
  if (!context || context === props.originalText) return null
  const at = context.indexOf(props.originalText)
  if (at < 0) return null
  return { before: context.slice(0, at), word: props.originalText, after: context.slice(at + props.originalText.length) }
})

function handleLangChange(code: string) {
  emit('changeLanguage', code)
}
</script>

<template>
  <div class="p-4 flex flex-col gap-3 min-w-0">
    <!-- Original text -->
    <div>
      <p class="text-[10px] font-medium uppercase tracking-wide text-muted-foreground mb-1">{{ t('reader.translation.original') }}</p>
      <div class="max-h-20 overflow-y-auto">
        <p class="text-sm text-foreground leading-relaxed break-words">{{ originalText }}</p>
      </div>
      <div v-if="contextParts" class="mt-2">
        <p class="max-h-20 overflow-y-auto text-xs text-muted-foreground leading-relaxed break-words">
          {{ contextParts.before }}<mark class="bg-transparent font-semibold text-foreground">{{ contextParts.word }}</mark
          >{{ contextParts.after }}
        </p>
        <button type="button" class="mt-1 text-xs font-medium text-primary hover:underline" @click="emit('translateContext')">
          {{ t('reader.translation.translateSentence') }}
        </button>
      </div>
    </div>

    <div class="border-t border-border" />

    <!-- Translation area -->
    <div>
      <p class="text-[10px] font-medium uppercase tracking-wide text-muted-foreground mb-1">{{ t('reader.translation.translation') }}</p>

      <div v-if="loading" class="flex items-center gap-2 py-2">
        <div class="w-4 h-4 rounded-full border-2 border-primary border-t-transparent animate-spin shrink-0" />
        <span class="text-sm text-muted-foreground">{{ t('reader.translation.translating') }}</span>
      </div>

      <div v-else-if="error" class="py-2">
        <p class="text-sm text-destructive mb-2">{{ error }}</p>
        <button class="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors" @click="emit('retry')">
          <RefreshCw :size="12" />
          {{ t('reader.retry') }}
        </button>
      </div>

      <div v-else-if="result" class="max-h-32 overflow-y-auto">
        <p class="text-sm text-foreground leading-relaxed break-words">{{ result.translatedText }}</p>
      </div>

      <div v-else class="py-2">
        <p class="text-sm text-muted-foreground italic">{{ t('reader.translation.noTranslation') }}</p>
      </div>
    </div>

    <!-- Bottom row: language selector | provider chip | copy button -->
    <div class="flex items-center gap-2 pt-1 border-t border-border">
      <TranslationLanguagePicker :modelValue="targetLang" :languages="languages" @update:modelValue="handleLangChange" />

      <span v-if="result" class="shrink-0 px-2 py-0.5 rounded-full text-[10px] font-medium bg-secondary text-secondary-foreground whitespace-nowrap">
        {{ t('reader.translation.viaProvider', { provider: result.provider }) }}
      </span>

      <button
        v-if="result"
        class="shrink-0 flex items-center justify-center w-7 h-7 rounded-xs hover:bg-muted transition-colors text-muted-foreground hover:text-foreground"
        :title="t('reader.translation.copyTranslation')"
        @click="emit('copy')"
      >
        <Copy :size="14" />
      </button>
    </div>
  </div>
</template>
