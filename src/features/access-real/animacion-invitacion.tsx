/* Animación de invitación proporcionada por el proyecto, alojada en la PWA. © 2026 Equipo CuidaRed – INTEC. */
import { useEffect, useRef, useState } from 'react'
import type { AnimationItem } from 'lottie-web'
import { Icono } from '@/components/ui'
import fuente from '@/assets/animaciones/invitacion-cuenta.json?url'

export function AnimacionInvitacion() {
  const contenedor = useRef<HTMLDivElement>(null)
  const [estado, setEstado] = useState('cargando')

  useEffect(() => {
    const peticion = new AbortController()
    const movimiento = window.matchMedia('(prefers-reduced-motion: reduce)')
    let vigente = true
    let animacion: AnimationItem | undefined
    const actualizar = () => {
      if (!animacion) return
      if (movimiento.matches) animacion.goToAndStop(65, true)
      else if (document.visibilityState !== 'visible') animacion.pause()
      else animacion.play()
      if (vigente) setEstado(movimiento.matches ? 'estatica' : 'animada')
    }
    const cargar = async () => {
      try {
        const [modulo, respuesta] = await Promise.all([
          import('lottie-web/build/player/lottie_light'), fetch(fuente, { signal: peticion.signal }),
        ])
        if (!respuesta.ok) throw new Error('Animación no disponible')
        const datos: unknown = await respuesta.json()
        if (!vigente || !contenedor.current) return
        animacion = modulo.default.loadAnimation({ container: contenedor.current, renderer: 'svg', animationData: datos,
          autoplay: !movimiento.matches && document.visibilityState === 'visible', loop: true,
          rendererSettings: { preserveAspectRatio: 'xMidYMid meet' } })
        animacion.setSubframe(false)
        animacion.addEventListener('DOMLoaded', actualizar)
        animacion.addEventListener('data_failed', () => { if (vigente) setEstado('error') })
      } catch {
        if (vigente) setEstado('error')
      }
    }
    void cargar()
    movimiento.addEventListener('change', actualizar)
    document.addEventListener('visibilitychange', actualizar)
    return () => {
      vigente = false
      peticion.abort()
      movimiento.removeEventListener('change', actualizar)
      document.removeEventListener('visibilitychange', actualizar)
      animacion?.destroy()
    }
  }, [])

  const lista = estado === 'animada' || estado === 'estatica'
  return <div aria-hidden="true" data-testid="animacion-invitacion" data-estado={estado}
    className="relative mx-auto size-[clamp(96px,21dvh,160px)] shrink-0">
    <div ref={contenedor} className={`size-full ${lista ? '' : 'invisible'}`} />
    {!lista && <span className="absolute inset-0 grid place-items-center text-primary"><Icono nombre="mail" tamano={64} /></span>}
  </div>
}
