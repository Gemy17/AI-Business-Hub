/** @type {import('tailwindcss').Config} */
const v = (name) => `rgb(var(--${name}) / <alpha-value>)`
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        bg: v('bg'),
        subtle: v('subtle'),
        surface: v('surface'),
        line: v('line'),
        ink: v('ink'),
        muted: v('muted'),
        faint: v('faint'),
        accent: v('accent'),
        'accent-ink': v('accent-ink'),
        good: v('good'),
        bad: v('bad'),
        btn: v('btn'),
        'btn-ink': v('btn-ink'),
        nav: v('nav'),
      },
      fontFamily: {
        sans: ['var(--font-body, "Inter var")', 'Inter', '-apple-system', 'BlinkMacSystemFont', '"SF Pro Text"', '"Segoe UI Variable Text"', '"Segoe UI"', 'Roboto', 'sans-serif'],
      },
      borderRadius: { xl: 'var(--r-xl, 14px)', '2xl': 'var(--r-2xl, 18px)', '3xl': 'var(--r-3xl, 24px)' },
      boxShadow: {
        card: '0 1px 2px rgb(0 0 0 / 0.04), 0 1px 1px rgb(0 0 0 / 0.02)',
        pop: '0 10px 40px -10px rgb(0 0 0 / 0.35), 0 2px 6px rgb(0 0 0 / 0.08)',
      },
      letterSpacing: { tightish: '-0.011em', tighter2: '-0.022em' },
    },
  },
  plugins: [],
}
