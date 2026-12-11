<script setup lang="ts">
// What an address of the site shows (the two pages of the engine use it): the home page, or a content page of the shop drawn with the design of its page template.
const route = useRoute()
const site = inject<Ref<any>>('sfSite')!
const fresh = useState<number>('sf-fresh', () => 0)   // changed by the site builder after each save of a draft: the page is read anew (app/plugins/builder.client.ts)
const { data: loaded, error } = await useFetch<any>('/api/storefront/view', {
  query: { fresh: computed(() => fresh.value || undefined), rest: computed(() => site.value?.Route?.Rest || ''), lang: computed(() => site.value?.Route?.LanguageIsoCode || ''), prefix: computed(() => site.value?.Route?.Prefix || ''), preview: computed(() => (typeof route.query.preview === 'string' ? route.query.preview : '')),
    page: computed(() => (typeof route.query.page === 'string' ? route.query.page : '')), q: computed(() => (typeof route.query.q === 'string' ? route.query.q : '')), attr: computed(() => (typeof route.query.attr === 'string' ? route.query.attr : '')), min: computed(() => (typeof route.query.min === 'string' ? route.query.min : '')), max: computed(() => (typeof route.query.max === 'string' ? route.query.max : '')), sort: computed(() => (typeof route.query.sort === 'string' ? route.query.sort : '')), tab: computed(() => (typeof route.query.tab === 'string' ? route.query.tab : '')), promo: computed(() => (typeof route.query.promo === 'string' ? route.query.promo : '')) },
  key: computed(() => viewKey(route)),
})
// an address that is nothing of the site: the page « Page introuvable » of the site builder is drawn (the answer stays a 404 for the search engines); only when even that cannot be read is the error page shown
const missing = ref<any>(null)
if (error.value?.statusCode === 404) {
  // an old address the shop sent elsewhere (Sites > Redirections of Digipart): 301 or 302 to the new one, before any « Page introuvable »
  const moved = await $fetch<any>('/api/storefront/redirect', { query: { path: route.fullPath } }).catch(() => null)
  if (moved?.To) { await navigateTo(moved.To, { redirectCode: moved.Code === 302 ? 302 : 301, external: /^https?:\/\//.test(moved.To) }) }
  const { data: notFound } = await useFetch<any>('/api/storefront/view', { query: { notfound: '1', lang: computed(() => site.value?.Route?.LanguageIsoCode || ''), prefix: computed(() => site.value?.Route?.Prefix || ''), preview: computed(() => (typeof route.query.preview === 'string' ? route.query.preview : '')) }, key: 'sf-404-' + route.fullPath })
  if (notFound.value) { missing.value = notFound.value; if (import.meta.server) { setResponseStatus(useRequestEvent()!, 404) } }
}
const view = computed(() => loaded.value || missing.value)
if (error.value && !missing.value) { throw createError({ statusCode: error.value.statusCode || 500, statusMessage: error.value.statusCode === 404 ? 'Page introuvable' : 'Le site est momentanément indisponible', fatal: true }) }
provide('sfPage', computed(() => view.value?.Page || null))
provide('sfProduct', computed(() => view.value?.Product || null))
provide('sfLook', computed(() => (view.value?.Kind === 'look' ? view.value.Look : null)))
provide('sfBlog', computed(() => (view.value?.Kind === 'blog' ? view.value.Blog : null)))
provide('sfLookbook', computed(() => (view.value?.Kind === 'lookbook' ? view.value.Lookbook : null)))
provide('sfBlogPost', computed(() => (view.value?.Kind === 'blog_post' ? view.value.BlogPost : null)))   // the section « Shop the look » of the site builder draws it
// the bar of a preview (app.vue) opens in Digipart what this page shows: the product, or the category and its staging
const adminLinks = useState<{ Label: string, Path: string }[]>('sf-admin-links', () => [])
watchEffect(() => {
  const v = view.value
  adminLinks.value = v?.Kind === 'product' && v.Product?.Id ? [{ Label: 'Modifier le produit', Path: 'product/edit&idProduct=' + v.Product.Id }]
    : v?.Kind === 'blog_post' && v.BlogPost?.Id ? [{ Label: "Modifier l'article", Path: 'storefront/blogpost&idMarketPlace=' + (site.value?.IdMarketPlace || '') + '&idPost=' + v.BlogPost.Id }]
    : v?.Kind === 'faq' ? [{ Label: 'Modifier la FAQ', Path: 'storefront/faq&idMarketPlace=' + (site.value?.IdMarketPlace || '') }]
    : v?.Kind === 'catalog' && v.Category?.Id ? [{ Label: 'Mise en scène', Path: 'category/stage&idCategory=' + v.Category.Id }, { Label: 'Modifier la catégorie', Path: 'category/edit&idCategory=' + v.Category.Id }]
    : []
})
// the page may have been drawn a few minutes ago: the stock of the product is read again as it opens (a size sold out since is shown sold out)
onMounted(() => { if (view.value?.Kind === 'product' && view.value.Product) { refreshStock([view.value.Product]) } })
// the trackers of the shop are told what the page shows, once per page (app/composables/useTrack.ts); the popups know the product of the page (SfPopups.vue)
const track = useTrack()
const shownProduct = useState<number>('sf-view-product', () => 0)
let told = ''
const tell = () => {
  const v = view.value, key = route.fullPath + '|' + (v?.Kind || '')
  shownProduct.value = v?.Kind === 'product' ? Number(v.Product?.Id) || 0 : 0
  if (!v || key === told) { return }
  told = key
  if (v.Kind === 'product' && v.Product) { track.viewItem(v.Product) }
  else if (v.Kind === 'catalog' && v.Listing?.Products?.length) { track.viewList(String(v.Category?.Name || ''), v.Listing.Products) }
  else if (v.Kind === 'search' && typeof route.query.q === 'string' && route.query.q) { track.search(route.query.q) }
}
onMounted(() => { tell(); watch(view, tell) })
provide('sfSearch', computed(() => (view.value?.Kind === 'search' ? view.value.Search : null)))
provide('sfCatalog', computed(() => (view.value?.Kind === 'catalog' ? { Category: view.value.Category, Listing: view.value.Listing } : null)))
const w = useWords()
// ---- for the search engines and the social networks: the one address of the page, the same page in the other languages, how it looks when shared, and what it is (a product, a path) ----
const origin = computed(() => site.value?.Origin || useRequestURL().origin)   // the address the visitor wrote (behind a proxy the request itself names another)
const prefixOf = (iso: string) => (iso !== site.value?.DefaultLanguageIsoCode || site.value?.UrlPrefix === 'always' ? '/' + iso : '')
const rest = computed(() => site.value?.Route?.Rest || '')
// the path of this page in each language of the site (without the language part); null = not a page to index
const paths = computed<Record<string, string> | null>(() => {
  const isos: string[] = (site.value?.Languages || []).map((l: any) => l.LanguageIsoCode), kind = view.value?.Kind, here = site.value?.Route?.LanguageIsoCode || 'fr'
  const all = (path: string) => Object.fromEntries(isos.map(iso => [iso, path]))
  const known = (alternates: Record<string, string> | undefined, own: string) => { const out: Record<string, string> = { [here]: own }; for (const iso of isos) { if (alternates?.[iso]) { out[iso] = alternates[iso] } } return out }
  if (kind === 'home') { return all('') }
  if (kind === 'product') { return known(view.value.Product.Alternates, view.value.Product.Canonical || rest.value) }
  if (kind === 'catalog') { return known(view.value.Category.Alternates, rest.value) }
  if (kind === 'page') { return known(view.value.Page?.Slugs, rest.value) }
  if (kind === 'lookbook') { return known(view.value.Lookbook.Alternates, rest.value) }
  if (kind === 'lookbooks') { return known(view.value.Lookbooks.Alternates, rest.value) }
  if (kind === 'brand') { return known(view.value.Brand.Alternates, rest.value) }
  if (kind === 'brands') { return known(undefined, rest.value) }
  if (kind === 'look') { return known(undefined, rest.value) }
  if (kind === 'blog') { return known(view.value.Blog.Alternates, rest.value) }
  if (kind === 'blog_post') { return known(view.value.BlogPost.Alternates, rest.value) }
  if (kind === 'creator' || kind === 'creators') { return all(rest.value) }   // the same address in every language
  if (kind === 'faq') { return known(undefined, rest.value) }
  return null
})
// the same page in each language, for the language switch: the indexed pages above, and the pages of the engine whose address is a French or an English word
const FIXED: [string, string][] = [['panier', 'cart'], ['commande/merci', 'checkout/thanks'], ['commande', 'checkout'], ['favoris', 'wishlist'], ['recherche', 'search'], ['pays-et-langue', 'country-and-language'], ['marques', 'brands'], ['parrainage', 'referral'], ['compte', 'account']]
const switchPaths = computed<Record<string, string> | null>(() => {
  const isos: string[] = (site.value?.Languages || []).map((l: any) => l.LanguageIsoCode)
  const pair = FIXED.find(([fr, en]) => [fr, en].some(word => rest.value === word || rest.value.startsWith(word + '/')))
  if (!pair) { return paths.value }
  const tail = rest.value.slice((rest.value.startsWith(pair[0]) ? pair[0] : pair[1]).length)
  return Object.fromEntries(isos.map(iso => [iso, (iso === 'fr' ? pair[0] : pair[1]) + tail]))
})
const langPaths = useState<{ paths: Record<string, string> | null, query: string }>('sf-lang-paths', () => ({ paths: null, query: '' }))
watch([switchPaths, () => route.fullPath], () => { const q = route.fullPath.indexOf('?'); langPaths.value = { paths: switchPaths.value, query: q >= 0 && view.value?.Kind !== 'product' ? route.fullPath.slice(q) : '' } }, { immediate: true })
const address = (iso: string, path: string) => origin.value + prefixOf(iso) + (path ? '/' + path : (prefixOf(iso) ? '' : '/'))
const canonical = computed(() => { const here = site.value?.Route?.LanguageIsoCode || 'fr'; const page = Number(route.query.page) > 1 && ['catalog', 'blog'].includes(view.value?.Kind) ? '?page=' + Number(route.query.page) : ''; return paths.value ? address(here, paths.value[here] ?? rest.value) + page : '' })
const shareImage = computed(() => view.value?.Product?.Images?.[0] || view.value?.BlogPost?.Cover || view.value?.Creator?.Banner || view.value?.Creator?.Avatar || site.value?.Preferences?.SocialImage || '')
const structured = computed(() => {
  const list: any[] = []
  const product = view.value?.Kind === 'product' ? view.value.Product : null
  if (product && product.PriceState === 'ok' && product.Price > 0) {
    list.push({ '@context': 'https://schema.org', '@type': 'Product', name: product.Name, sku: product.Reference || undefined, image: product.Images.slice(0, 6), description: String(product.SeoDescription || product.DescriptionShort || '').replace(/<[^>]+>/g, ' ').trim().slice(0, 500) || undefined, brand: product.Brand ? { '@type': 'Brand', name: product.Brand } : undefined,
      offers: { '@type': 'Offer', url: canonical.value, priceCurrency: product.Currency, price: product.Price.toFixed(2), availability: 'https://schema.org/' + (product.Available ? 'InStock' : 'OutOfStock') } })
  }
  const creator = view.value?.Kind === 'creator' ? view.value.Creator : null
  if (creator) { list.push({ '@context': 'https://schema.org', '@type': 'ProfilePage', dateModified: creator.DateUpd ? creator.DateUpd.replace(' ', 'T') : undefined, mainEntity: { '@type': 'Person', name: creator.Name, description: creator.SeoDescription || undefined, image: creator.Avatar || undefined, url: canonical.value, sameAs: creator.Socials.map((s: any) => s.Url) } }) }
  if (view.value?.Kind === 'home') { list.push({ '@context': 'https://schema.org', '@type': 'WebSite', name: site.value?.Name, url: canonical.value }) }
  const post = view.value?.Kind === 'blog_post' ? view.value.BlogPost : null
  if (post) {
    list.push({ '@context': 'https://schema.org', '@type': 'BlogPosting', headline: post.Title, description: post.SeoDescription || undefined, image: post.Cover ? [post.Cover] : undefined, datePublished: post.Date || undefined, dateModified: post.DateUpd ? post.DateUpd.replace(' ', 'T') : undefined,
      author: post.Author ? { '@type': 'Person', name: post.Author } : { '@type': 'Organization', name: site.value?.Name }, publisher: { '@type': 'Organization', name: site.value?.Name }, mainEntityOfPage: canonical.value })
  }
  // the questions of the FAQ, as the search engines read them
  if (view.value?.Kind === 'faq') {
    list.push({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: view.value.Faq.Topics.flatMap((t: any) => t.Questions).slice(0, 100).map((q: any) => ({ '@type': 'Question', name: q.Question, acceptedAnswer: { '@type': 'Answer', text: q.Answer } })) })
  }
  if (view.value?.Kind === 'catalog') { list.push({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: w('Accueil'), item: address(site.value?.Route?.LanguageIsoCode || 'fr', '') }, ...(view.value.Category.Links?.Parent ? [{ '@type': 'ListItem', position: 2, name: view.value.Category.Links.Parent.Name, item: origin.value + view.value.Category.Links.Parent.Url }] : []), { '@type': 'ListItem', position: view.value.Category.Links?.Parent ? 3 : 2, name: view.value.Category.Name, item: canonical.value.split('?')[0] }] }) }
  return list
})
useHead(() => {
  if (!paths.value || site.value?.Preview) { return {} }
  const title = view.value?.Creator?.SeoTitle || view.value?.Product?.SeoTitle || view.value?.Category?.SeoTitle || view.value?.Category?.Name || view.value?.Page?.SeoTitle || view.value?.Lookbook?.SeoTitle || view.value?.Brand?.SeoTitle || view.value?.BlogPost?.SeoTitle || site.value?.Preferences?.HomeTitle || site.value?.Name || ''
  const description = view.value?.Creator?.SeoDescription || view.value?.Product?.SeoDescription || view.value?.Category?.SeoDescription || view.value?.Page?.SeoDescription || view.value?.Lookbook?.SeoDescription || view.value?.Brand?.SeoDescription || view.value?.BlogPost?.SeoDescription || site.value?.Preferences?.HomeDescription || ''
  const languages = Object.keys(paths.value)
  return {
    link: [{ rel: 'canonical', href: canonical.value },
      ...(site.value?.Preferences?.Hreflang !== false && languages.length > 1 ? [...languages.map(iso => ({ rel: 'alternate', hreflang: iso, href: address(iso, paths.value![iso]) })), { rel: 'alternate', hreflang: 'x-default', href: address(site.value.DefaultLanguageIsoCode in paths.value ? site.value.DefaultLanguageIsoCode : languages[0], paths.value[site.value.DefaultLanguageIsoCode] ?? paths.value[languages[0]]) }] : [])],
    meta: [{ property: 'og:type', content: view.value?.Kind === 'product' ? 'product' : view.value?.Kind === 'blog_post' ? 'article' : 'website' }, { property: 'og:site_name', content: site.value?.Name || '' }, { property: 'og:title', content: title }, { property: 'og:description', content: description }, { property: 'og:url', content: canonical.value },
      ...(shareImage.value ? [{ property: 'og:image', content: shareImage.value }, { name: 'twitter:card', content: 'summary_large_image' }] : [])],
    script: structured.value.map(item => ({ type: 'application/ld+json', innerHTML: JSON.stringify(item).replace(/</g, '\\u003c') })),
  }
})
// the pictures come from the media host of the shop: its connection is opened while the page is read, before the first picture is asked for
const mediaOrigin = computed(() => {
  const first = view.value?.Product?.Images?.[0] || view.value?.Category?.Listing?.Products?.[0]?.Images?.[0] || site.value?.Logo?.Src || ''
  try { const origin = new URL(first).origin; return origin !== site.value?.Origin ? origin : '' } catch { return '' }
})
useHead(() => ({ link: mediaOrigin.value ? [{ rel: 'preconnect', href: mediaOrigin.value, crossorigin: 'anonymous' }, { rel: 'dns-prefetch', href: mediaOrigin.value }] : [] }))
const prefs = computed(() => site.value?.Preferences || {})
useHead(() => view.value?.Kind === 'product'
  ? { title: view.value.Product.SeoTitle, meta: [{ name: 'description', content: view.value.Product.SeoDescription || view.value.Product.DescriptionShort }] }
  : view.value?.Kind === 'catalog'
  ? { title: (view.value.Category.SeoTitle || view.value.Category.Name) + (view.value.Listing.Page > 1 ? ' – ' + w('Page {a}', { a: view.value.Listing.Page }) : ''), meta: [{ name: 'description', content: view.value.Category.SeoDescription }],
      // the pages of a category, linked to each other (the address of each one is its own: ?page=n)
      link: [...(view.value.Listing.Page > 1 ? [{ rel: 'prev', href: canonical.value.replace(/\?page=\d+$/, '') + (view.value.Listing.Page > 2 ? '?page=' + (view.value.Listing.Page - 1) : '') }] : []),
        ...(view.value.Listing.Page < view.value.Listing.Pages && !view.value.Listing.Sort && !view.value.Listing.Filters?.Attributes?.length && !view.value.Listing.Filters?.Max ? [{ rel: 'next', href: canonical.value.replace(/\?page=\d+$/, '') + '?page=' + (view.value.Listing.Page + 1) }] : [])] }
  : view.value?.Kind === 'lookbook'
  ? { title: view.value.Lookbook.SeoTitle, meta: [{ name: 'description', content: view.value.Lookbook.SeoDescription }] }
  : view.value?.Kind === 'brand'
  ? { title: view.value.Brand.SeoTitle, meta: [{ name: 'description', content: view.value.Brand.SeoDescription }] }
  : view.value?.Kind === 'look'
  ? { title: 'Shop the look · ' + view.value.Look.Product.Name, meta: [{ name: 'description', content: view.value.Look.Product.SeoDescription || view.value.Look.Product.DescriptionShort }] }
  : view.value?.Kind === 'lookbooks'
  ? { title: (view.value.Lookbooks.Category ? view.value.Lookbooks.Category.Title + ' · ' : '') + w('Lookbooks') }
  : view.value?.Kind === 'brands'
  ? { title: w('Nos marques') }
  : view.value?.Kind === 'creator'
  ? { title: view.value.Creator.SeoTitle, meta: [{ name: 'description', content: view.value.Creator.SeoDescription }] }
  : view.value?.Kind === 'creators'
  ? { title: w('Nos créateurs'), meta: [{ name: 'description', content: w('Leurs looks, leurs pièces favorites, leur façon de les porter.') }] }
  : view.value?.Kind === 'creator_studio' || view.value?.Kind === 'creator_join'
  ? { title: w(view.value.Kind === 'creator_join' ? 'Devenir créateur' : 'Espace créateur'), meta: [{ name: 'robots', content: 'noindex' }] }
  : view.value?.Kind === 'blog_post'
  ? { title: view.value.BlogPost.SeoTitle, meta: [{ name: 'description', content: view.value.BlogPost.SeoDescription }] }
  : view.value?.Kind === 'blog'
  ? { title: (view.value.Blog.Tag ? '#' + view.value.Blog.Tag.Title + ' · ' : view.value.Blog.Category ? view.value.Blog.Category.Title + ' · ' : '') + w('Le blog') + (view.value.Blog.Page > 1 ? ' – ' + w('Page {a}', { a: view.value.Blog.Page }) : ''), meta: [{ name: 'description', content: (view.value.Blog.Posts[0]?.Excerpt || '') }],
      link: [...(view.value.Blog.Page > 1 ? [{ rel: 'prev', href: canonical.value.replace(/\?page=\d+$/, '') + (view.value.Blog.Page > 2 ? '?page=' + (view.value.Blog.Page - 1) : '') }] : []), ...(view.value.Blog.Page < view.value.Blog.Pages ? [{ rel: 'next', href: canonical.value.replace(/\?page=\d+$/, '') + '?page=' + (view.value.Blog.Page + 1) }] : [])] }
  : view.value?.Kind === 'faq'
  ? { title: w('Questions fréquentes'), meta: [{ name: 'description', content: view.value.Faq.Topics[0]?.Questions[0]?.Question || '' }] }
  : view.value?.Kind === 'notfound'
  ? { title: w('Page introuvable'), meta: [{ name: 'robots', content: 'noindex' }] }
  : view.value?.Kind === 'search'
  ? { title: w('Recherche'), meta: [{ name: 'robots', content: 'noindex' }] }
  : view.value?.Kind === 'whatsapp'
  ? { title: 'WhatsApp', meta: [{ name: 'description', content: w('Nouveautés, ventes privées et conseils, directement sur WhatsApp.') }] }
  : view.value?.Kind === 'referral'
  ? { title: w('Parrainage'), meta: [{ name: 'robots', content: 'noindex' }] }
  : view.value?.Kind === 'region'
  ? { title: w('Choisir votre pays et votre langue'), meta: [{ name: 'robots', content: 'noindex' }] }
  : ['account', 'favorites', 'reset'].includes(view.value?.Kind)
  ? { title: w(view.value.Kind === 'favorites' ? 'Mes favoris' : 'Mon compte'), meta: [{ name: 'robots', content: 'noindex' }] }
  : view.value?.Kind === 'thanks'
  ? { title: w('Merci pour votre commande'), meta: [{ name: 'robots', content: 'noindex' }] }
  : view.value?.Kind === 'checkout'
  ? { title: w('Commande'), meta: [{ name: 'robots', content: 'noindex' }] }
  : view.value?.Kind === 'cart'
  ? { title: w('Panier'), meta: [{ name: 'robots', content: 'noindex' }] }
  : view.value?.Kind === 'page'
  ? { title: view.value.Page.SeoTitle, meta: [{ name: 'description', content: view.value.Page.SeoDescription }] }
  : { title: prefs.value.HomeTitle || '', meta: [{ name: 'description', content: prefs.value.HomeDescription || '' }] })
</script>

<template>
  <main>
    <LazySfCheckout v-if="view?.Kind === 'checkout'" :design="view.Design" />
    <LazySfRegion v-else-if="view?.Kind === 'region'" :design="view.Design" />
    <LazySfAccount v-else-if="view?.Kind === 'account'" :section="view.Section" :id="view.Id" :design="view.Design" />
    <LazySfFavorites v-else-if="view?.Kind === 'favorites'" />
    <LazySfReset v-else-if="view?.Kind === 'reset'" />
    <LazySfLookbook v-else-if="view?.Kind === 'lookbook' && !view.Design" :lookbook="view.Lookbook" />
    <LazySfLookbooks v-else-if="view?.Kind === 'lookbooks'" :lookbooks="view.Lookbooks" />
    <LazySfLook v-else-if="view?.Kind === 'look' && !view.Design" :look="view.Look" />
    <LazySfCreator v-else-if="view?.Kind === 'creator'" :creator="view.Creator" />
    <LazySfCreators v-else-if="view?.Kind === 'creators'" :creators="view.Creators" />
    <LazySfCreatorStudio v-else-if="view?.Kind === 'creator_studio'" :creators="view.Creators" />
    <LazySfCreatorJoin v-else-if="view?.Kind === 'creator_join'" :creators="view.Creators" />
    <LazySfBrand v-else-if="view?.Kind === 'brand'" :brand="view.Brand" />
    <LazySfBrands v-else-if="view?.Kind === 'brands'" :brands="view.Brands" />
    <LazySfSearch v-else-if="view?.Kind === 'search' && !view.Design" :key="route.fullPath" :search="view.Search" />
    <LazySfThanks v-else-if="view?.Kind === 'thanks'" />
    <div v-else-if="view?.Kind === 'faq'" class="sf-faq-page"><LazySfFaq :topics="view.Faq.Topics" :title="w('Questions fréquentes')" :settings="{ ShowTopics: true }" /></div>
    <LazySfReferralLanding v-else-if="view?.Kind === 'referral'" :code="view.Code" />
    <div v-else-if="view?.Kind === 'whatsapp'" class="sf-thanks sf-wa-page"><h1>{{ w('Rejoignez-nous sur WhatsApp') }}</h1><p>{{ w('Nouveautés, ventes privées et conseils, directement sur WhatsApp.') }}</p><LazySfWhatsapp /></div>
    <template v-else-if="view?.Design">
      <SfSection v-for="(section, index) in view.Design.Sections" :key="section.Id" :section="section" :first="index === 0" />
    </template>
    <!-- an unknown address, the design of its page never published in the site builder: the usual message -->
    <SfSection v-else-if="view?.Kind === 'notfound'" :section="{ Id: 'nf', Type: 'main_404', Settings: { PaddingTop: 64, PaddingBottom: 64, PaddingMobile: 60 }, Texts: {}, Blocks: [] }" :first="true" />
    <!-- the blog and its articles, before their pages were ever published in the site builder -->
    <SfSection v-else-if="view?.Kind === 'blog'" :section="{ Id: 'blog', Type: 'main_blog', Settings: { Width: 'page', PaddingTop: 40, PaddingBottom: 64, PaddingMobile: 60, Columns: 3 }, Texts: {}, Blocks: [] }" :first="true" />
    <SfSection v-else-if="view?.Kind === 'blog_post'" :section="{ Id: 'blog_post', Type: 'main_blog_post', Settings: { Width: 'narrow', PaddingTop: 40, PaddingBottom: 64, PaddingMobile: 60 }, Texts: {}, Blocks: [] }" :first="true" />
    <!-- a page whose template was never published in the site builder still shows its text -->
    <SfSection v-else-if="view?.Page" :section="{ Id: 'page', Type: 'main_page', Settings: { ShowTitle: true, Width: 'narrow', PaddingTop: 48, PaddingBottom: 48, PaddingMobile: 60, TextSize: 15, TextLine: 1.7 }, Texts: {}, Blocks: [] }" />
    <div v-else class="sf-note"><h1>{{ site?.Name }}</h1><p>{{ w('Cette page n\'est pas encore publiée.') }}</p></div>
  </main>
</template>
