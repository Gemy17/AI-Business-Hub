import type { LucideIcon } from 'lucide-react'
import { BadgeCheck, Brain, CalendarDays, Image, MapPin, Palette, PenLine, Printer, Send, Target } from 'lucide-react'
import type { MiniId } from './store'

export interface Mini { id: MiniId; name: string; desc: string; icon: LucideIcon; path: string; free: string }

/** Wave 1 mini-tools. Every one is free: no AI and no paid service. */
export const MINIS: Mini[] = [
  { id: 'brain', name: 'Marketing Brain', desc: 'Knows your business, plans every week and tells you what to do next.', icon: Brain, path: 'brain', free: 'Free' },
  { id: 'brand', name: 'Brand Kit', desc: 'Your logo, colours, fonts and voice, used by every mini-tool.', icon: Palette, path: 'tools/brand', free: 'Free' },
  { id: 'goals', name: 'Goals & Plan', desc: 'Pick a goal and get a plan made for your type of business.', icon: Target, path: 'tools/goals', free: 'Free' },
  { id: 'calendar', name: 'Content Calendar', desc: 'Everything planned, with holidays and seasons marked.', icon: CalendarDays, path: 'tools/calendar', free: 'Free' },
  { id: 'writer', name: 'Post Writer', desc: 'Posts for each network from hundreds of templates made for your business type.', icon: PenLine, path: 'tools/writer', free: 'Free (AI writing coming soon)' },
  { id: 'design', name: 'Design Studio', desc: 'Branded post pictures in your colours, fonts and logo.', icon: Image, path: 'tools/design', free: 'Free' },
  { id: 'flyer', name: 'Flyer & Poster Maker', desc: 'Print-ready flyers and posters with a QR code.', icon: Printer, path: 'tools/flyer', free: 'Free' },
  { id: 'reviews', name: 'Review Booster', desc: 'Asks happy customers for a Google review, the right way.', icon: BadgeCheck, path: 'tools/reviews', free: 'Free' },
  { id: 'google', name: 'Google Business', desc: 'Keeps your Google Business Profile fresh with weekly updates.', icon: MapPin, path: 'tools/google', free: 'Free' },
  { id: 'social', name: 'Social Autopilot', desc: 'Schedules and posts to Facebook, Instagram, Google, X, Reddit, YouTube and TikTok.', icon: Send, path: 'social', free: 'Free' },
]

/** Later waves, listed so owners know what's coming. Not built yet. */
export const LATER: { name: string; why: string }[] = [
  { name: 'Ad Builder', why: 'Needs an AI image and video service (Higgsfield)' },
  { name: 'Ads Manager (Meta and Google ads)', why: 'Spends ad money, needs Meta and Google ad approval' },
  { name: 'Email & SMS Sender', why: 'Next wave' },
  { name: 'Newsletter Builder', why: 'Next wave' },
  { name: 'Offer & Promo Builder', why: 'Next wave' },
  { name: 'Referral Program', why: 'Next wave' },
  { name: 'Lead Follow-up', why: 'Next wave' },
  { name: 'Results Dashboard', why: 'Next wave' },
  { name: 'Review Replier', why: 'Next wave' },
  { name: 'Reel & Video Planner', why: 'Later wave' },
  { name: 'Blog & Article Writer', why: 'Needs AI writing' },
  { name: 'Landing Page Builder', why: 'Later wave' },
  { name: 'SEO Checker', why: 'Later wave' },
  { name: 'Local Listings Checker', why: 'Later wave' },
  { name: 'Competitor Watch', why: 'Later wave' },
  { name: 'Trend & Idea Spotter', why: 'Later wave' },
  { name: 'Comment & DM Helper', why: 'Later wave' },
]
