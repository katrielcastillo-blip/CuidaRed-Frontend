import { Texto } from '@/i18n/Texto'
import { tr } from '@/i18n/traducir'
/*
 * Inicio.tsx — Inicio del voluntario (vista mínima): saludo, mensaje de bienvenida la primera vez, visitas de hoy y
 * próximas con el botón "Registrar visita", acceso a la visita no programada y aviso de conexión / pendientes.
 * Módulo: voluntario (V2 §Visita: solo registra que la visita ocurrió y deja una observación; RF-10).
 * © 2026 Equipo CuidaRed – INTEC. Todos los derechos reservados.
 */
import { Link } from 'react-router-dom'
import { CircleCheck, ClipboardPlus, HandHeart } from '@/components/icons'
import { useSession, useUser } from '@/domain/auth'
import { useEnLinea } from '@/domain/conectividad'
import { fechaLarga } from '@/domain/dates'
import { puede } from '@/domain/permisos'
import { usePendientes } from '@/domain/sync'
import type { Visita } from '@/domain/types'
import { Button, ButtonLink, Card, EmptyState } from '@/components/ui'
import { Page, useShell } from '@/layouts/AppShell'
import { AvisoConexion, TarjetaVisita } from '../components/Piezas'
import { useBienvenida, useMisAdultos, useMisVisitas } from '../lib/datos'

const ENLACE = 'inline-flex items-center min-h-12 px-2 text-sm font-semibold text-navy underline underline-offset-4'

export function Inicio() {
  const user = useUser()
  const { org } = useSession()
  const { base } = useShell()
  const enLinea = useEnLinea()
  const pendientes = usePendientes().length
  const adultos = useMisAdultos()
  const { hoy, proximas, atrasadas, registradasHoy, fichaDe } = useMisVisitas()
  const [bienvenida, cerrarBienvenida] = useBienvenida(user.id)
  const puedeRegistrar = puede(user, 'visitas:registrar')

  const lista = (visitas: Visita[], destacada: boolean) =>
    visitas.map((v) => {
      const ficha = fichaDe(v)
      return ficha ? <TarjetaVisita key={v.id} visita={v} ficha={ficha} destacada={destacada} /> : null
    })

  return (
    <Page title={tr("Inicio")} wide>
      <div className="flex flex-col gap-0.5">
        <p className="text-2xl font-bold leading-tight text-ink"><Texto>{"Hola, "}</Texto>{user.nombre}</p>
        <p className="text-sm font-semibold text-muted">{tr(fechaLarga())}</p>
      </div>

      {bienvenida && <Bienvenida nombre={user.nombre} organizacion={org?.nombre} ayuda={`${base}/ayuda`} onCerrar={cerrarBienvenida} />}

      <AvisoConexion enLinea={enLinea} pendientes={pendientes} />

      {!puedeRegistrar ? (
        <EmptyState title={tr("Tu cuenta no puede registrar visitas")} text="Comunícate con el administrador de tu organización para revisar tu acceso." />
      ) : (
        <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
          <div className="flex flex-col gap-6 min-w-0">
            {atrasadas.length > 0 && (
              <section className="flex flex-col gap-3" aria-labelledby="atrasadas-titulo">
                <h2 className="section-title" id="atrasadas-titulo"><Texto>{"Visitas sin registrar"}</Texto></h2>
                <p className="-mt-1 text-sm text-ink-2"><Texto>{"Pasó su día y aún no las registras. Si ya las hiciste, regístralas ahora."}</Texto></p>
                {tr(lista(atrasadas, true))}
              </section>
            )}

            <section className="flex flex-col gap-3" aria-labelledby="hoy-titulo">
              <h2 className="section-title" id="hoy-titulo"><Texto>{"Visitas de hoy"}</Texto></h2>
              {registradasHoy > 0 && (
                <p className="flex items-center gap-2 text-sm font-semibold text-success-700">
                  <CircleCheck size={18} aria-hidden /><Texto>{"Hoy ya registraste "}</Texto>{tr(registradasHoy)}<Texto>{" visita"}</Texto>{tr(registradasHoy === 1 ? '' : 's')}.
                </p>
              )}
              {hoy.length > 0 ? lista(hoy, true) : <p className="text-sm text-ink-2"><Texto>{"No tienes visitas programadas para hoy."}</Texto></p>}
            </section>
          </div>

          <div className="flex flex-col gap-6 min-w-0">
            <section className="flex flex-col gap-3" aria-labelledby="proximas-titulo">
              <div className="flex items-center justify-between gap-3">
                <h2 className="section-title" id="proximas-titulo"><Texto>{"Próximas visitas"}</Texto></h2>
                <Link to={`${base}/visitas`} className={ENLACE}><Texto>{"Ver todas"}</Texto></Link>
              </div>
              {proximas.length > 0 ? lista(proximas.slice(0, 3), false) : <p className="text-sm text-ink-2"><Texto>{"No hay visitas programadas para los próximos días."}</Texto></p>}
            </section>

            <section className="flex flex-col gap-3" aria-labelledby="libre-titulo">
              <h2 className="section-title" id="libre-titulo"><Texto>{"Visita no programada"}</Texto></h2>
              {adultos.length > 0 ? (
                <>
                  <p className="-mt-1 text-sm text-ink-2"><Texto>{"¿Visitaste a un adulto mayor que tienes asignado y no estaba en tu lista? Regístrala aquí."}</Texto></p>
                  <ButtonLink variant="soft" fullWidth to={`${base}/visitas/nueva`} icon={<ClipboardPlus size={22} aria-hidden />}><Texto>{"Registrar una visita no programada"}</Texto></ButtonLink>
                </>
              ) : (
                <EmptyState title={tr("Aún no tienes adultos asignados")} text="El coordinador te asignará los adultos mayores que debes visitar." />
              )}
            </section>
          </div>
        </div>
      )}
    </Page>
  )
}

/** Explica, la primera vez, qué puede y qué no puede hacer el voluntario (aceptación de la invitación, CR-184). */
function Bienvenida({ nombre, organizacion, ayuda, onCerrar }: { nombre: string; organizacion?: string; ayuda: string; onCerrar: () => void }) {
  return (
    <Card tone="info" className="flex flex-col gap-3" role="region" aria-labelledby="bienvenida-titulo">
      <div className="flex items-center gap-3">
        <HandHeart size={28} className="flex-none text-navy" aria-hidden />
        <h2 className="text-xl font-bold leading-tight text-navy" id="bienvenida-titulo"><Texto>{"Te damos la bienvenida, "}</Texto>{nombre}
        </h2>
      </div>
      <p className="text-base text-ink">{tr(organizacion ? `Ya formas parte de ${organizacion} como voluntario.` : 'Ya formas parte del equipo como voluntario.')}<Texto>{" Aquí puedes:"}</Texto></p>
      <ul className="flex flex-col gap-2 pl-6 list-disc marker:text-navy text-base text-ink">
        <li><Texto>{"Ver los adultos mayores que el coordinador te asignó y cómo llegar a su casa."}</Texto></li>
        <li><Texto>{"Registrar que la visita se realizó y dejar una observación."}</Texto></li>
      </ul>
      <p className="text-sm text-ink-2"><Texto>{"No verás información médica ni necesidades. Si notas algo urgente, avisa al coordinador."}</Texto></p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={onCerrar}><Texto>{"Entendido"}</Texto></Button>
        <ButtonLink variant="ghost" to={ayuda}><Texto>{"Ver la ayuda"}</Texto></ButtonLink>
      </div>
    </Card>
  )
}
