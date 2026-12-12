/*
 * Fonts the owner can pick for the tutorial. They're free Google Fonts: the widget loads the chosen one from
 * Google Fonts on the website, and the Hub carries its own copy so the preview shows it too (no internet needed).
 */
import poppins400 from '@fontsource/poppins/files/poppins-latin-400-normal.woff2?url'
import poppins700 from '@fontsource/poppins/files/poppins-latin-700-normal.woff2?url'
import nunito400 from '@fontsource/nunito/files/nunito-latin-400-normal.woff2?url'
import nunito700 from '@fontsource/nunito/files/nunito-latin-700-normal.woff2?url'
import inter400 from '@fontsource/inter/files/inter-latin-400-normal.woff2?url'
import inter700 from '@fontsource/inter/files/inter-latin-700-normal.woff2?url'
import montserrat400 from '@fontsource/montserrat/files/montserrat-latin-400-normal.woff2?url'
import montserrat700 from '@fontsource/montserrat/files/montserrat-latin-700-normal.woff2?url'
import roboto400 from '@fontsource/roboto/files/roboto-latin-400-normal.woff2?url'
import roboto700 from '@fontsource/roboto/files/roboto-latin-700-normal.woff2?url'
import open_sans400 from '@fontsource/open-sans/files/open-sans-latin-400-normal.woff2?url'
import open_sans700 from '@fontsource/open-sans/files/open-sans-latin-700-normal.woff2?url'
import lato400 from '@fontsource/lato/files/lato-latin-400-normal.woff2?url'
import lato700 from '@fontsource/lato/files/lato-latin-700-normal.woff2?url'
import fredoka400 from '@fontsource/fredoka/files/fredoka-latin-400-normal.woff2?url'
import fredoka700 from '@fontsource/fredoka/files/fredoka-latin-700-normal.woff2?url'
import quicksand400 from '@fontsource/quicksand/files/quicksand-latin-400-normal.woff2?url'
import quicksand700 from '@fontsource/quicksand/files/quicksand-latin-700-normal.woff2?url'
import baloo_2400 from '@fontsource/baloo-2/files/baloo-2-latin-400-normal.woff2?url'
import baloo_2700 from '@fontsource/baloo-2/files/baloo-2-latin-700-normal.woff2?url'

export const FONTS: { name: string; files: string[] }[] = [
  { name: 'Poppins', files: [poppins400, poppins700] },
  { name: 'Nunito', files: [nunito400, nunito700] },
  { name: 'Inter', files: [inter400, inter700] },
  { name: 'Montserrat', files: [montserrat400, montserrat700] },
  { name: 'Roboto', files: [roboto400, roboto700] },
  { name: 'Open Sans', files: [open_sans400, open_sans700] },
  { name: 'Lato', files: [lato400, lato700] },
  { name: 'Fredoka', files: [fredoka400, fredoka700] },
  { name: 'Quicksand', files: [quicksand400, quicksand700] },
  { name: 'Baloo 2', files: [baloo_2400, baloo_2700] },
]
/** Fonts every computer has, so they need nothing loaded. */
export const SYSTEM_FONTS = ['Arial', 'Georgia', 'Verdana', 'Trebuchet MS', 'Tahoma']

let loaded = false
/** Makes the picker's fonts available in the Hub (for the preview). */
export function loadFonts() {
  if (loaded || typeof document === 'undefined') return
  loaded = true
  const css = FONTS.map((f) => f.files.map((u, i) => `@font-face{font-family:'${f.name}';font-style:normal;font-weight:${i ? 700 : 400};font-display:swap;src:url(${u}) format('woff2')}`).join('')).join('')
  const st = document.createElement('style')
  st.textContent = css
  document.head.appendChild(st)
}
