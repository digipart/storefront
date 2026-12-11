// What a page address shows, in this order: the home page; a product (`<category>/<name>-<id>`); a content page of the shop (its text and the design of its page template); a category of the catalogue
// (its products, a page of them, sorted). Each comes with the design that draws it, written in the site builder of Digipart. 404 when the address is nothing of the site.
const SORTS: Record<string, Record<string, string>> = { newest: { SortByNewest: 'DESC' }, price_asc: { SortByPrice: 'ASC' }, price_desc: { SortByPrice: 'DESC' } }

const view = async (event: any): Promise<any> => {
  const query = getQuery(event)
  const rest = String(query.rest ?? '').replace(/^\/+|\/+$/g, '')
  const { lang, prefix } = langOf(event)
  const language = { LanguageIsoCode: lang }
  const preview = previewQuery(event)
  // the address of the product in every language of the site (for the search engines) and its video (a file on S3 or the server, or Vimeo): asked once per product page
  const withPaths = async (product: any) => {
    const [found, film] = await Promise.all([digipart(event, 'products.php', { Mode: 'paths', IdProduct: product.Id }).catch(() => null), digipart(event, 'product-video.php', { IdProduct: product.Id }).catch(() => null)])
    const paths = found?.Paths && typeof found.Paths === 'object' ? found.Paths : {}
    return { ...product, Alternates: { ...product.Alternates, ...paths }, Canonical: paths[lang] || product.Canonical, Video: productVideo(film?.Video) }
  }
  // `more`: the category (`IdCategory`), the product (`IdProduct`), the article (`IdPost`) or the lookbook (`IdLookbook`) the page is about: Digipart answers its own alternate design when it was given one in the site builder, else the one asked for.
  // In a preview opened by the site builder on an alternate (`template=catalog.<name>`), that alternate draws the page whatever uses it: it is the one being written.
  const forced = Object.keys(preview).length && /^(catalog|product|page|blog_post|lookbook)\.[a-z0-9-]{1,30}$/.test(String(query.template ?? '')) ? String(query.template) : ''
  const baseOf = (key: string) => (key.startsWith('page') ? 'page' : key.split('.')[0])
  const design = (key: string, more: Record<string, number> = {}) => forced && baseOf(forced) === baseOf(key)
    ? digipart(event, 'design.php', { ...preview, ...language, Key: forced }).then((found: any) => found || digipart(event, 'design.php', { ...preview, ...language, Key: key, ...more }))
    : digipart(event, 'design.php', { ...preview, ...language, Key: key, ...more })
  // the page an address that is nothing of the site shows (the page asks for it after a 404, with `notfound=1`): the design « Page introuvable » of the site builder, or none
  if (String(query.notfound) === '1') { return { Kind: 'notfound', Design: await design('not_found').catch(() => null), Page: null } }
  if (rest === '') { return { Kind: 'home', Design: await design('home'), Page: null } }
  const segments = rest.split('/')
  if (segments.length > 3 || segments.some(segment => !/^[\p{L}\p{N}_.-]{1,200}$/u.test(segment))) { throw createError({ statusCode: 404, statusMessage: 'not-found' }) }
  const site = await digipart(event, '', preview)
  const priceBase = site?.PriceBaseType || 'retail'

  // the customer account, the favourites and the page of the « forgotten password » e-mail (its link is <site>/<language>/reset)
  const account = rest.match(/^(?:compte|account)(?:\/([a-z-]{2,20}))?(?:\/([A-Za-z0-9_-]{1,40}))?$/)
  const referral = rest.match(/^(?:parrainage|referral)\/([A-Za-z0-9]{4,20})$/)
  if (referral) { return { Kind: 'referral', Design: null, Page: null, Code: referral[1]!.toUpperCase() } }
  if (rest === 'pays-et-langue' || rest === 'country-and-language') { return { Kind: 'region', Design: await design('region').catch(() => null), Page: null } }
  if (account) { return { Kind: 'account', Design: await design('login').catch(() => null), Page: null, Section: account[1] || '', Id: String(account[2] || '') } }
  if (rest === 'favoris' || rest === 'wishlist') { return { Kind: 'favorites', Design: null, Page: null } }
  if (/^(?:[a-z]{2,3}\/)?reset$/.test(rest)) { return { Kind: 'reset', Design: null, Page: null } }

  // the lookbooks of the shop (Sites > Lookbooks): all of them, or those of one category (`lookbooks/<category>`)
  const books = rest.match(/^lookbooks(?:\/([\p{L}\p{N}_.-]{1,200}))?$/u)
  let bookSlug = ''
  if (books) {
    const answer = await digipart(event, 'lookbook.php', { ...preview, ...language }).catch(() => null)
    const all: any[] = Array.isArray(answer?.Lookbooks) ? answer.Lookbooks : []
    const categories: any[] = (Array.isArray(answer?.Categories) ? answer.Categories : []).filter((c: any) => /^[\p{L}\p{N}_-]{1,190}$/u.test(String(c?.Slug)))
    const category = books[1] ? categories.find(c => String(c.Slug) === books[1]) || null : null
    // « lookbooks/<name> » that is no category: the lookbook of this name, as its address was once printed
    if (books[1] && !category) { bookSlug = books[1] }
    else {
      const languages: string[] = (site?.Languages || []).map((l: any) => String(l.LanguageIsoCode))
      const shown = category ? all.filter(b => Number(b.IdCategory) === Number(category.IdCategory)) : all
      return { Kind: 'lookbooks', Design: null, Page: null, Lookbooks: {
        Url: prefix + '/lookbooks', Category: category ? { Title: String(category.Title || ''), Slug: String(category.Slug) } : null,
        Categories: categories.map(c => ({ Title: String(c.Title || ''), Slug: String(c.Slug), Url: prefix + '/lookbooks/' + String(c.Slug) })),
        Books: shown.slice(0, 200).map(b => ({ Id: Number(b.IdLookbook) || 0, Title: String(b.Title || ''), Cover: String(b.Cover || ''), Url: prefix + '/lookbook/' + String(b.Slug) })),
        Alternates: category ? Object.fromEntries(Object.entries(category.Slugs || {}).filter(([, slug]) => /^[\p{L}\p{N}_-]{1,190}$/u.test(String(slug))).map(([iso, slug]) => [iso, 'lookbooks/' + slug])) : Object.fromEntries(languages.map(iso => [iso, 'lookbooks'])) } }
    }
  }

  // a lookbook of the shop, with the products pinned on its pictures
  const look = bookSlug ? ['', bookSlug] : rest.match(/^lookbook\/([\p{L}\p{N}_.-]{1,200})$/u)
  if (look) {
    const book = await digipart(event, 'lookbook.php', { ...preview, ...language, Slug: look[1] })
    if (!book) { throw createError({ statusCode: 404, statusMessage: 'not-found' }) }
    const pinned: Record<number, any> = {}
    // the products pinned on its pictures, and those of the blocks « Produits » of its texts
    const inTexts = richProductIds(...((book.Blocks as any[]) || []).map(block => block?.Texts?.Html))
    await Promise.all([...new Set([...((book.ProductIds as number[]) || []).slice(0, 60), ...inTexts])].map(async (id) => { const product = await loadProduct(event, id, lang, prefix, visitorCurrency(event), priceBase); if (product) { pinned[id] = product } }))
    // the page « Lookbook » of the site builder, or the alternate this lookbook was given; never published: the lookbook alone
    return { Kind: 'lookbook', Design: await design('lookbook', { IdLookbook: Number(book.IdLookbook) || 0 }).catch(() => null), Page: null, Lookbook: { ListUrl: prefix + '/lookbooks', Alternates: Object.fromEntries(Object.entries(book.Slugs || {}).map(([iso, slug]) => [iso, 'lookbook/' + slug])), Title: String(book.Title || ''), SeoTitle: String(book.SeoTitle || book.Title || ''), SeoDescription: String(book.SeoDescription || ''), Blocks: book.Blocks || [], Products: pinned } }
  }

  // the creators of the shop (module « Créateurs » of Digipart): their list, the page of one, the page where a creator signs in and edits (never kept, never indexed), « Devenir créateur »
  if (rest === 'creators' || rest === 'creators/me' || rest === 'creators/join') {
    const found = await digipart(event, 'creators.php', { ...language, Limit: 120 }).catch(() => null)
    const cards = creatorCards(found?.Creators, prefix), open = found?.OpenSignup === true
    const links = { Url: creatorsUrl(prefix), StudioUrl: creatorStudioUrl(prefix), JoinUrl: open ? creatorJoinUrl(prefix) : '' }
    if (!found || found.Active === false || (rest === 'creators/join' && !open)) { throw createError({ statusCode: 404, statusMessage: 'not-found' }) }
    if (rest === 'creators/me') { return { Kind: 'creator_studio', Design: null, Page: null, Creators: links } }
    if (rest === 'creators/join') { return { Kind: 'creator_join', Design: null, Page: null, Creators: links } }
    return { Kind: 'creators', Design: null, Page: null, Creators: { ...links, List: cards } }
  }
  const creatorAt = rest.match(/^creator\/([a-z0-9][a-z0-9-]{0,69})$/)
  if (creatorAt) {
    const found = await digipart(event, 'creator.php', { ...preview, ...language, Slug: creatorAt[1]! }).catch(() => null)
    if (!found) { throw createError({ statusCode: 404, statusMessage: 'not-found' }) }
    return { Kind: 'creator', Design: null, Page: null, Creator: { ...await creatorPage(event, found, lang, prefix, priceBase), ListUrl: creatorsUrl(prefix) } }
  }

  // « Shop the look »: a product and the pieces that go with it (the products associated with it in Digipart), to buy together
  const lookAt = rest.match(/^shop-the-look\/[\p{L}\p{N}_.-]{1,200}-(\d{1,10})$/u)
  if (lookAt) {
    const main = await loadProduct(event, Number(lookAt[1]), lang, prefix, visitorCurrency(event), priceBase)
    const ids: number[] = main ? (((await digipart(event, 'looks.php', { IdProduct: main.Id }).catch(() => null))?.ProductIds as number[]) || []) : []
    const pieces = (await Promise.all(ids.slice(0, 12).map(id => loadProduct(event, id, lang, prefix, visitorCurrency(event), priceBase)))).filter(Boolean)
    if (!main || !pieces.length) { throw createError({ statusCode: 404, statusMessage: 'not-found' }) }
    return { Kind: 'look', Design: await design('look').catch(() => null), Page: null, Look: { Product: main, Pieces: pieces } }   // the page « Shop the look » of the site builder, when it was published
  }

  // the brands of the shop: the list, and one brand with its newest products
  const text = (value: unknown, max: number) => String(value ?? '').replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, max)
  const shapeBrand = (b: any) => ({ Id: Number(b.IdBrand) || 0, Name: text(b.Name, 120), Title: text(b.Title, 160), Slug: text(b.Slug, 120), Short: text(b.DescriptionShort, 400), Logo: /^https?:\/\//.test(String(b.Logo)) ? String(b.Logo) : '', Cover: /^https?:\/\//.test(String(b.Cover)) ? String(b.Cover) : '', Count: Number(b.ProductCount) || 0 })
  if (/^(?:marques|brands)$/.test(rest)) {
    const answer = await digipart(event, 'brand.php', { ...preview, ...language })
    return { Kind: 'brands', Design: null, Page: null, Brands: (Array.isArray(answer?.Brands) ? answer.Brands : []).map(shapeBrand).filter((b: any) => b.Id > 0 && b.Slug) }
  }
  const brandAt = rest.match(/^(?:marque|brand)\/([\p{L}\p{N}_.-]{1,200})$/u)
  if (brandAt) {
    const answer = await digipart(event, 'brand.php', { ...preview, ...language, Slug: brandAt[1] })
    const brand = answer?.Brand
    if (!brand) { throw createError({ statusCode: 404, statusMessage: 'not-found' }) }
    const products = (await Promise.all(((brand.ProductIds as number[]) || []).slice(0, 48).map(id => loadProduct(event, id, lang, prefix, visitorCurrency(event), priceBase)))).filter(Boolean)
    return { Kind: 'brand', Design: null, Page: null, Brand: { ...shapeBrand(brand), Description: String(brand.Description || '').slice(0, 20000), SeoTitle: text(brand.SeoTitle || brand.Title || brand.Name, 160), SeoDescription: text(brand.SeoDescription || brand.DescriptionShort, 300),
      Alternates: Object.fromEntries(Object.entries(brand.Slugs || {}).map(([iso, slug]) => [iso, 'marque/' + slug])), Products: products } }
  }

  // the blog of the shop (Sites > Blog of Digipart): its list (a page of it, ?page=n), the articles of one category, one article with the products it talks about
  const blogAt = rest.match(/^blog(?:\/(?:(categorie|category|tag)\/)?([\p{L}\p{N}_-]{1,190}))?$/u)
  if (blogAt) {
    const isos: string[] = (site?.Languages || []).map((l: any) => String(l.LanguageIsoCode))
    if (blogAt[2] && !blogAt[1]) {
      const post = await digipart(event, 'blog.php', { ...preview, ...language, Slug: blogAt[2], Related: 6 })
      if (!post) { throw createError({ statusCode: 404, statusMessage: 'not-found' }) }
      const [postDesign, inText, products] = await Promise.all([design('blog_post', { IdPost: Number(post.IdPost) || 0 }).catch(() => null), richProducts(event, [post.Content], lang, prefix, priceBase),
        Promise.all(((post.ProductIds as number[]) || []).slice(0, 12).map(id => loadProduct(event, Number(id), lang, prefix, visitorCurrency(event), priceBase).catch(() => null))).then(list => list.filter(Boolean))])
      const [card] = blogCards([post], prefix, lang)
      return { Kind: 'blog_post', Design: postDesign, Page: null, BlogPost: { ...card, Content: String(post.Content || '').slice(0, 200000), RichProducts: inText, SeoTitle: text(post.SeoTitle || post.Title, 160), SeoDescription: text(post.SeoDescription || post.Excerpt, 300), DateUpd: text(post.DateUpd, 19),
        Alternates: Object.fromEntries(Object.entries(post.Slugs || {}).filter(([, slug]) => /^[\p{L}\p{N}_-]{1,190}$/u.test(String(slug))).map(([iso, slug]) => [iso, 'blog/' + slug])), Related: blogCards(post.Related, prefix, lang), Products: products, BlogUrl: blogUrl(prefix, lang, 'home') } }
    }
    const blogDesign = await design('blog').catch(() => null)
    const own = (blogDesign?.Sections || []).find((x: any) => x.Type === 'main_blog')?.Settings || {}
    const perPage = Math.max(3, Math.min(48, Number(own.PerPage) || 12))
    const pageNumber = Math.max(1, Math.min(500, Number(query.page) || 1))
    const byTag = blogAt[1] === 'tag'
    const answer = await digipart(event, 'blog.php', { ...preview, ...language, Category: byTag ? '' : blogAt[2] || '', Tag: byTag ? blogAt[2] : '', Limit: perPage, Offset: (pageNumber - 1) * perPage })
    if (!answer || (blogAt[2] && !(byTag ? answer.Tag : answer.Category))) { throw createError({ statusCode: 404, statusMessage: 'not-found' }) }
    const categories = blogCategories(answer.Categories, prefix, lang)
    const category = answer.Category ? blogCategories([answer.Category], prefix, lang)[0] || null : null
    const tags = blogTags(answer.Tags, prefix, lang)
    const tag = answer.Tag ? blogTags([answer.Tag], prefix, lang)[0] || null : null
    // a tag is written in one language: its page has no twin in the others
    const alternates = tag ? { [lang]: 'blog/tag/' + tag.Slug } : category ? Object.fromEntries(Object.entries(category.Slugs as Record<string, string>).map(([iso, slug]) => [iso, 'blog/' + (iso === 'fr' ? 'categorie/' : 'category/') + slug])) : Object.fromEntries(isos.map(iso => [iso, 'blog']))
    return { Kind: 'blog', Design: blogDesign, Page: null, Blog: { Posts: blogCards(answer.Posts, prefix, lang), Total: Number(answer.Total) || 0, Page: pageNumber, Pages: Math.max(1, Math.ceil((Number(answer.Total) || 0) / perPage)), PerPage: perPage, Categories: categories, Category: category, Tags: tags, Tag: tag, Url: blogUrl(prefix, lang, 'home'), Alternates: alternates } }
  }

  // the search: the products whose name or reference holds the words typed (api/storefront/search.php)
  if (rest === 'recherche' || rest === 'search') {
    // with its filters, main categories, suggestions and sort (server/utils/search.ts), as in the search panel
    const searchDesign = await design('search').catch(() => null)
    const own = (searchDesign?.Sections || []).find((x: any) => x.Type === 'main_search')?.Settings || {}
    const size = Math.max(4, Math.min(48, (Number(own.Columns) || 4) * 6))
    const [found, view] = await Promise.all([readSearch(event, searchAsk(query, size), lang, prefix, priceBase), catalogView(event, lang)])
    return { Kind: 'search', Design: searchDesign, Page: null, Search: { ...found, View: view } }
  }

  // the page after a payment
  if (rest === 'commande/merci' || rest === 'checkout/thanks') { return { Kind: 'thanks', Design: null, Page: null } }

  // a product: its address ends with its id
  const idProduct = Number((segments[segments.length - 1].match(/-(\d{1,10})$/) || [])[1] || 0)
  if (segments.length >= 2 && idProduct > 0) {
    const product = await loadProduct(event, idProduct, lang, prefix, visitorCurrency(event), priceBase)
    if (!product) { throw createError({ statusCode: 404, statusMessage: 'not-found' }) }
    const [productDesign, withAll] = await Promise.all([design('product', { IdProduct: Number(product.Id) || 0 }), withPaths(product)]); return { Kind: 'product', Design: productDesign, Page: null, Product: withAll }
  }
  // the addresses Digipart itself writes to a product, without its id: <category>/<name> and products/<name>
  if (segments.length === 2) {
    const found = await digipart(event, 'products.php', { Mode: 'slug', Slug: segments[1] }).catch(() => null)
    const product = found?.ProductIds?.[0] ? await loadProduct(event, Number(found.ProductIds[0]), lang, prefix, visitorCurrency(event), priceBase) : null
    if (product) { const [productDesign, withAll] = await Promise.all([design('product', { IdProduct: Number(product.Id) || 0 }), withPaths(product)]); return { Kind: 'product', Design: productDesign, Page: null, Product: withAll } }
  }
  if (segments.length !== 1) { throw createError({ statusCode: 404, statusMessage: 'not-found' }) }

  // the cart of the visitor (its articles are read by the browser: the page is the same for everyone)
  if (rest === 'panier' || rest === 'cart') { return { Kind: 'cart', Design: (await design('cart')) || { Sections: [{ Id: 'cart', Type: 'main_cart', Settings: { Width: 'page', PaddingTop: 32, PaddingBottom: 48, PaddingMobile: 60, ShowPromoCode: true }, Texts: {}, Blocks: [] }] }, Page: null } }

  // the order page (what it shows is read by the browser, for this visitor only)
  if (rest === 'commande' || rest === 'checkout') { return { Kind: 'checkout', Design: await design('checkout'), Page: null } }

  // a content page of the shop (the category of that address is asked at the same time: most addresses of one word are categories)
  const categoryAsk = segments.length === 1 ? shopApi(event, 'category/', { CategoryDescriptionFriendlyURL: rest, LanguageIsoCode: lang.toUpperCase() }).catch(() => null) : Promise.resolve(null)
  const page = await digipart(event, 'page.php', { ...preview, ...language, Slug: rest })
  if (page) { return { Kind: 'page', Design: await design(page.DesignKey), Page: { ...page, RichProducts: await richProducts(event, [page.Content], lang, prefix, priceBase) } } }

  // /faq: the questions written in Sites > FAQ of Digipart, when no content page has this address (a page « faq » with its own « FAQ » section comes first)
  if (rest === 'faq') {
    const faq = await digipart(event, 'faq.php', language).catch(() => null)
    const topics = faqTopics(faq?.Topics)
    if (topics.length) { return { Kind: 'faq', Design: null, Page: null, Faq: { Topics: topics } } }
  }

  // /whatsapp: joining the WhatsApp list of the shop. A content page of that name (with its own « Inscription WhatsApp » section) comes first; without one, the plain form is shown.
  if (rest === 'whatsapp') { return { Kind: 'whatsapp', Design: null, Page: null } }

  // a category of the catalogue
  const category = await categoryAsk
  if (!category || !category.IdCategory || category.Active === 0) { throw createError({ statusCode: 404, statusMessage: 'not-found' }) }
  // what needs the category only is asked at once, together
  const same = { CategoryDescriptionFriendlyURL: rest, LanguageIsoCode: lang.toUpperCase(), CurrencyIsoCode: visitorCurrency(event) }
  const filtersAsk = Promise.all([shopApi(event, 'category/filterAttribute', same), shopApi(event, 'category/filterPrice', same)])
  const coverAsk = digipart(event, 'category-cover.php', { IdCategory: Number(category.IdCategory) }).catch(() => null)
  const stageAsk = digipart(event, 'category-stage.php', { IdCategory: Number(category.IdCategory) }).catch(() => null)
  filtersAsk.catch(() => null)
  // the name and address of the category in each language; read on their own when the category answer comes without them
  const [seoList, catalog]: [any[], any] = await Promise.all([
    Array.isArray(category.SEO) && category.SEO.length ? category.SEO : shopApi(event, 'category/seo', { CategoryDescriptionFriendlyURL: rest }).then((list: any) => (Array.isArray(list) ? list : [])).catch(() => []),
    design('catalog', { IdCategory: Number(category.IdCategory) || 0 }),
  ])
  const settings = (catalog?.Sections || []).find((section: any) => section.Type === 'main_catalog')?.Settings || {}
  const perPage = Math.max(4, Math.min(60, Number(settings.PerPage) || 24))
  const pageNumber = Math.max(1, Math.min(500, Number(query.page) || 1))
  const sort = Object.prototype.hasOwnProperty.call(SORTS, String(query.sort)) ? String(query.sort) : ''
  // what the visitor filtered on: sizes and colours (ids of the filter API), a price range
  const attributes = /^\d{1,9}(,\d{1,9}){0,19}$/.test(String(query.attr ?? '')) ? String(query.attr) : ''
  const priceMin = Math.max(0, Math.floor(Number(query.min) || 0)), priceMax = Math.max(0, Math.floor(Number(query.max) || 0))
  // « En promotion »: the products with a discount (api/category/product `InPromotion`, which that API only reads with another filter: an open price range is then given with it, it changes nothing)
  const promo = ['1', 'yes'].includes(String(query.promo))
  const priceRange = priceMax > priceMin ? { FilterPrice: priceMin + ',' + priceMax } : {}
  const filtered = { ...(attributes ? { FilterAttribute: attributes } : {}), ...priceRange, ...(promo ? { InPromotion: 1, ...(priceMax > priceMin ? {} : { FilterPrice: '0,1000000' }) } : {}) }
  // how many products the box would give with the other choices kept
  const promoAsk = { ...(attributes ? { FilterAttribute: attributes } : {}), ...(priceMax > priceMin ? priceRange : { FilterPrice: '0,1000000' }), InPromotion: 1 }
  const [listing, [filterAttributes, filterPrice], media, links, promoListing] = await Promise.all([
    shopApi(event, 'category/product', { ...same, Offset: (pageNumber - 1) * perPage, Limit: perPage, ...(SORTS[sort] || {}), ...filtered }),
    filtersAsk, coverAsk,
    // the sub-categories and the categories next to it (api/storefront/category-links.php), when the section links to them
    settings.SubNav === 'none' ? null : digipart(event, 'category-links.php', { ...language, IdCategory: Number(category.IdCategory) }).catch(() => null),
    settings.FilterPromo === false || settings.Filters === 'none' ? null : shopApi(event, 'category/product', { ...same, Offset: 0, Limit: 1, ...promoAsk }),
  ])
  // the cover of the category (Catalogue > Catégories > Couverture): its sizes from the smallest to the largest, or its Vimeo video. The addresses follow where the shop keeps its pictures (disk or bucket)
  const coverSizes = (Array.isArray(media?.Sizes) ? media.Sizes : []).filter((i: any) => /^https?:\/\//.test(String(i?.Src || ''))).map((i: any) => ({ Src: String(i.Src), Width: Number(i.Width) || 0, Height: Number(i.Height) || 0 })).sort((a: any, b: any) => a.Width - b.Width)
  const coverVideo = String(media?.Video || '')
  const groups = (Array.isArray(filterAttributes?.AttributeGroup) ? filterAttributes.AttributeGroup : []).map((group: any) => ({ Name: String(group.AttributeGroupName || ''), Values: (Array.isArray(group.Attribute) ? group.Attribute : []).map((a: any) => ({ Id: Number(a.IdAttribute), Name: String(a.AttributeName || '') })).filter((a: any) => a.Id > 0 && a.Name) })).filter((group: any) => group.Name && group.Values.length)
  // how the values look (api/storefront/attribute-looks.php): a colour group shows swatches, the picture of each one (Catalogue > Attributs) or its colour code
  const valueIds = groups.flatMap((g: any) => g.Values.map((v: any) => v.Id)).slice(0, 300)
  const listed = shapeListed(event, (listing?.Products || []).filter(Boolean), lang, prefix, visitorCurrency(event), priceBase)
  listed.catch(() => null)   // awaited below: a failure is not left unheard meanwhile
  const looks = valueIds.length ? ((await digipart(event, 'attribute-looks.php', { Ids: valueIds.join(',') }).catch(() => null))?.Attributes || {}) : {}
  for (const group of groups as any[]) {
    for (const value of group.Values) { const look = looks[String(value.Id)]; value.Code = /^#[0-9a-f]{6}$/i.test(String(look?.Code)) ? String(look.Code) : ''; value.Image = /^https:\/\//.test(String(look?.Image)) ? String(look.Image) : '' }
    group.IsColor = group.Values.some((v: any) => looks[String(v.Id)]?.IsColor)
  }
  const filters = { Groups: groups, PriceMin: Math.floor(Number(filterPrice?.RegularPrice?.MinPriceTaxIncl || 0)), PriceMax: Math.ceil(Number(filterPrice?.RegularPrice?.MaxPriceTaxIncl || 0)), Attributes: attributes ? attributes.split(',').map(Number) : [], Min: priceMax > priceMin ? priceMin : 0, Max: priceMax > priceMin ? priceMax : 0, Promo: promo, PromoCount: Number(promoListing?.TotalProduct || 0) }
  const seo = seoList.find((s: any) => String(s.LanguageIsoCode || '').toLowerCase() === lang) || seoList[0] || {}
  const total = Number(listing?.TotalProduct || 0)
  let products = await listed
  if (!products.length && total > 0 && !attributes && !filters.Max && !promo) {   // the listing named products it could not describe (a development server, another language): each is read on its own
    const ids: number[] = ((await digipart(event, 'products.php', { Mode: 'category', IdCategory: Number(category.IdCategory), Limit: perPage }).catch(() => null))?.ProductIds as number[]) || []
    products = (await Promise.all(ids.map(id => loadProduct(event, id, lang, prefix, visitorCurrency(event), priceBase)))).filter(Boolean) as any[]
  }
  // the staging of the category (Catalogue > Catégories > Mise en scène): its order, the products put forward, the photo of each card and the editorial blocks. It is the default sort of the page:
  // a visitor who sorts or filters sees the products alone, in the order asked for
  let items: any[] | null = null
  // the staging of the category: read for every view of the page, because it also holds the cards per line chosen for this category (it applies when the visitor sorts or filters too)
  const stage = await stageAsk
  const display = { Columns: Math.max(0, Math.min(6, Number(stage?.Display?.Columns) || 0)), ColumnsMobile: Math.max(0, Math.min(2, Number(stage?.Display?.ColumnsMobile) || 0)) }
  let pages = Math.max(1, Math.ceil(total / perPage))
  if (!sort && !attributes && !filters.Max && !promo) {
    const staged: any[] = Array.isArray(stage?.Items) ? stage.Items : []
    if (staged.length) {
      const stagedIds = new Set(staged.filter(i => i.Type === 'product').map(i => Number(i.IdProduct)))
      const byId = new Map(products.map((p: any) => [p.Id, p]))
      // a staged item drawn as the staging says: an editorial block, or a product put forward
      const stagedItem = async (i: any) => {
          if (i.Type === 'edito') { return { Kind: 'edito', Id: String(i.Id), Size: String(i.Size), Image: /^https?:\/\//.test(String(i.Image)) ? String(i.Image) : '', Video: String(i.Video || ''), Title: String(i.Title || '').slice(0, 120), Height: Math.max(0, Math.min(1200, Number(i.Height) || 0)), HeightMobile: Math.max(0, Math.min(1200, Number(i.HeightMobile) || 0)), Url: /^(https?:\/\/|\/(?!\/))/.test(String(i.Url)) ? String(i.Url) : '' } }
          // a product put forward is read like its own page does (its price, its promotion and its old price are those of the product page), the listing only when that fails
          const product: any = (await loadProduct(event, Number(i.IdProduct), lang, prefix, visitorCurrency(event), priceBase).catch(() => null)) || byId.get(Number(i.IdProduct))
          if (!product) { return null }
          const own = (Array.isArray(i.Images) ? i.Images : []).filter((x: any) => /^https?:\/\//.test(String(x?.Src)))
          const shown = own.length ? { ...product, Images: [own[own.length - 1].Src, ...product.Images.filter((src: string) => !own.some((x: any) => x.Src === src))], ImageSets: [own.map((x: any) => x.Src + ' ' + x.Width + 'w').join(', '), ...(product.ImageSets || [])] } : product
          return { Kind: 'product', Size: String(i.Size), Video: String(i.Video || ''), Layout: i.Layout === 'cover' ? 'cover' : 'photos', Count: Math.max(2, Math.min(4, Number(i.Count) || 3)), Product: shown }
      }
      // the whole order of the category: the staged items first, then every other product of the category in its own order (ids only, api/storefront/products.php `category_all`); the page
      // shows its slice of it, so a category staged with hundreds of products still sends `perPage` cards a page
      const all = await digipart(event, 'products.php', { Mode: 'category_all', IdCategory: Number(category.IdCategory) }).catch(() => null)
      const others: number[] | null = Array.isArray(all?.ProductIds) ? (all.ProductIds as number[]).map(Number).filter(id => id > 0 && !stagedIds.has(id)) : null
      if (others) {
        const order: Array<{ staged?: any, id?: number }> = [...staged.map(i => ({ staged: i })), ...others.map(id => ({ id }))]
        const start = (pageNumber - 1) * perPage
        items = (await Promise.all(order.slice(start, start + perPage).map(async (entry) => {
          if (entry.staged) { return stagedItem(entry.staged) }
          const product = (await loadProduct(event, entry.id!, lang, prefix, visitorCurrency(event), priceBase).catch(() => null)) || byId.get(entry.id)   // as the product page reads it (its promotion), like the staged ones
          return product ? { Kind: 'product', Size: '1x1', Product: product } : null
        }))).filter(Boolean)
        pages = Math.max(1, Math.ceil(order.length / perPage))
      } else {   // a Digipart that does not know `category_all` yet: the staged items are cut in pages too, the products of the listing follow them
        const start = (pageNumber - 1) * perPage
        const rest = products.filter((p: any) => !stagedIds.has(p.Id)).map((p: any) => ({ Kind: 'product', Size: '1x1', Product: p }))
        items = [...(await Promise.all(staged.slice(start, start + perPage).map(stagedItem))).filter(Boolean), ...(start + perPage >= staged.length ? rest : [])]
      }
    }
  }
  // a link to a category of the site: its address in the language of the page (with the language part of the address), its name, how many products it has, its small picture
  const linkOf = (c: any) => ({ Id: Number(c?.Id) || 0, Name: text(c?.Name, 100), Url: prefix + '/' + String(c?.Slug || '').replace(/^\/+|\/+$/g, ''), Count: Number(c?.Count) || 0, Image: /^https?:\/\//.test(String(c?.Image)) ? String(c.Image) : '',
    Srcset: (Array.isArray(c?.Sizes) ? c.Sizes : []).filter((x: any) => /^https?:\/\/[^\s,]+$/.test(String(x?.Src)) && Number(x?.Width) > 0).map((x: any) => x.Src + ' ' + Number(x.Width) + 'w').join(', ') })
  const linkList = (list: unknown) => (Array.isArray(list) ? list : []).filter((c: any) => c && c.Slug && /^[\p{L}\p{N}_.\/-]{1,200}$/u.test(String(c.Slug))).map(linkOf)
  const categoryLinks = links ? { Parent: links.Parent?.Slug ? linkOf(links.Parent) : null, Children: linkList(links.Children), Siblings: linkList(links.Siblings) } : null
  return {
    Kind: 'catalog', Design: catalog, Page: null,
    Category: { Alternates: Object.fromEntries(seoList.map((s: any) => [String(s.LanguageIsoCode || '').toLowerCase(), String(s.URL || '').replace(/^\/+|\/+$/g, '')]).filter(([iso, url]: string[]) => /^[a-z]{2,3}$/.test(iso) && url)), Id: Number(category.IdCategory), Slug: rest, Links: categoryLinks, Cover: { Sizes: coverSizes, Video: /vimeo\.com/i.test(coverVideo) ? coverVideo : '' }, Name: String(category.Description?.Title || seo.MetaTitle || rest), Description: String(category.Description?.Description || ''), SeoTitle: String(seo.MetaTitle || ''), SeoDescription: String(seo.MetaDescription || '') },
    Listing: { Items: items, Display: display, Products: products, Total: total, Page: pageNumber, Pages: pages, PerPage: perPage, Sort: sort, Filters: filters },
  }
}

// the code sections of the page (sections the shop wrote in Liquid: server/utils/liquid.ts) are drawn here, with what the page is about
export default defineEventHandler(async (event) => {
  const page = await view(event)
  if (!page?.Design) { return page }
  return { ...page, Design: await withCode(event, page.Design, { ...(page.Product ? { Product: page.Product } : {}), ...(page.Category ? { Category: page.Category } : {}), ...(page.Page ? { Page: page.Page } : {}) }) }
})
