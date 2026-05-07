/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        torko: {
          50:  "#f0f4ff",
          100: "#dde6ff",
          200: "#c3d1ff",
          300: "#9db3ff",
          400: "#7088ff",
          500: "#4a5eff",
          600: "#2e38f5",
          700: "#2429de",
          800: "#1e22b3",
          900: "#1d218c",
        },
      },
    },
  },
  plugins: [],
};
