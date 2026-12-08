/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './app/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './lib/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        paper: '#f8f6f0',
        ink: '#20241f',
        'ink-soft': '#4d544b',
        tomato: '#e65b3d',
        'tomato-dark': '#c6442c',
        sage: '#dde8dc',
        'sage-deep': '#4f7358',
        warm: '#eae5db',
        line: '#ded9ce',
        surface: '#ffffff',
        muted: '#777c73',
        'amber-ink': '#946118',
      },
      fontFamily: {
        sans: ['DM Sans Variable', 'DM Sans', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        display: ['Fraunces Variable', 'Georgia', 'serif'],
      },
      boxShadow: {
        card: '0 18px 50px -32px rgba(32, 36, 31, 0.32)',
        lift: '0 24px 60px -28px rgba(32, 36, 31, 0.42)',
      },
    },
  },
  plugins: [],
};
