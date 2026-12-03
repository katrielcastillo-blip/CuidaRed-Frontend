/*
 * tailwind.config.ts — Configuración de Tailwind CSS de CuidaRed (SRS §18.1: paleta institucional,
 * tipografía y breakpoints definidos en el archivo de configuración de Tailwind).
 * Módulo: estilos globales.
 * © 2026 Equipo CuidaRed – INTEC. Todos los derechos reservados.
 *
 * Los valores replican los design tokens de src/styles/tokens.css (variables CSS que aún usan algunos
 * estilos en línea). Si cambias un color aquí, cámbialo también allí.
 */
import type { Config } from 'tailwindcss'

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    // Breakpoints del proyecto: móvil < 768 · tablet ≥ 768 · escritorio ≥ 1100
    screens: {
      sm: '480px',
      md: '768px',
      lg: '1100px',
      xl: '1400px',
    },
    extend: {
      colors: {
        // Marca
        navy: { DEFAULT: '#0c3b6e', 700: '#0a3160' },
        primary: '#003f9e',
        blue: { DEFAULT: '#378add', bright: '#3b8de0', 100: 'var(--c-blue-100)', principal: '#003f9e' },
        teal: { DEFAULT: '#14a085', 100: 'var(--c-teal-100)' },
        green: { DEFAULT: '#1d9e75' },
        // Superficies y texto
        bg: 'var(--c-bg)',
        surface: { DEFAULT: 'var(--c-surface)', 2: 'var(--c-surface-2)' },
        line: { DEFAULT: 'var(--c-border)', soft: 'var(--c-line-soft)' },
        ink: { DEFAULT: 'var(--c-text)', 2: 'var(--c-ink-2)' },
        muted: 'var(--c-muted)',
        // Semánticos (verde = normal · amarillo = advertencia · rojo = crítico), contraste WCAG AA
        danger: { DEFAULT: '#c0392b', 100: 'var(--c-danger-100)' },
        warning: { DEFAULT: '#d4880a', 700: 'var(--c-warning-text)', 100: 'var(--c-warning-100)' },
        success: { DEFAULT: '#14a085', 700: 'var(--c-success-text)', 100: 'var(--c-teal-100)' },
        info: { DEFAULT: '#378add', 100: 'var(--c-blue-100)' },
        // Nivel de riesgo
        riesgo: { alto: '#c0392b', medio: '#d4880a', bajo: '#1d9e75' },
      },
      // Escala tipográfica del rediseño (Figma «Sistema de diseño»): text-pantalla, text-seccion…
      fontSize: {
        // En rem (1rem = 16 px) para que «Tamaño del texto» (Accesibilidad, font-size de <html>) los escale.
        pantalla: ['1.75rem', { lineHeight: '2.125rem', fontWeight: '700' }],
        seccion: ['1.25rem', { lineHeight: '1.75rem', fontWeight: '600' }],
        tarjeta: ['1.125rem', { lineHeight: '1.5rem', fontWeight: '600' }],
        cuerpo: ['1rem', { lineHeight: '1.5rem' }],
        ayuda: ['0.875rem', { lineHeight: '1.25rem' }],
        etiqueta: ['0.75rem', { lineHeight: '1rem', letterSpacing: '0.5px', fontWeight: '700' }],
        nav: ['0.8125rem', { lineHeight: '1rem', fontWeight: '600' }],
      },
      fontFamily: {
        sans: ['"Inter Variable"', 'Inter', 'system-ui', '-apple-system', '"Segoe UI"', 'Roboto', 'sans-serif'],
        display: ['"Montserrat Variable"', 'Montserrat', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        sm: '7px',
        md: '12px',
        lg: '20px',
        card: '16px',
        pill: '999px',
      },
      boxShadow: {
        1: '0 1px 4px rgba(100, 116, 139, 0.42)',
        2: '0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -4px rgba(0, 0, 0, 0.1)',
      },
      backgroundImage: {
        'grad-auth': 'linear-gradient(180deg, #1f6fd0 0%, #14a085 100%)',
        'grad-splash': 'linear-gradient(180deg, #e6f1fb 0%, #3b8de0 100%)',
        'grad-success': 'linear-gradient(180deg, #e6f1fb 0%, #3b8de0 100%)',
        // Encabezados del rediseño: azul (general) y verde (recuperar contraseña); barra secundaria.
        'grad-encabezado': 'var(--grad-encabezado)',
        'grad-encabezado-verde': 'var(--grad-encabezado-verde)',
      },
      spacing: {
        gutter: 'var(--gutter)',
        appbar: 'var(--appbar-h)',
        bottomnav: 'var(--bottomnav-h)',
        sidebar: 'var(--sidebar-w)',
        // Objetivo táctil mínimo (RF-06 · WCAG 2.5.5): 48×48 px
        tap: '48px',
      },
      maxWidth: {
        content: 'var(--content-max)',
        form: '680px',
        auth: '460px',
      },
      minHeight: { tap: '48px' },
      minWidth: { tap: '48px' },
    },
  },
} satisfies Config
