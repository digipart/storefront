import type { H3Event } from 'h3'

// The order page. Everything comes from the APIs every front of Digipart uses (untouched): the customer and its addresses, the countries the shop sells to, the delivery methods of the zone of the
// country and the payment methods of the country, each in the order set on the country in Digipart (Configuration > Pays). This server asks them for the visitor; the browser never does.
export interface CheckoutAddress { IdAddress: number, Firstname: string, Lastname: string, Company: string, Address1: string, Address2: string, Postcode: string, City: string, CountryIsoCode: string, Country: string, MobilePhone: string }
export interface PickupStore { Id: number, Name: string, Address: string, Postcode: string, City: string, Phone: string, MapUrl: string, Hours: { Day: string, Text: string }[] }
export interface CheckoutCarrier { IdCarrier: number, Type: string, Title: string, Description: string, Price: number, PriceTaxExcl: number, Delay: number, Date: string, Store: PickupStore | null }
export interface CheckoutPayment { IdPayment: number, Code: string, Provider: string, Title: string, Description: string, Available: boolean }

const text = (value: unknown, max: number) => String(value ?? '').replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, max)

async function customer(event: H3Event): Promise<any | null> {
  if (!sessionToken(event)) { return null }
  const answer = await cartCall(event, 'GET', 'customer', {})
  const found = answer?.AuthData?.Customer
  if (!found || !found.Id) { if (answer) { setSession(event, '') } return null }   // the token is no longer accepted; a Digipart that did not answer drops nothing
  return { Email: String(found.Email || ''), Firstname: String(found.Firstname || ''), Lastname: String(found.Lastname || ''), Guest: (found.Guest === true || found.Guest === 1 || found.Guest === '1') && !loggedIn(event) }
}

export async function addresses(event: H3Event): Promise<CheckoutAddress[]> {
  const list = await cartCall(event, 'GET', 'customer/address', {})
  return (Array.isArray(list) ? list : []).map((a: any) => ({
    IdAddress: Number(a.IdAddress), Firstname: String(a.Firstname || ''), Lastname: String(a.Lastname || ''), Company: String(a.Company || ''), Address1: String(a.Address1 || ''), Address2: String(a.Address2 || ''),
    Postcode: String(a.Postcode || ''), City: String(a.City || ''), CountryIsoCode: String(a.CountryIsoCode || '').toUpperCase(), Country: String(a.Country || ''), MobilePhone: String(a.MobilePhone || a.Phone || ''),
    IsDelivery: a.IsDelivery === true || a.IsDelivery === 1 || a.IsDelivery === '1', IsInvoice: a.IsInvoice === true || a.IsInvoice === 1 || a.IsInvoice === '1',
  } as any)).filter((a: CheckoutAddress) => a.IdAddress > 0)
}

/** The address the invoice goes to: the one the customer chose for it, else the delivery address. */
export function billingOf(list: CheckoutAddress[], delivery: CheckoutAddress | null | undefined): CheckoutAddress | null {
  return (list.find((a: any) => a.IsInvoice) || delivery || null) as CheckoutAddress | null
}

const DAYS: Record<string, string> = { monday: 'Lundi', tuesday: 'Mardi', wednesday: 'Mercredi', thursday: 'Jeudi', friday: 'Vendredi', saturday: 'Samedi', sunday: 'Dimanche' }
const hhmm = (value: unknown) => /^(\d{1,2}:\d{2})/.exec(String(value ?? ''))?.[1] || ''

