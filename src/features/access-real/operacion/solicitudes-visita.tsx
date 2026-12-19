import { tr } from '@/i18n/traducir'
/* Bandeja de solicitudes compartida con Visitas. © 2026 Equipo CuidaRed – INTEC. */
import { useNavigate } from 'react-router-dom'
import { usePantallaSecundaria } from './marco/pantalla-secundaria'
import { SolicitudesExternas } from './solicitudes-externas'
import type { OperacionProps } from './visitas'

export function SolicitudesVisita({ base,token,cuenta,usuarioId }:OperacionProps) {
 const navigate=useNavigate()
 const visitas='/operacion/'+encodeURIComponent(cuenta.cuenta_id)+'/visitas'
 // R1: la flecha de la barra del marco regresa a Visitas (no hay enlace «Volver a visitas» dentro de la página).
 usePantallaSecundaria({ titulo: 'Solicitudes de visita', volver: visitas, etiquetaVolver: 'Volver a Visitas' })
 return <section aria-label={tr("Bandeja interna de solicitudes")}><SolicitudesExternas base={base} token={token} usuarioId={usuarioId}
  abrirVisita={id=>navigate(visitas+'?visita='+encodeURIComponent(id))}/></section>
}
