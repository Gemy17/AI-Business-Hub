import type { Ctx } from './brain'

/*
 * SEO Checker (built in): free checks on what the website scan already read. No AI, nothing sent anywhere.
 * Each tip says what to change in plain words.
 */
export interface SeoTip { id: string; ok: boolean; text: string; why: string }

export function seoTips(c: Ctx): SeoTip[] {
  const site = c.b?.website
  if (!site) return [{ id: 'site', ok: false, text: 'Add your website in Settings, Business', why: 'Then this can check how easy it is for Google to find you.' }]
  if (site.wall) return [{ id: 'wall', ok: false, text: 'Your website is behind a sign-in page', why: 'Google can’t read pages behind a sign-in. Make your home page public.' }]
  const home = site.pages[0]
  const all = site.pages.map((p) => `${p.title}\n${p.text}`).join('\n').toLowerCase()
  const title = home?.title || ''
  const service = (c.profile.services[0] || c.profile.type).toLowerCase()
  const tips: SeoTip[] = [
    { id: 'title', ok: !!title && title.length <= 65 && title.length >= 15, text: title ? (title.length > 65 ? 'Your page title is too long' : title.length < 15 ? 'Your page title is very short' : 'Your page title is a good length') : 'Your home page has no title', why: 'The title is the blue link in Google. Aim for 30 to 60 characters, like “Service in Area | Business”.' },
    { id: 'title-service', ok: title.toLowerCase().includes(service.split(' ')[0]), text: `Put “${service}” in your page title`, why: 'Google matches searches to the words in your title.' },
    { id: 'desc', ok: !!site.description && site.description.length >= 70 && site.description.length <= 170, text: !site.description ? 'Add a description to your home page' : site.description.length < 70 ? 'Make your Google description longer' : 'Make your Google description shorter', why: 'The grey text under the link in Google. 120 to 160 characters that say what you do and where.' },
  ]
  if (c.area) tips.push({ id: 'area', ok: all.includes(c.area.toLowerCase()), text: `Mention ${c.area} on your website`, why: 'People search “near me” or by suburb. Saying where you work helps you show up.' })
  tips.push({ id: 'contact', ok: !!(c.profile.phone || c.profile.email), text: 'Show a phone number or email', why: 'Google and customers both look for an easy way to contact you.' })
  tips.push({ id: 'pages', ok: site.pages.length >= 3, text: site.pages.length >= 3 ? `${site.pages.length} pages found` : 'Add a page for each main service', why: 'A page per service gives Google more ways to send people to you.' })
  tips.push({ id: 'words', ok: (home?.text.length || 0) >= 600, text: (home?.text.length || 0) >= 600 ? 'Your home page has enough words' : 'Add more words to your home page', why: 'A few short paragraphs about what you do, who for and where helps Google understand you.' })
  return tips
}