/** The shop a pick-up method stands for, as api/carrier gives it with the method (its address and its opening hours), or null. */
function pickupStore(c: any): PickupStore | null {
  if (!(Number(c?.IdStore) > 0)) { return null }
  const a = c.Address || {}, lat = Number(a.Location?.Latitude), lng = Number(a.Location?.Longitude), maps = String(a.Location?.GoogleMapsUrl || '')
  const hours = (Array.isArray(c.OpeningHours) ? c.OpeningHours : []).map((d: any) => ({
    Day: DAYS[String(d?.Day || '').toLowerCase()] || text(d?.Day, 20),
    Text: (Array.isArray(d?.TimeSlots) ? d.TimeSlots : []).map((slot: any) => [hhmm(slot?.TimeSlotStart), hhmm(slot?.TimeSlotEnd)].filter(Boolean).join(' – ')).filter(Boolean).join(', '),
  })).filter((d: any) => d.Day && d.Text).slice(0, 7)
  return {
    Id: Number(c.IdStore), Name: text(c.StoreName, 120), Address: [a.Address1, a.Address2].map(v => text(v, 120)).filter(Boolean).join(', '), Postcode: text(a.Postcode, 20), City: text(a.City, 100), Phone: text(a.Phone, 30),
    MapUrl: /^https:\/\/[^\s"'<>]+$/.test(maps) ? maps : (Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0) ? 'https://www.openstreetmap.org/?mlat=' + lat + '&mlon=' + lng + '#map=17/' + lat + '/' + lng : ''), Hours: hours,
  }
}

/**
 * Whether the articles of the cart are in each shop that shows its stock (api/storefront/store-stock.php, asked once per product): 'all', 'part' or 'none' by shop. A shop Digipart keeps no
 * stock line for is left out: the page then says nothing about it.
 */
export async function readPickupStock(event: H3Event, lang: string, prefix: string): Promise<{ Stores: Record<string, string> }> {
  const cart = await readCart(event, lang, prefix)
  const products = [...new Set(cart.Lines.map(line => line.IdProduct))]
  if (!products.length || products.length > 12) { return { Stores: {} } }
  const answers = await Promise.all(products.map(idProduct => digipart(event, 'store-stock.php', { IdProduct: idProduct, LanguageIsoCode: lang }).catch(() => null)))
  const found: Record<string, { known: boolean, have: number }> = {}
  products.forEach((idProduct, index) => {
    const stores: any[] = Array.isArray(answers[index]?.Stores) ? answers[index].Stores : []
    for (const line of cart.Lines.filter(l => l.IdProduct === idProduct)) {
      for (const store of stores) {
        const key = String(Number(store?.Id) || 0)
        if (key === '0') { continue }
        found[key] = found[key] || { known: true, have: 0 }
        if (!store.Known || !line.IdProductAttribute) { found[key].known = false; continue }
        if (Number(store.Stock?.[line.IdProductAttribute] || 0) >= line.Quantity) { found[key].have++ }
      }
    }
  })
  const out: Record<string, string> = {}
  for (const [key, shop] of Object.entries(found)) { if (shop.known) { out[key] = shop.have >= cart.Lines.length ? 'all' : shop.have > 0 ? 'part' : 'none' } }
  return { Stores: out }
}

export async function readCheckout(event: H3Event, lang: string, prefix: string, askedCountry: string) {
  const upper = lang.toUpperCase()
  const [who, countryAnswer, site, last, pay] = await Promise.all([customer(event), cartCall(event, 'GET', 'country', { LanguageIsoCode: lang }), digipart(event, '', {}).catch(() => null), newestOrder(event, lang), payConfig(event)])
  const countries = (Array.isArray(countryAnswer?.ActiveCountries) ? countryAnswer.ActiveCountries : []).map((c: any) => ({ IsoCode: String(c.CountryIsoCode || '').toUpperCase(), Name: String(c.CountryName || '') })).filter((c: any) => c.IsoCode)
  const list = who ? await addresses(event) : []
  const address = (list.find((a: any) => a.IsDelivery) || list[0] || null) as CheckoutAddress | null
  // the country the delivery and payment methods are shown for: the one of the address, else the one the visitor picked, else the first country of the shop
  const iso = address?.CountryIsoCode || (countries.some((c: any) => c.IsoCode === askedCountry) ? askedCountry : (countries.find((c: any) => c.IsoCode === 'FR') || countries[0])?.IsoCode || 'FR')
  const countryName = countries.find((c: any) => c.IsoCode === iso)?.Name || address?.Country || iso
  await settleCountry(event, iso)
  // an address Digipart knows, else the place alone (the payment API finds the country by its NAME)
  const place: Record<string, string | number> = address ? { IdAddress: address.IdAddress } : { Address1: '-', Postcode: '-', City: '-', Country: countryName }
  // carriers first: that call writes the country and the zone on the cart, whose tax and delivery are read next
  const carrierAnswer = cartId(event) ? await cartCall(event, 'GET', 'carrier', { ...place, LanguageIsoCode: upper, CurrencyIsoCode: visitorCurrency(event), IdCart: cartId(event), CountryIsoCode: iso }) : null
  const [cart, paymentAnswer] = await Promise.all([readCart(event, lang, prefix, iso), cartId(event) ? cartCall(event, 'GET', 'payment/methods', { ...place, LanguageIsoCode: upper }) : null])
  const carriers: CheckoutCarrier[] = []
  for (const type of ['Home', 'RelayPoint', 'Store']) {
    for (const c of ((cart.Count && !cart.Digital && carrierAnswer?.Carrier?.[type]) || [])) {   // a digital cart is sent by e-mail: no delivery method
      carriers.push({ IdCarrier: Number(c.IdCarrier), Type: type, Title: String(c.Title || c.Name || ''), Description: String(c.Description || ''), Price: Number(c.Price?.TaxIncl || 0), PriceTaxExcl: Number(c.Price?.TaxExcl || 0), Delay: Number(c.Delivery?.Delay || 0), Date: String(c.Delivery?.ApproximateDate || ''), Store: type === 'Store' ? pickupStore(c) : null })
    }
  }
  const billing = billingOf(list as CheckoutAddress[], address)
  const total = cart.ToPay, limited = inShopCurrency(event, total)   // AmountMin and AmountMax are in the currency of the shop
  const giftCards = who && cart.Count ? await readGiftCards(event, total) : null
  const euros = visitorCurrency(event) === SHOP_CURRENCY
  const payments: CheckoutPayment[] = (Array.isArray(paymentAnswer?.PaymentMethods) ? paymentAnswer.PaymentMethods : []).map((p: any) => ({
    IdPayment: Number(p.IdPayment), Code: String(p.PaymentCode || ''), Provider: String(p.PaymentProvider || p.PaymentName || ''), Title: String(p.PaymentTitle || p.PaymentName || ''), Description: String(p.PaymentDescription || ''),
    Available: !(Number(p.AmountMin) > 0 && limited < Number(p.AmountMin)) && !(Number(p.AmountMax) > 0 && limited > Number(p.AmountMax)),
  })).filter((p: CheckoutPayment) => p.IdPayment > 0 && cart.Count > 0)
  return {
    Mode: site?.Preferences?.CheckoutMode === 'steps' ? 'steps' : 'onepage', TaxExcl: (await pricing(event)).wholesale,
    // the invoice address when it is not the delivery one, and the other addresses of the customer it can be chosen among
    Billing: billing && address && billing.IdAddress !== address.IdAddress ? billing : null, Addresses: address ? list.filter((a: any) => a.IdAddress !== address.IdAddress) : [],
    LastOrder: last?.Id || '', Pay: euros ? pay : { ...pay, Alma: null, Paypal: null }, GiftCards: giftCards, Customer: who, Address: address, Countries: countries, CountryIsoCode: iso, Cart: cart, Carriers: carriers, Payments: (euros ? payments : payments.filter(p => !['Alma', 'Paypal'].includes(p.Provider))).filter(p => !(cart.Digital && p.Provider === 'Alma')),   // Alma asks for a delivery method
  }
}

export interface RelayPoint { Id: string, Name: string, Address: string, Postcode: string, City: string, Distance: number, Latitude: number, Longitude: number, Hours: { Day: string, Text: string }[] }

/** The opening hours of a relay point, whatever shape the carrier gave them: a list of {day, hours}. */
function hours(raw: any): { Day: string, Text: string }[] {
  const out: { Day: string, Text: string }[] = []
  const say = (value: any): string => Array.isArray(value) ? value.map(say).filter(Boolean).join(' / ') : (value && typeof value === 'object' ? Object.values(value).map(say).filter(Boolean).join(' – ') : String(value ?? '').trim())
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (item && typeof item === 'object') { const [day, ...rest] = Object.values(item); const text = rest.map(say).filter(Boolean).join(' / '); if (day && text) { out.push({ Day: String(day), Text: text }) } }
    }
  } else if (raw && typeof raw === 'object') {
    for (const [day, value] of Object.entries(raw)) { const text = say(value); if (text) { out.push({ Day: day, Text: text }) } }
  }
  return out.slice(0, 7).map(line => ({ Day: line.Day.slice(0, 30), Text: line.Text.slice(0, 120) }))
}

