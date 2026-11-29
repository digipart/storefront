// What the review form of the site asks (Avis clients > Formulaire du site of Digipart), checked: off, optional or required for each question.
const ASK = ['off', 'optional', 'required']

export function reviewForm(raw: any) {
  const ask = (v: unknown, fallback: string) => (ASK.includes(String(v)) ? String(v) : fallback)
  const url = String(raw?.TermsUrl ?? '')
  return {
    Title: ask(raw?.Title, 'required'), Comment: ask(raw?.Comment, 'optional'), Usage: ask(raw?.Usage, 'optional'), Nickname: ask(raw?.Nickname, 'required'), Age: ask(raw?.Age, 'optional'), Gender: ask(raw?.Gender, 'optional'),
    Recommend: raw?.Recommend !== false, Preview: raw?.Preview !== false, Terms: raw?.Terms !== false, TermsUrl: /^(\/[^\s<>"]*|https?:\/\/[^\s<>"]+)$/i.test(url) ? url.slice(0, 300) : '', Votes: raw?.Votes !== false, Report: raw?.Report !== false,
  }
}

