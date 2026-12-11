// The blog and the FAQ of the shop as the pages draw them: plain fields, checked addresses (the API of Digipart is trusted, but a picture or a link is only kept when it is one).
const line = (value: unknown, max: number) => String(value ?? '').replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, max)
const https = (value: unknown) => (/^https?:\/\/[^\s]+$/.test(String(value ?? '')) ? String(value) : '')
const slugOk = (value: unknown) => /^[\p{L}\p{N}_-]{1,190}$/u.test(String(value ?? ''))

/** The address of the blog, of one of its categories, of an article, in the language of the page. */
export function blogUrl(prefix: string, lang: string, kind: 'home' | 'category' | 'post' | 'tag', slug = ''): string {
  if (kind === 'home') { return prefix + '/blog' }
  if (kind === 'tag') { return prefix + '/blog/tag/' + slug }
  return prefix + '/blog/' + (kind === 'category' ? (lang === 'fr' ? 'categorie/' : 'category/') : '') + slug
}

export function blogCards(list: unknown, prefix: string, lang: string): any[] {
  return (Array.isArray(list) ? list : []).filter((p: any) => p && slugOk(p.Slug)).map((p: any) => ({
    Id: Number(p.IdPost) || 0, Title: line(p.Title, 255), Slug: String(p.Slug), Url: blogUrl(prefix, lang, 'post', String(p.Slug)), Excerpt: line(p.Excerpt, 500), Cover: https(p.Cover), Author: line(p.Author, 120),
    Featured: !!p.Featured, Tags: blogTags(p.Tags, prefix, lang), Date: /^\d{4}-\d{2}-\d{2}$/.test(String(p.Date)) ? String(p.Date) : '',
    Category: p.Category && slugOk(p.Category.Slug) ? { Title: line(p.Category.Title, 120), Slug: String(p.Category.Slug), Url: blogUrl(prefix, lang, 'category', String(p.Category.Slug)) } : null,
  }))
}

/** The tags of an article or of the blog, each with its address (/blog/tag/<slug>). */
export function blogTags(list: unknown, prefix: string, lang: string): any[] {
  return (Array.isArray(list) ? list : []).filter((t: any) => t && slugOk(t.Slug)).slice(0, 60).map((t: any) => ({ Title: line(t.Title, 40), Slug: String(t.Slug), Url: blogUrl(prefix, lang, 'tag', String(t.Slug)), Count: Number(t.Count) || 0 }))
}

export function blogCategories(list: unknown, prefix: string, lang: string): any[] {
  return (Array.isArray(list) ? list : []).filter((c: any) => c && slugOk(c.Slug)).map((c: any) => ({ Title: line(c.Title, 120), Slug: String(c.Slug), Url: blogUrl(prefix, lang, 'category', String(c.Slug)), Count: Number(c.Count) || 0,
    Slugs: Object.fromEntries(Object.entries(c.Slugs || {}).filter(([iso, slug]) => /^[a-z]{2,3}$/.test(iso) && slugOk(slug))) }))
}

export function faqTopics(list: unknown): any[] {
  return (Array.isArray(list) ? list : []).map((t: any) => ({
    Id: line(t?.Id, 20), Title: line(t?.Title, 200),
    // the answer is HTML cleaned by Digipart (an allow-list of tags) when it is saved and when the API gives it
    Questions: (Array.isArray(t?.Questions) ? t.Questions : []).map((q: any) => ({ Id: line(q?.Id, 20), Question: line(q?.Question, 400), Answer: String(q?.Answer || '').slice(0, 20000) })).filter((q: any) => q.Question),
  })).filter((t: any) => t.Questions.length)
}