/** The relay points of a carrier near the delivery address of the customer, or near the postcode and city the visitor typed. */
export async function readRelays(event: H3Event, lang: string, idCarrier: number, near: { postcode: string, city: string }): Promise<{ Points: RelayPoint[], Near: string }> {
  if (idCarrier <= 0) { return { Points: [], Near: '' } }
  const list = sessionToken(event) ? await addresses(event) : []
  const address = (list.find((a: any) => a.IsDelivery) || list[0]) as CheckoutAddress | undefined
  const postcode = text(near.postcode, 20) || address?.Postcode || '', city = text(near.city, 100) || address?.City || ''
  if (!postcode || !address) { return { Points: [], Near: '' } }
  const answer = await cartCall(event, 'GET', 'carrier/relayPoint', { LanguageIsoCode: lang.toUpperCase(), Address1: near.postcode ? '-' : address.Address1, Postcode: postcode, City: city || '-', Country: address.Country, CountryIsoCode: address.CountryIsoCode, IdCarrier: idCarrier, CarrierType: 'RelayPoint' })
  let raw: any[] = Array.isArray(answer?.RelayPoints) ? answer.RelayPoints : []
  // development on the machine where Digipart is installed: a test carrier has no provider, so sample points stand in (never on a real site)
  if (!raw.length && useRuntimeConfig(event).localApp && !answer?.Carrier?.Provider?.Name) {
    raw = [1, 2, 3].map(n => ({ Id: 'TEST' + n, Name: 'Point relais ' + n + ' (test)', Address1: (10 * n) + ' rue de test', Postcode: postcode, City: city, Location: { Latitude: 48.86 + n / 500, Longitude: 2.34 + n / 500, DistanceFromAddress: 350 * n }, OpeningHours: { Lundi: '09:00 – 19:00', Samedi: '09:00 – 13:00' } }))
  }
  const points: RelayPoint[] = raw.map((p: any) => ({
    Id: text(p.Id, 60), Name: text(p.Name, 120), Address: [p.Address1, p.Address2, p.Address3].map(v => text(v, 120)).filter(Boolean).join(', '), Postcode: text(p.Postcode, 20), City: text(p.City, 100),
    Distance: Math.round(Number(p.Location?.DistanceFromAddress) || 0), Latitude: Number(p.Location?.Latitude) || 0, Longitude: Number(p.Location?.Longitude) || 0, Hours: hours(p.OpeningHours),
  })).filter((p: RelayPoint) => p.Id && p.Name).slice(0, 30)
  return { Points: points, Near: [postcode, city].filter(Boolean).join(' ') }
}

