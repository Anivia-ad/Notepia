<template>
  <view class="w-full min-w-0">
    <view v-if="!processedContent" class="py-2">
      <text class="text-sm leading-relaxed text-subtle">该笔记暂未编写正文内容</text>
    </view>
    <MpHtml
      v-else
      :content="processedContent"
      :markdown="true"
      :scroll-table="true"
      :preview-img="true"
      :copy-link="true"
      :set-title="false"
      :selectable="selectable"
      :tag-style="activeTagStyle"
    />
  </view>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { preprocessMarkdownContent } from '../utils/markdownPreprocess'
import MpHtml from './mp-html/mp-html.vue'

defineOptions({
  options: {
    virtualHost: true,
    styleIsolation: 'shared',
  },
})

export type MarkdownRendererVariant = 'article' | 'preview' | 'ai-message'

interface Props {
  content: string
  variant?: MarkdownRendererVariant
  selectable?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  variant: 'article',
  selectable: true,
})

const ARTICLE_TAG_STYLE: Record<string, string> = {
  p: 'font-size:30rpx;color:var(--color-ink,#141413);line-height:1.65;margin:0 0 24rpx 0;word-break:break-word',
  h1: 'font-size:38rpx;font-weight:500;line-height:1.3;color:var(--color-ink,#141413);margin:36rpx 0 20rpx 0;padding-bottom:12rpx;border-bottom:1px solid var(--color-border-warm,#e8e6dc)',
  h2: 'font-size:34rpx;font-weight:500;line-height:1.3;color:var(--color-ink,#141413);margin:32rpx 0 18rpx 0;padding-bottom:10rpx;border-bottom:1px solid var(--color-border-warm,#e8e6dc)',
  h3: 'font-size:31rpx;font-weight:500;line-height:1.3;color:var(--color-ink,#141413);margin:28rpx 0 14rpx 0',
  h4: 'font-size:30rpx;font-weight:500;line-height:1.3;color:var(--color-ink,#141413);margin:24rpx 0 12rpx 0',
  h5: 'font-size:28rpx;font-weight:500;line-height:1.35;color:var(--color-ink,#141413);margin:20rpx 0 10rpx 0',
  h6: 'font-size:26rpx;font-weight:500;line-height:1.35;color:var(--color-muted,#5e5d59);margin:18rpx 0 10rpx 0',
  ul: 'font-size:30rpx;line-height:1.65;color:var(--color-ink,#141413);padding-left:36rpx;margin:0 0 24rpx 0',
  ol: 'font-size:30rpx;line-height:1.65;color:var(--color-ink,#141413);padding-left:36rpx;margin:0 0 24rpx 0',
  li: 'font-size:30rpx;line-height:1.65;color:var(--color-ink,#141413);margin:0 0 10rpx 0;word-break:break-word',
  blockquote:
    'background-color:var(--color-canvas,#f5f4ed);border-left:6rpx solid var(--color-brand,#c96442);border-radius:0 12rpx 12rpx 0;padding:20rpx 24rpx;margin:0 0 24rpx 0;color:var(--color-muted,#5e5d59)',
  pre: 'background-color:var(--color-border,#f0eee6);border:1px solid var(--color-border-warm,#e8e6dc);border-radius:24rpx;padding:24rpx;margin:12rpx 0 24rpx 0;font-family:Consolas,Monaco,monospace;font-size:25rpx;line-height:1.55;color:var(--color-ink,#141413);overflow-x:auto;white-space:pre',
  table: 'width:100%;border-collapse:collapse;margin:0 0 24rpx 0;font-size:28rpx',
  th: 'background-color:var(--color-surface-sand,#e8e6dc);color:var(--color-ink,#141413);font-weight:500;padding:16rpx 20rpx;border:1px solid var(--color-border-warm,#e8e6dc);text-align:left',
  td: 'padding:16rpx 20rpx;border:1px solid var(--color-border-warm,#e8e6dc);color:var(--color-ink,#141413)',
  img: 'max-width:100%;height:auto;border-radius:24rpx;margin:20rpx 0;display:block',
  a: 'color:var(--color-brand,#c96442);text-decoration:underline;word-break:break-all',
  hr: 'border:none;border-top:1px solid var(--color-border-warm,#e8e6dc);margin:28rpx 0',
  strong: 'font-weight:600;color:var(--color-ink,#141413)',
}

const AI_MESSAGE_TAG_STYLE: Record<string, string> = {
  ...ARTICLE_TAG_STYLE,
  p: 'font-size:28rpx;color:var(--color-ink,#141413);line-height:1.6;margin:0 0 16rpx 0;word-break:break-word',
  h1: 'font-size:32rpx;font-weight:500;line-height:1.3;color:var(--color-ink,#141413);margin:18rpx 0 12rpx 0;padding-bottom:8rpx;border-bottom:1px solid var(--color-border-warm,#e8e6dc)',
  h2: 'font-size:30rpx;font-weight:500;line-height:1.3;color:var(--color-ink,#141413);margin:16rpx 0 10rpx 0;padding-bottom:8rpx;border-bottom:1px solid var(--color-border-warm,#e8e6dc)',
  h3: 'font-size:28rpx;font-weight:500;line-height:1.3;color:var(--color-ink,#141413);margin:14rpx 0 8rpx 0',
  h4: 'font-size:28rpx;font-weight:500;line-height:1.3;color:var(--color-ink,#141413);margin:12rpx 0 8rpx 0',
  ul: 'font-size:28rpx;line-height:1.6;color:var(--color-ink,#141413);padding-left:30rpx;margin:0 0 16rpx 0',
  ol: 'font-size:28rpx;line-height:1.6;color:var(--color-ink,#141413);padding-left:30rpx;margin:0 0 16rpx 0',
  li: 'font-size:28rpx;line-height:1.6;color:var(--color-ink,#141413);margin:0 0 8rpx 0;word-break:break-word',
  blockquote:
    'background-color:var(--color-canvas,#f5f4ed);border-left:6rpx solid var(--color-brand,#c96442);border-radius:0 12rpx 12rpx 0;padding:14rpx 18rpx;margin:0 0 16rpx 0;color:var(--color-muted,#5e5d59)',
  pre: 'background-color:var(--color-border,#f0eee6);border:1px solid var(--color-border-warm,#e8e6dc);border-radius:20rpx;padding:20rpx;margin:10rpx 0 16rpx 0;font-family:Consolas,Monaco,monospace;font-size:24rpx;line-height:1.55;color:var(--color-ink,#141413);overflow-x:auto;white-space:pre',
  th: 'background-color:var(--color-surface-sand,#e8e6dc);color:var(--color-ink,#141413);font-weight:500;padding:12rpx 16rpx;border:1px solid var(--color-border-warm,#e8e6dc);text-align:left',
  td: 'padding:12rpx 16rpx;border:1px solid var(--color-border-warm,#e8e6dc);color:var(--color-ink,#141413)',
}

const processedContent = computed(() => preprocessMarkdownContent(props.content))

const activeTagStyle = computed(() =>
  props.variant === 'ai-message' ? AI_MESSAGE_TAG_STYLE : ARTICLE_TAG_STYLE,
)
</script>
