// Collapse explicitly formatted international numbers, preserving durations/reasons and JID domains.
export function blacklistPhoneArgs(args = []) {
  const text = args.join(' ')
  const normalized = text.replace(/(^|[\s,;])(\+?\d{1,3})[ \t]+(?:\((\d{1,4})\)|(\d{1,4}))[ \t]+(\d{4,5})[- ]?(\d{4})(?![\d@])/g,
    (match, boundary, country, areaParen, area, first, last) => {
      const phone = (country + (areaParen || area) + first + last).replace(/\D/g, '')
      return phone.length >= 8 && phone.length <= 15 ? boundary + phone : match
    })
  return normalized.split(/\s+/).filter(Boolean).flatMap(token => /^[+\d@a-z.\-:,;]+$/i.test(token) && /\d/.test(token)
    ? token.split(/[,;]/).filter(Boolean) : [token])
}
