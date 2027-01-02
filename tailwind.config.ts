import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        ink: '#111827',
        surface: '#FFFFFF',
        muted: '#F8FAFC',
        secondary: '#475569',
        border: '#E2E8F0',
        plot: {
          DEFAULT: '#1D4ED8',
          bg: '#DBEAFE',
        },
        farm: {
          DEFAULT: '#15803D',
          bg: '#DCFCE7',
        },
        screened: {
          DEFAULT: '#047857',
          bg: '#D1FAE5',
        },
        caution: {
          DEFAULT: '#B45309',
          bg: '#FEF3C7',
        },
        blocker: {
          DEFAULT: '#B91C1C',
          bg: '#FEE2E2',
        },
      },
      fontFamily: {
        sans: ['var(--font-inter)', 'var(--font-plus-jakarta)', '"Noto Sans Telugu"', '"Nirmala UI"', 'system-ui', 'sans-serif'],
        display: ['var(--font-plus-jakarta)', 'var(--font-inter)', '"Noto Sans Telugu"', '"Nirmala UI"', 'system-ui', 'sans-serif'],
        telugu: ['"Noto Sans Telugu"', '"Nirmala UI"', 'sans-serif'],
      },
      boxShadow: {
        floating: '0 4px 14px rgba(17, 24, 39, 0.12)',
        pill: '0 2px 8px rgba(17, 24, 39, 0.14)',
      },
    },
  },
  plugins: [],
};

export default config;
