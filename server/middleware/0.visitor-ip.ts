// The address of the visitor, read once per request and kept on the event: every call this server makes to Digipart then carries it (X-Forwarded-For), so Digipart
// records the visitor and not this server. Digipart believes it only from the servers the shop trusts (module Cloudflare > « Adresses IP du serveur du site »).
export default defineEventHandler((event) => {
  event.context.visitorIp = readVisitorIp(event)
})
