import type { Pillar } from './playbooks'

/*
 * General post templates that fit any business. The family's own posts (playbooks.ts) are added on top.
 * Words in {braces} are filled in from the business: {name}, {service}, {service2}, {area} (" in Hornsby" or ""),
 * {areaName}, {customers}, {job}, {cta}, {link}, {offer}, {event}, {tip}, {type}.
 * A template that needs something the business doesn't have (like an offer) is skipped.
 */
export const TEMPLATES: Record<Pillar, string[]> = {
  intro: [
    'Hi, we’re {name}! We help {customers}{area} with {service} and {service2}. Say hello or {ctaLower}: {link}',
    'New here? {name} is your local go-to for {service}{area}. Here’s what we do best 👇 {link}',
    'Three things to know about {name}: we do {service}, we do {service2}, and we really care about our {customers}. {cta}: {link}',
  ],
  service: [
    'Did you know we do {service}? Done properly, on time and with a smile. {cta}: {link}',
    'Spotlight on {service}. If it’s been on your to-do list, let us take care of it. {link}',
    'Looking for {service}{area}? That’s what we do every day at {name}. {cta} at {link}',
    'From {service} to {service2}, {name} has you covered{area}. {link}',
  ],
  tip: [
    'Quick tip: {tip} Save this for later 📌',
    'A tip from the {name} team: {tip} Got a question? Ask us below.',
    'Here’s something most people don’t know: {tip}',
  ],
  proof: [
    'Another happy {customerOne}! Thank you for choosing {name} for {service}. Want the same? {cta}: {link}',
    'We love hearing from our {customers}. Thanks for the kind words this week 💛 {link}',
    '“Would recommend!” Nothing makes our week like a happy {customerOne}. {cta}: {link}',
  ],
  offer: [
    'This week only: {offer}. {cta} at {link}',
    'Treat yourself: {offer}. Spots are limited, so get in quick. {link}',
    'Good news for new {customers}: {offer}. {cta}: {link}',
  ],
  behind: [
    'A peek behind the scenes at {name}. This is what goes into every {job}.',
    'Busy day for the {name} team{area}! Here’s what we’ve been up to.',
    'What you don’t see: the care that goes into {service}. Proud of the team today.',
  ],
  faq: [
    'You asked: “How do I get started with {name}?” It’s easy. {cta} at {link} and we’ll take it from there.',
    'Common question: “How long does {service} take?” It depends on the {job}, but we always tell you upfront. Ask us at {link}',
    'You asked: “Do you cover{area}?” Yes we do! {link}',
  ],
  seasonal: [
    '{event}! It’s the perfect time for {service}. {cta}: {link}',
    '{event}: we’re here to help. Book early, spots go fast. {link}',
    '{event} is nearly here. Get {service} sorted before the rush. {link}',
  ],
  team: [
    'Meet the people behind {name}. Friendly, local and great at {service}. Say hi 👋',
    'Our team is the reason our {customers} keep coming back. Thank you, team!',
  ],
  question: [
    'Quick question for you: what would you like to see more of from {name}? Tell us below 👇',
    'Be honest: is {service} on your to-do list right now? Reply with a 🙋',
    'Help us out: what’s the one thing you wish more {type}s did? Comment below.',
  ],
  cta: [
    'Ready when you are. {cta} at {link}',
    'It takes a minute to get started with {name}. {cta}: {link}',
  ],
  local: [
    'Proud to be part of the community{area}. Thanks for supporting local business 💛',
    'Shout out to our neighbours{area}! What’s your favourite local spot? Tell us below.',
    'Local and proud. {name} has been helping {customers}{area} with {service}. {link}',
  ],
}

/** Words that turn the business's customer word into one person ("parents" -> "parent"). */
export function one(plural: string) {
  if (/ies$/.test(plural)) return plural.replace(/ies$/, 'y')
  if (/ople$/.test(plural)) return plural.replace(/people$/, 'person')
  return plural.replace(/s$/, '')
}
