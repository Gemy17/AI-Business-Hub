/*
 * Built-in characters the owner can pick from (drawn here, never AI-generated). Each takes the tutorial's
 * button colour, and is saved as a small picture, the same way an uploaded one is.
 */
const eyes = (y = 40) => `<circle cx="30" cy="${y}" r="5" fill="#fff"/><circle cx="54" cy="${y}" r="5" fill="#fff"/><circle cx="31" cy="${y + 1}" r="2.4" fill="#111"/><circle cx="55" cy="${y + 1}" r="2.4" fill="#111"/>`
const smile = (y = 55) => `<path d="M30 ${y}q12 10 24 0" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round"/>`
const svg = (body: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 84 84">${body}</svg>`

export const CHARACTERS: { id: string; name: string; draw: (accent: string) => string }[] = [
  { id: 'sunny', name: 'Sunny', draw: (a) => svg(`<circle cx="42" cy="44" r="36" fill="${a}"/>${eyes()}${smile()}`) },
  { id: 'robo', name: 'Robo', draw: (a) => svg(`<line x1="42" y1="6" x2="42" y2="18" stroke="${a}" stroke-width="4" stroke-linecap="round"/><circle cx="42" cy="6" r="4" fill="${a}"/><rect x="10" y="18" width="64" height="56" rx="16" fill="${a}"/><rect x="18" y="28" width="48" height="26" rx="10" fill="#fff" opacity=".25"/><circle cx="31" cy="41" r="6" fill="#fff"/><circle cx="53" cy="41" r="6" fill="#fff"/><circle cx="31" cy="41" r="2.6" fill="#111"/><circle cx="53" cy="41" r="2.6" fill="#111"/><rect x="30" y="60" width="24" height="5" rx="2.5" fill="#fff"/><rect x="4" y="38" width="6" height="16" rx="3" fill="${a}"/><rect x="74" y="38" width="6" height="16" rx="3" fill="${a}"/>`) },
  { id: 'star', name: 'Star', draw: (a) => svg(`<path d="M42 4l10.6 22.4 24.4 3-18 17 4.6 24.2L42 58.8 20.4 70.6 25 46.4 7 29.4l24.4-3z" fill="${a}" stroke="${a}" stroke-width="4" stroke-linejoin="round"/>${eyes(38)}<path d="M33 50q9 7 18 0" stroke="#fff" stroke-width="3.5" fill="none" stroke-linecap="round"/>`) },
  { id: 'kit', name: 'Kit', draw: (a) => svg(`<path d="M12 30L16 6l20 16zM72 30L68 6 48 22z" fill="${a}"/><circle cx="42" cy="46" r="32" fill="${a}"/>${eyes(42)}<path d="M39 52h6l-3 4z" fill="#fff"/><path d="M34 58q4 4 8 0q4 4 8 0" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M14 50h12M14 56h12M58 50h12M58 56h12" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".8"/>`) },
  { id: 'hoot', name: 'Hoot', draw: (a) => svg(`<path d="M14 22l10 8M70 22l-10 8" stroke="${a}" stroke-width="6" stroke-linecap="round"/><ellipse cx="42" cy="48" rx="32" ry="32" fill="${a}"/><circle cx="29" cy="40" r="11" fill="#fff"/><circle cx="55" cy="40" r="11" fill="#fff"/><circle cx="30" cy="41" r="5" fill="#111"/><circle cx="56" cy="41" r="5" fill="#111"/><path d="M37 52l5 8 5-8z" fill="#FFB200"/><path d="M26 66q16 8 32 0" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round" opacity=".6"/>`) },
  { id: 'pup', name: 'Pup', draw: (a) => svg(`<ellipse cx="14" cy="34" rx="9" ry="18" fill="${a}" opacity=".75"/><ellipse cx="70" cy="34" rx="9" ry="18" fill="${a}" opacity=".75"/><circle cx="42" cy="44" r="32" fill="${a}"/>${eyes(38)}<ellipse cx="42" cy="54" rx="13" ry="10" fill="#fff" opacity=".9"/><ellipse cx="42" cy="50" rx="5" ry="3.5" fill="#111"/><path d="M38 58q4 3 8 0" stroke="#111" stroke-width="2.5" fill="none" stroke-linecap="round"/>`) },
]
/** The character as a picture the widget can show (a data URL). */
export const characterUrl = (id: string, accent: string) => {
  const c = CHARACTERS.find((x) => x.id === id) ?? CHARACTERS[0]
  return 'data:image/svg+xml;utf8,' + encodeURIComponent(c.draw(accent))
}
