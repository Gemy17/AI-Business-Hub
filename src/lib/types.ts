// Shared data model. Every tool will read and write the SAME business record,
// so what one tool learns, the others know too.

export type ThemePref = 'light' | 'dark' | 'system'

export interface User {
  id: string
  name: string
  email: string
  provider: 'email' | 'google'
}

export interface Business {
  id: string
  name: string
  abn: string
  state: string
  logo?: string // data URL, square, whole logo fits inside (see logoImage.ts)
  /** The logo as uploaded or found (trimmed), wide logos stay wide. */
  logoWide?: string
  /** The logo has been fitted for the Hub's square and round spots. */
  logoReady?: boolean
  /** e.g. 'Building & construction', 'Online platform or marketplace' */
  industry: string
  /** What the business does, in the owner's words. */
  about: string
  /** Only for building businesses. */
  buildTypes: string[]
  teamSize: string
  helpWith: string[]
  currentTools: string[]
  createdAt: string
  /** Extra info the owner writes in their own words; every tool's AI will read it. */
  notes: string
  /** The business's website as read by the scanner. Every AI tool can use it. */
  website?: Website
  /** Brand look taken from the website, used to theme the app. */
  brand?: Brand
}

export interface WebsitePage { url: string; title: string; text: string }
export interface Website {
  url: string
  description: string
  pages: WebsitePage[]
  scannedAt: string
  /** The website sits behind a platform's sign-in (e.g. 'Lovable'), so nothing was read from it. */
  wall?: string
}
export interface Brand {
  /** Colours found on the site, most used first (hex). */
  colors: string[]
  /** The one used as the app's accent colour. */
  accent?: string
  font?: { family: string; data: string | null }
  /** The website's look, as the scanner saw it. The Hub's full theme is built from this. */
  design?: SiteDesign
  /** Owner's tweaks to the business design. */
  roundness?: 'site' | 'square' | 'soft' | 'round'
  /** Heading font the owner picked (e.g. the font in their logo). Wins over the website's. */
  headFont?: { family: string; data: string | null }
  /** 'logo' when the Hub worked the heading font out from the logo picture. */
  headFontFrom?: 'logo' | 'picked'
  /** The logo has been checked for its font (so it isn't checked again). */
  logoChecked?: boolean
  /** The design was made from the logo's colours (the website couldn't be read). */
  fromLogo?: boolean
  fonts?: boolean
  banner?: boolean
}
export interface SiteDesign {
  /** How much of the page each background colour covers (hex -> samples; 'image' for photos). */
  areas: Record<string, number>
  firstScreen: Record<string, number>
  /** 'bg|text' -> how often that text colour sits on that background. */
  pairs: Record<string, number>
  cards: { bg: string; under: string; radius: number; shadow: boolean; border: string | null }[]
  buttons: { bg: string; ink: string | null; radius: number; h: number; upper: boolean; weight: number; top: boolean; under: string }[]
  header: { bg: string; ink: string | null } | null
  title: string
  tagline: string
  heroImage: string | null
  bodyFont?: { family: string; data: string | null } | null
}

/** What the website scanner returns. */
export interface ScanResult {
  url: string
  name: string
  description: string
  abn: string
  state: string
  colors: string[]
  font: { family: string; data: string | null } | null
  logo: string | null
  design?: SiteDesign | null
  /** Set when the site sits behind a platform's sign-in (e.g. 'Lovable'): nothing was taken from it. */
  wall?: string
  pages: WebsitePage[]
  scannedAt: string
}
export interface ScanProgress { step: 'opening' | 'reading' | 'brand' | 'done'; pages?: number; title?: string; url?: string }

export interface Notification {
  id: string
  toolId: string // 'hub' or a tool id
  title: string
  body: string
  createdAt: string
  read: boolean
  /** In-app path that "Open" goes to. */
  link?: string
  kind?: 'action' | 'info' | 'success'
}

export interface Settings {
  theme: ThemePref
  /** 'business' = the whole Hub styled like the business's website. 'hub' = the standard look. */
  design?: 'business' | 'hub'
  emailUpdates: boolean
}
