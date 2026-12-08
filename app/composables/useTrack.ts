// The events of the shop the trackers are told (app/utils/trackers.ts), from what the engine shows: a product, a listing, a cart, an order. Nothing is sent in a theme preview or on a site
// without tracker. The cart of the order is kept for the page « Merci » (the paid cart is gone when it shows).
const KEPT = 'sf-track-cart'

export function useTrack() {
  const tracking = useState<any>('sf-tracking', () => null)   // set by app.vue: the trackers of the site
  const on = () => import.meta.client && !!tracking.value
  const item = (line: any) => ({ item_id: Number(line.IdProduct ?? line.Id) || 0, item_name: String(line.Name || ''), ...(line.Brand ? { item_brand: String(line.Brand) } : {}), ...(line.Variant ? { item_variant: String(line.Variant) } : {}), price: Number(line.Price) || 0, quantity: Number(line.Quantity) || 1 })
  const ofCart = (cart: any) => ({ currency: String(cart?.Currency || 'EUR'), value: Number(cart?.ToPay) || 0, shipping: Number(cart?.Shipping) || 0, coupon: (cart?.Codes || []).map((code: any) => code.Code).filter(Boolean).join(','), items: (cart?.Lines || []).map(item) })
  const send = (name: string, data: Record<string, unknown>) => { if (on()) { sendTrack(name, data) } }

  return {
    viewItem: (product: any) => send('view_item', { currency: String(product?.Currency || 'EUR'), value: Number(product?.Price) || 0, items: [item(product)] }),
    viewList: (name: string, products: any[]) => send('view_item_list', { item_list_name: name, items: (products || []).slice(0, 48).map((product, index) => ({ ...item(product), index })) }),
    search: (term: string) => send('search', { search_term: String(term).slice(0, 100) }),
    addToCart: (line: any, currency: string) => send('add_to_cart', { currency, value: (Number(line.Price) || 0) * (Number(line.Quantity) || 1), items: [item(line)] }),
    removeFromCart: (line: any, currency: string) => send('remove_from_cart', { currency, value: (Number(line.Price) || 0) * (Number(line.Quantity) || 1), items: [item(line)] }),
    beginCheckout: (cart: any) => send('begin_checkout', ofCart(cart)),
    shippingInfo: (cart: any, carrier: string) => send('add_shipping_info', { ...ofCart(cart), shipping_tier: carrier }),
    paymentInfo: (cart: any, method: string) => {
      const data = ofCart(cart)
      try { sessionStorage.setItem(KEPT, JSON.stringify(data)) } catch { /* the order is then told without its lines */ }
      send('add_payment_info', { ...data, payment_type: method })
    },
    purchase: (order: any) => {
      let kept: any = {}
      try { kept = JSON.parse(sessionStorage.getItem(KEPT) || '{}'); sessionStorage.removeItem(KEPT) } catch { /* no lines */ }
      send('purchase', { ...kept, transaction_id: String(order?.Id || ''), value: Number(order?.Total) || Number(kept.value) || 0, currency: String(order?.Currency || kept.currency || 'EUR') })
    },
  }
}
