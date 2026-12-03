/* Animación decorativa local, automática y continua. © 2026 Equipo CuidaRed – INTEC. */
import { useEffect, useRef, useState } from 'react'
import type { AnimationItem } from 'lottie-web'
// JSON extraído sin cambios visuales de https://lottie.host/9cb7f4e7-58e2-4a9f-b096-eed831a45c6d/PHVydZnTCm.lottie
import fuente from '@/assets/animaciones/cuenta-inactiva.json?url'
import respaldo from '@/assets/stickers/acompanamiento.png'

const FOTOGRAMA_ESTATICO = 60

export function AnimacionSinCuenta() {
  const contenedor = useRef<HTMLDivElement>(null)
  const reproductor = useRef<AnimationItem | null>(null)
  const [estado, setEstado] = useState<'cargando' | 'lista' | 'error'>('cargando')
  const [reducido, setReducido] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)

  useEffect(() => {
    const preferencia = window.matchMedia('(prefers-reduced-motion: reduce)')
    const actualizar = () => setReducido(preferencia.matches)
    preferencia.addEventListener('change', actualizar)
    return () => preferencia.removeEventListener('change', actualizar)
  }, [])

  useEffect(() => {
    const peticion = new AbortController()
    let vigente = true
    let animacion: AnimationItem | undefined
    const cargar = async () => {
      try {
        const [modulo, respuesta] = await Promise.all([
          import('lottie-web/build/player/lottie_light'),
          fetch(fuente, { signal: peticion.signal }),
        ])
        if (!respuesta.ok) throw new Error('Animación no disponible')
        const datos: unknown = await respuesta.json()
        if (!vigente || !contenedor.current) return
        animacion = modulo.default.loadAnimation({
          container: contenedor.current,
          renderer: 'svg',
          animationData: datos,
          autoplay: !window.matchMedia('(prefers-reduced-motion: reduce)').matches && document.visibilityState === 'visible',
          loop: true,
          rendererSettings: { preserveAspectRatio: 'xMidYMid meet' },
        })
        animacion.setSubframe(false)
        reproductor.current = animacion
        animacion.addEventListener('DOMLoaded', () => { if (vigente) setEstado('lista') })
        animacion.addEventListener('data_failed', () => { if (vigente) setEstado('error') })
      } catch {
        if (vigente) setEstado('error')
      }
    }
    void cargar()
    return () => {
      vigente = false
      peticion.abort()
      animacion?.destroy()
      reproductor.current = null
    }
  }, [])

  useEffect(() => {
    if (estado !== 'lista') return
    const actualizar = () => {
      const animacion = reproductor.current
      if (!animacion) return
      if (reducido) animacion.goToAndStop(FOTOGRAMA_ESTATICO, true)
      else if (document.visibilityState !== 'visible') animacion.pause()
      else animacion.play()
    }
    actualizar()
    document.addEventListener('visibilitychange', actualizar)
    return () => document.removeEventListener('visibilitychange', actualizar)
  }, [estado, reducido])

  return (
    <div className="relative h-28 w-40 max-w-full" data-testid="animacion-sin-cuenta" data-estado={estado === 'lista' ? reducido ? 'estatica' : 'animada' : estado}>
      <div aria-hidden="true" className="relative mx-auto h-full w-40">
        <img src={respaldo} alt="" width={512} height={512} className={`absolute inset-0 size-full object-contain ${estado === 'lista' ? 'hidden' : ''}`} />
        <div ref={contenedor} className={`size-full ${estado === 'lista' ? '' : 'invisible'}`} />
      </div>
    </div>
  )
}
