<script setup lang="ts">
import { ref } from 'vue'
import { FEEDBACK_EMAIL, FEEDBACK_MAX_LENGTH, buildFeedback, buildFeedbackMail, readFeedbackUrl } from '~/utils/feedback'

const { locale, messages } = useLocale()
const { copyText } = useClipboard()
const place = readFeedbackUrl(useRuntimeConfig().public.feedbackUrl)

const text = ref('')
const notice = ref('')

function write(): string {
  return buildFeedback(text.value, { width: window.innerWidth, height: window.innerHeight, locale: locale.value, browser: navigator.userAgent })
}

async function send(): Promise<void> {
  const { subject, paste, pasteMail, noMail } = messages.value.feedback
  const body = write()
  const mail = place ? null : buildFeedbackMail(subject, body)
  trackEvent('feedback_sent', { way: place ? 'link' : 'mail' })
  if (mail) {
    notice.value = noMail
    window.location.href = mail
    return
  }
  // Too long for a link, or going to a chat room or a form: it travels by clipboard.
  // The window opens first, while the browser still counts this as the visitor's own tap.
  if (place) window.open(place, '_blank', 'noopener')
  const isCopied = await copyText(body)
  notice.value = isCopied ? (place ? paste : pasteMail) : noMail
  if (!place) window.location.href = buildFeedbackMail(subject, '') ?? ''
}

async function copy(): Promise<void> {
  if (!(await copyText(write()))) return
  notice.value = place ? messages.value.feedback.paste : messages.value.feedback.copied
  trackEvent('feedback_sent', { way: 'copy' })
}
</script>

<template>
  <section class="card feedback" aria-labelledby="feedback-title">
    <h3 id="feedback-title">{{ messages.feedback.title }}</h3>
    <p>{{ messages.feedback.body }}</p>
    <textarea v-model="text" rows="3" :maxlength="FEEDBACK_MAX_LENGTH" :placeholder="messages.feedback.placeholder" :aria-label="messages.feedback.title" />
    <div class="fold__row">
      <button class="button button--main button--small" type="button" :disabled="!text.trim()" @click="send">{{ place ? messages.feedback.open : messages.feedback.send }}</button>
      <button class="button button--small" type="button" :disabled="!text.trim()" @click="copy">{{ messages.feedback.copy }}</button>
    </div>
    <p v-if="notice" class="feedback__notice" role="status">{{ notice.replace('{email}', FEEDBACK_EMAIL) }}</p>
    <small>{{ messages.feedback.device }}</small>
  </section>
</template>
