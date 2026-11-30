

/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        dashbg: '#F5F6FA',
        dashblue: '#4880FF',
      },
    },
  },
  plugins: [],
};