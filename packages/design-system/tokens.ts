/**
 * Espejo tipado de tokens.css, para consumo desde TS/JS (Framer Motion,
 * lógica condicional, etc.) sin tener que leer custom properties en runtime.
 * Mantener ambos archivos sincronizados a mano — son pocos valores y no
 * vale la pena un generador todavía.
 */

export const color = {
  brand: {
    50: "hsl(231 62% 97%)",
    100: "hsl(231 62% 93%)",
    200: "hsl(231 62% 85%)",
    300: "hsl(231 62% 74%)",
    400: "hsl(231 62% 62%)",
    500: "hsl(231 62% 50%)",
    600: "hsl(231 62% 42%)",
    700: "hsl(231 62% 34%)",
    800: "hsl(231 62% 26%)",
    900: "hsl(231 62% 18%)",
    950: "hsl(231 62% 11%)",
  },
  neutral: {
    0: "hsl(0 0% 100%)",
    50: "hsl(220 20% 98%)",
    100: "hsl(220 16% 95%)",
    200: "hsl(220 14% 89%)",
    300: "hsl(220 12% 78%)",
    400: "hsl(220 10% 62%)",
    500: "hsl(220 9% 46%)",
    600: "hsl(220 12% 34%)",
    700: "hsl(220 16% 24%)",
    800: "hsl(220 20% 15%)",
    900: "hsl(220 24% 9%)",
    950: "hsl(220 28% 5%)",
  },
  success: "hsl(152 55% 40%)",
  warning: "hsl(38 92% 50%)",
  danger: "hsl(4 74% 52%)",
  estimado: {
    bg: "hsl(38 92% 95%)",
    border: "hsl(38 92% 50%)",
    text: "hsl(30 80% 30%)",
  },
} as const;

export const space = {
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  6: 24,
  8: 32,
  12: 48,
  16: 64,
  24: 96,
  32: 128,
} as const;

export const fontSize = {
  xs: "0.64rem",
  sm: "0.8rem",
  base: "1rem",
  lg: "1.25rem",
  xl: "1.563rem",
  "2xl": "1.953rem",
  "3xl": "2.441rem",
  "4xl": "3.052rem",
  "5xl": "3.815rem",
} as const;

export const shadow = {
  sm: "0 1px 2px hsl(220 24% 9% / 0.06), 0 1px 1px hsl(220 24% 9% / 0.04)",
  md: "0 2px 4px hsl(220 24% 9% / 0.06), 0 4px 8px hsl(220 24% 9% / 0.08)",
  lg: "0 4px 8px hsl(220 24% 9% / 0.06), 0 12px 24px hsl(220 24% 9% / 0.10)",
  xl: "0 8px 16px hsl(220 24% 9% / 0.08), 0 24px 48px hsl(220 24% 9% / 0.14)",
} as const;

/** Duraciones en ms — usar con Framer Motion / GSAP, no valores sueltos. */
export const duration = {
  fast: 120,
  base: 200,
  slow: 320,
  slower: 480,
} as const;

export const easing = {
  outExpo: [0.16, 1, 0.3, 1],
  inOutQuart: [0.76, 0, 0.24, 1],
  spring: [0.34, 1.56, 0.64, 1],
} as const;

export const tokens = { color, space, fontSize, shadow, duration, easing } as const;
export default tokens;
