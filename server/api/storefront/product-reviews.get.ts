// The reviews of a product page (Digipart api/storefront/product-reviews.php): the summary, a page of reviews filtered by note and sorted, and what the review form asks. `limit=0`: summary and form only.
const SORTS = ['recent', 'helpful', 'best', 'worst']
const CODES = { age: ['u18', '18-24', '25-34', '35-44', '45-54', '55-64', '65+'], gender: ['female', 'male', 'other'], usage: ['lt1w', '1w', '1m', '3m', '6m', '1y'] }
export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  const id = Math.floor(Number(query.id) || 0)
  const ratings = String(query.ratings ?? '').split(',').map(Number).filter(n => Number.isInteger(n) && n >= 1 && n <= 5)
  const sort = SORTS.includes(String(query.sort)) ? String(query.sort) : 'recent'
  const offset = Math.max(0, Math.min(10000, Math.floor(Number(query.offset) || 0)))
  const limit = query.limit === undefined ? 6 : Math.max(0, Math.min(20, Math.floor(Number(query.limit) || 0)))
  const empty = { Total: 0, Average: 0, Distribution: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 }, RecommendRate: null, Count: 0, Offset: offset, Items: [], Form: reviewForm(null) }
  if (id < 1) { return empty }
  const answer = await digipart<any>(event, 'product-reviews.php', { IdProduct: id, Ratings: ratings.join(','), Sort: sort, Offset: offset, Limit: limit }).catch(() => null)
  if (!answer) { return empty }
  const text = (value: unknown, max: number) => String(value ?? '').replace(/[\u0000-\u0009\u000b-\u001f]+/g, ' ').trim().slice(0, max)
  const code = (value: unknown, list: string[]) => (list.includes(String(value)) ? String(value) : '')
  const d = answer.Distribution || {}
  return {
    Total: Number(answer.Total) || 0, Average: Number(answer.Average) || 0, Count: Number(answer.Count) || 0, Offset: offset,
    Distribution: { 5: Number(d[5]) || 0, 4: Number(d[4]) || 0, 3: Number(d[3]) || 0, 2: Number(d[2]) || 0, 1: Number(d[1]) || 0 },
    RecommendRate: answer.RecommendRate === null || answer.RecommendRate === undefined ? null : Math.max(0, Math.min(100, Number(answer.RecommendRate) || 0)),
    Items: (Array.isArray(answer.Items) ? answer.Items : []).slice(0, 20).map((r: any) => ({
      Id: Number(r.Id) || 0, Rating: Number(r.Rating) || 0, Title: text(r.Title, 60), Comment: text(r.Comment, 2000), Date: text(r.Date, 10), Author: text(r.Author, 60),
      AgeRange: code(r.AgeRange, CODES.age), Gender: code(r.Gender, CODES.gender), UsageDuration: code(r.UsageDuration, CODES.usage),
      Recommend: typeof r.Recommend === 'boolean' ? r.Recommend : null, Verified: r.Verified === true, Featured: r.Featured === true, Up: Number(r.Up) || 0, Down: Number(r.Down) || 0,
    })).filter((r: any) => r.Id > 0),
    Form: reviewForm(answer.Form),
  }
})
