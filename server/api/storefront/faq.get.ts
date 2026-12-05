// The FAQ of the shop (api/storefront/faq.php), all its themes or one (`topic`, t_…), in the language of the page.
export default defineEventHandler(async (event) => {
  const { lang } = langOf(event)
  const topic = /^t_[a-z0-9]{4,16}$/.test(String(getQuery(event).topic ?? '')) ? String(getQuery(event).topic) : ''
  const answer = await digipart(event, 'faq.php', { LanguageIsoCode: lang, Topic: topic }).catch(() => null)
  return { Topics: faqTopics(answer?.Topics) }
})
