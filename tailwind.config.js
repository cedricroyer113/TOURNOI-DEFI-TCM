/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        court: {
          50: '#eef8f0', 100: '#d6efdb', 200: '#addfb8', 300: '#7cc98d',
          400: '#4caf63', 500: '#2a9447', 600: '#1f7a39', 700: '#196130',
          800: '#154d28', 900: '#0f3a1f', 950: '#08230f',
        },
        ball: { DEFAULT: '#d8ee3a', soft: '#f2f9c4', dark: '#a9bd16' },
        ink: { DEFAULT: '#121a15', soft: '#3c4a41', mute: '#6f7d74' },
        mist: '#f3f6f3',
      },
      fontFamily: {
        sans: ['Barlow', 'system-ui', 'sans-serif'],
        display: ['"Barlow Condensed"', 'Barlow', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(15,58,31,0.06), 0 4px 14px rgba(15,58,31,0.06)',
        lift: '0 8px 30px rgba(15,58,31,0.18)',
      },
    },
  },
  plugins: [],
};
