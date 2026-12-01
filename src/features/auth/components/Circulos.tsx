/*
 * Circulos.tsx — Círculos decorativos del fondo de las pantallas públicas ("íconosLogo" del Figma).
 * Módulo: auth.
 * © 2026 Equipo CuidaRed – INTEC. Todos los derechos reservados.
 *
 * Todas las medidas se expresan en "u" = 1/428 del menor lado de la ventana: en móvil reproduce el
 * Figma (lienzo 428 × 926) y en escritorio los círculos crecen sin salirse de sus esquinas.
 */
const CIRCULO = 'absolute rounded-full'
const FONDOS = {
  // Medidas tomadas del Figma «Iniciar sesión» (lienzo de 428 × 926).
  acceso: [
    'size-[calc(var(--u)*454)] right-[calc(var(--u)*-125)] bottom-[calc(var(--u)*-153)] bg-teal-100',
    'size-[calc(var(--u)*334)] left-[calc(var(--u)*-160)] top-[calc(var(--u)*-128)] bg-blue',
    'size-[calc(var(--u)*48)] left-[calc(var(--u)*154)] top-[calc(var(--u)*114)] bg-[#003f9e]',
    'size-[calc(var(--u)*42)] left-[calc(var(--u)*11)] bottom-[calc(var(--u)*33)] bg-teal',
    'size-[calc(var(--u)*24)] right-0 bottom-[calc(var(--u)*331)] bg-teal',
  ],
  portada: [
    '-right-28 -bottom-28 size-64 bg-teal-100 md:-right-36 md:-bottom-40 md:size-[30rem]',
    '-left-36 -top-26 size-64 bg-blue-100 md:-left-52 md:-top-32 md:size-[27rem]',
    'right-6 top-8 size-5 bg-[#003f9e] md:right-[8%] md:top-8 md:size-8',
    'left-5 bottom-4 size-3.5 bg-teal md:left-[3%] md:bottom-13 md:size-6',
    '-right-2 top-[53%] size-5 bg-blue md:top-[30%] md:size-9',
  ],
} as const

/** Mantiene las decoraciones en los bordes, fuera del logo y los campos del acceso móvil. */
const ACCESO_MOVIL = [
  'max-md:size-96 max-md:-right-60 max-md:-bottom-64',
  'max-md:size-72 max-md:-left-48 max-md:-top-44',
  'max-md:size-7 max-md:left-auto max-md:right-6 max-md:top-6',
  'max-md:size-8 max-md:-left-3 max-md:bottom-12',
  'max-md:size-5 max-md:-right-3 max-md:bottom-64',
]

export function Circulos({ variante = 'acceso', compacto = false }: { variante?: keyof typeof FONDOS; compacto?: boolean }) {
  return (
    <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden [--u:calc(min(100vw,100vh)/428)]" aria-hidden="true">
      {FONDOS[variante].map((clases, indice) => <span key={clases} className={`${CIRCULO} ${clases} ${compacto && variante === 'acceso' ? ACCESO_MOVIL[indice] : ''}`} />)}
    </div>
  )
}