/** The newest order of the customer (what the confirmation page shows once the payment made it), or null. */
export async function newestOrder(event: H3Event, lang: string): Promise<{ Id: string, Date: string, State: string, Total: number, Currency: string } | null> {
  if (!sessionToken(event)) { return null }
  const answer = await cartCall(event, 'GET', 'order/list', { Limit: 1, Offset: 0, CurrencyIsoCode: visitorCurrency(event), LanguageIsoCode: lang.toUpperCase() })
  const order = Array.isArray(answer?.Orders) ? answer.Orders[0] : null
  if (!order || !order.IdOrder) { return null }
  const total = order.Total || {}
  const toPay = Number(total.ToPay?.TaxIncl ?? (Number(total.Product?.TaxIncl || 0) + Number(total.Shipping?.TaxIncl || 0) - Number(total.Discount?.TaxIncl || 0)))
  return { Id: String(order.IdOrder), Date: String(order.DateAdd || ''), State: String(order.State?.Label || ''), Total: Math.round(toPay * 100) / 100, Currency: String(answer.Currency?.IsoCode || 'EUR') }
}

const NAME = /^[\p{L}\p{M}' .-]{1,60}$/u

/**
 * The delivery and the invoice address of the customer, each told to Digipart (customer/address/type; the delivery one last: that call also writes the cart), then written on the cart of the
 * site with its delivery method (cart/carrier keeps the method and its relay point, and takes both addresses).
 */
async function settleAddresses(event: H3Event, lang: string, delivery: CheckoutAddress, idInvoice: number): Promise<void> {
  if (idInvoice > 0 && idInvoice !== delivery.IdAddress) {
    await cartCall(event, 'PUT', 'customer/address/type', { IdAddress: idInvoice, IsInvoice: 'true', IsDelivery: 'false' })
    await cartCall(event, 'PUT', 'customer/address/type', { IdAddress: delivery.IdAddress, IsDelivery: 'true', IsInvoice: 'false' })
  } else {
    await cartCall(event, 'PUT', 'customer/address/type', { IdAddress: delivery.IdAddress, IsDelivery: 'true', IsInvoice: 'true' })
  }
  const id = cartId(event)
  const raw = id ? await cartCall(event, 'GET', 'cart', { IdCart: id, CurrencyIsoCode: visitorCurrency(event), CountryIsoCode: delivery.CountryIsoCode, LanguageIsoCode: lang.toUpperCase() }) : null
  const carrier = raw?.Shipping?.Carrier
  if (!Number(carrier?.IdCarrier)) { return }   // no delivery method yet: choosing one writes both addresses
  const relay = String(carrier.IdRelayPoint || '')
  await cartCall(event, 'PUT', 'cart/carrier', { IdCart: id, IdCarrier: Number(carrier.IdCarrier), IdRelayPoint: relay, CarrierType: relay ? 'RelayPoint' : '', CountryIsoCode: delivery.CountryIsoCode, IdAddress: delivery.IdAddress, IdAddressInvoice: idInvoice > 0 ? idInvoice : delivery.IdAddress })
}

/** What the visitor does on the order page. Returns '' or the reason it was refused; `code` 'login' = this e-mail has an account, the customer must log in. */
export async function changeCheckout(event: H3Event, body: any, lang: string): Promise<{ error: string, code?: string, relays?: any[] }> {
  const action = String(body?.Action || '')
  const id = cartId(event)
  if (action === 'logout') { signOut(event); return { error: '' } }
  if (action === 'login') { return { error: await signIn(event, body) } }
  if (!id) { return { error: 'Votre panier est vide.' } }
  if (action === 'contact') {
    const f = {
      Email: text(body?.Email, 150).toLowerCase(), Firstname: text(body?.Firstname, 60), Lastname: text(body?.Lastname, 60), Company: text(body?.Company, 100), Address1: text(body?.Address1, 150), Address2: text(body?.Address2, 150),
      Postcode: text(body?.Postcode, 20), City: text(body?.City, 100), CountryIsoCode: text(body?.CountryIsoCode, 2).toUpperCase(), MobilePhone: text(body?.MobilePhone, 30),
    }
    if (!NAME.test(f.Firstname) || !NAME.test(f.Lastname)) { return { error: 'Indiquez votre prénom et votre nom.' } }
    if (f.Address1.length < 3 || f.Postcode.length < 2 || f.City.length < 1 || !/^[A-Z]{2}$/.test(f.CountryIsoCode)) { return { error: 'Votre adresse est incomplète.' } }
    if (!/^\+?[0-9 ().-]{6,30}$/.test(f.MobilePhone)) { return { error: 'Indiquez un numéro de téléphone pour la livraison.' } }
    const countries = await cartCall(event, 'GET', 'country', { LanguageIsoCode: lang })
    if (!(countries?.ActiveCountries || []).some((c: any) => String(c.CountryIsoCode).toUpperCase() === f.CountryIsoCode)) { return { error: 'Nous ne livrons pas encore ce pays.' } }
    if (!sessionToken(event)) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.Email)) { return { error: 'Indiquez une adresse e-mail valable.' } }
      // an e-mail that already has an account must log in: Digipart would otherwise hand this visitor the account of someone else
      const free = await cartCall(event, 'POST', 'customer/email/available', { Email: f.Email })
      if (!free || free.status !== 'success') { return { error: 'Un compte existe déjà avec cette adresse e-mail : connectez-vous pour continuer.', code: 'login' } }
      const made = await cartCall(event, 'POST', 'customer', { Guest: 'true', ...f, LanguageIsoCode: lang.toUpperCase(), CurrencyIsoCode: visitorCurrency(event), IsInvoice: 'true', IsDelivery: 'true', IdCart: id })
      const token = String(made?.AuthData?.Token || '')
      if (!token) { return { error: 'Vos coordonnées n\'ont pas pu être enregistrées.' } }
      setSession(event, token)
      return { error: '' }
    }
    const { Email: _email, ...fields } = f
    const idAddress = Math.floor(Number(body?.IdAddress) || 0)
    const before = await addresses(event)
    const known = idAddress > 0 && before.some(a => a.IdAddress === idAddress)
    // an invoice address the customer chose apart from the delivery one stays the invoice address
    const wasDelivery = before.find((a: any) => a.IsDelivery), wasInvoice = before.find((a: any) => a.IsInvoice)
    const keptInvoice = wasDelivery && wasInvoice && wasInvoice.IdAddress !== wasDelivery.IdAddress && wasInvoice.IdAddress !== idAddress ? wasInvoice.IdAddress : 0
    const saved = known
      ? await cartCall(event, 'PUT', 'customer/address/update', { ...fields, IdAddress: idAddress, IsInvoice: keptInvoice ? 'false' : 'true', IsDelivery: 'true' })
      : await cartCall(event, 'POST', 'customer/address/add', { ...fields, IsInvoice: keptInvoice ? 'false' : 'true', IsDelivery: 'true' })
    if (!saved || saved.status === 'error') { return { error: 'Votre adresse n\'a pas pu être enregistrée.' } }
    const idDelivery = Math.floor(Number(saved.IdAddress) || 0) || (known ? idAddress : 0)
    if (keptInvoice && idDelivery > 0) { await settleAddresses(event, lang, { ...f, IdAddress: idDelivery, Country: '' }, keptInvoice) }
    else if (known) { await cartCall(event, 'PUT', 'customer/address/type', { IdAddress: idAddress, IsDelivery: 'true', IsInvoice: 'true' }) }
    return { error: '' }
  }
  if (action === 'billing') {
    if (!sessionToken(event)) { return { error: 'Validez vos coordonnées avant de choisir l\'adresse de facturation.' } }
    const list = await addresses(event)
    const delivery = (list.find((a: any) => a.IsDelivery) || list[0]) as CheckoutAddress | undefined
    if (!delivery) { return { error: 'Validez vos coordonnées avant de choisir l\'adresse de facturation.' } }
    if (body?.Same === true) { await settleAddresses(event, lang, delivery, delivery.IdAddress); return { error: '' } }
    const asked = Math.floor(Number(body?.IdAddress) || 0)
    const known = asked > 0 && asked !== delivery.IdAddress && list.some(a => a.IdAddress === asked)
    const typed = body?.Billing && typeof body.Billing === 'object' ? body.Billing : null
    if (!typed) {   // one of the customer's other addresses, as it is
      if (!known) { return { error: 'Cette adresse n\'a pas pu être choisie.' } }
      await settleAddresses(event, lang, delivery, asked)
      return { error: '' }
    }
    const b = {
      Firstname: text(typed.Firstname, 60), Lastname: text(typed.Lastname, 60), Company: text(typed.Company, 100), Address1: text(typed.Address1, 150), Address2: text(typed.Address2, 150),
      Postcode: text(typed.Postcode, 20), City: text(typed.City, 100), CountryIsoCode: text(typed.CountryIsoCode, 2).toUpperCase(), MobilePhone: text(typed.MobilePhone, 30),
    }
    if (!NAME.test(b.Firstname) || !NAME.test(b.Lastname)) { return { error: 'Indiquez le prénom et le nom de l\'adresse de facturation.' } }
    if (b.Address1.length < 3 || b.Postcode.length < 2 || b.City.length < 1 || !/^[A-Z]{2}$/.test(b.CountryIsoCode)) { return { error: 'Votre adresse de facturation est incomplète.' } }
    if (b.MobilePhone && !/^\+?[0-9 ().-]{6,30}$/.test(b.MobilePhone)) { return { error: 'Le numéro de téléphone de l\'adresse de facturation n\'est pas valable.' } }
    const countries = await cartCall(event, 'GET', 'country', { LanguageIsoCode: lang })
    if (!(countries?.ActiveCountries || []).some((c: any) => String(c.CountryIsoCode).toUpperCase() === b.CountryIsoCode)) { return { error: 'Ce pays n\'est pas proposé pour la facturation.' } }
    // Digipart makes a new address the delivery AND the invoice one: the delivery address is told again right after
    const saved = known
      ? await cartCall(event, 'PUT', 'customer/address/update', { ...b, IdAddress: asked, IsInvoice: 'true', IsDelivery: 'false' })
      : await cartCall(event, 'POST', 'customer/address/add', { ...b, IsInvoice: 'true', IsDelivery: 'false' })
    const idInvoice = Math.floor(Number(saved?.IdAddress) || 0) || (known ? asked : 0)
    if (!saved || saved.status === 'error' || idInvoice <= 0) { return { error: 'Votre adresse de facturation n\'a pas pu être enregistrée.' } }
    await settleAddresses(event, lang, delivery, idInvoice)
    return { error: '' }
  }
  if (action === 'carrier') {
    const idCarrier = Math.floor(Number(body?.IdCarrier) || 0)
    const iso = text(body?.CountryIsoCode, 2).toUpperCase()
    if (idCarrier <= 0) { return { error: 'Choisissez un mode de livraison.' } }
    const relay = text(body?.IdRelayPoint, 60)
    if (relay && !/^[A-Za-z0-9_.:-]{1,60}$/.test(relay)) { return { error: 'Ce point relais n\'a pas pu être choisi.' } }
    const list = sessionToken(event) ? await addresses(event) : []
    const address = (list.find((a: any) => a.IsDelivery) || list[0]) as CheckoutAddress | undefined
    const answer = await cartCall(event, 'PUT', 'cart/carrier', { IdCart: id, IdCarrier: idCarrier, IdRelayPoint: relay, CarrierType: relay ? 'RelayPoint' : '', CountryIsoCode: address?.CountryIsoCode || (/^[A-Z]{2}$/.test(iso) ? iso : ''), IdAddress: address?.IdAddress || '', IdAddressInvoice: billingOf(list as CheckoutAddress[], address)?.IdAddress || '' })
    return { error: answer && answer.IdCart ? '' : 'Ce mode de livraison n\'a pas pu être choisi.' }
  }
  return { error: 'Action inconnue.' }
}
