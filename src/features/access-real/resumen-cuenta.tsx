import { localeActual } from '@/i18n/preferencias'
import { Texto } from '@/i18n/Texto'
import { tr } from '@/i18n/traducir'
/*
 * resumen-cuenta.tsx — Invitaciones pendientes y resumen de la cuenta activa en la pantalla "Mi cuenta".
 * Módulo: access-real (fase 2 · cuentas y membresías).
 * © 2026 Equipo CuidaRed – INTEC. Todos los derechos reservados.
 *
 * Las invitaciones se aceptan o rechazan con POST /me/membresias/:id/aceptar|rechazar y luego se vuelve a consultar
 * /me. El resumen muestra tipo, rol y estado de la suscripción (GET /cuentas/:id/suscripcion), los días de prueba que
 * quedan y el aviso de "sin acceso operativo" cuando la prueba o el plan vencieron. Es informativo: el servidor decide
 * qué se puede hacer en cada petición.
 */
import { avisar } from '@/domain/avisos'
import { useEffect, useRef, useState } from 'react'
import { Aviso, Button, ButtonLink, Datum, Icono } from '@/components/ui'
import { obtenerSuscripcion, type Suscripcion } from './api/cuentas'
import { aceptarMembresia, rechazarMembresia } from './api/miembros'
import type { CuentaMe } from './client'
import { puedeConsultarSuscripcion, puedeGestionarMiembros, ROL_TEXTO, suscripcionTexto, TIPO_TEXTO } from './cuentas-datos'
import { mensajeDeError } from './errores'
import { ModalInvitacion } from './modal-invitacion'

/* ───────────── Invitaciones pendientes ───────────── */

export function InvitacionesPendientes({ pendientes, token, onResuelta, cerradas, onCerrar }: {
  pendientes: CuentaMe[]; token: string; onResuelta: () => void; cerradas?: string[]; onCerrar?: (ids: string[]) => void
}) {
  const [ocupada, setOcupada] = useState<string | null>(null)
  const [errores, setErrores] = useState<Record<string, string>>({})
  const [cerradasLocales, setCerradasLocales] = useState<string[]>([])
  const [resueltas, setResueltas] = useState<string[]>([])
  const [seleccionada, seleccionar] = useState<string | null>(null)
  const resumen = useRef<HTMLElement>(null)
  const ocultas = cerradas ?? cerradasLocales
  const disponibles = pendientes.filter(p => p.membresia_id && !resueltas.includes(p.membresia_id))
  const invitacion = disponibles.find(p => p.membresia_id === seleccionada)
    ?? disponibles.find(p => !ocultas.includes(p.membresia_id!))
  const guardarCierre = (ids: string[]) => {
    const nuevas = [...new Set([...ocultas, ...ids])]
    setCerradasLocales(nuevas)
    onCerrar?.(nuevas)
  }
  const cerrar = () => {
    if (ocupada) return
    guardarCierre(disponibles.map(p => p.membresia_id!))
    seleccionar(null)
    requestAnimationFrame(() => resumen.current?.querySelector('button')?.focus({ preventScroll: true }))
  }
  const resolver = async (invitacion: CuentaMe, aceptar: boolean) => {
    const membresiaId = invitacion.membresia_id
    if (!membresiaId || ocupada) return
    setOcupada(membresiaId)
    setErrores((actuales) => {
      const sinError = { ...actuales }
      delete sinError[membresiaId]
      return sinError
    })

    try {
      if (aceptar) await aceptarMembresia(token, membresiaId)
      else await rechazarMembresia(token, membresiaId)
      setResueltas(ids => [...ids, membresiaId])
      guardarCierre([membresiaId])
      seleccionar(null)
      avisar(
        aceptar
          ? `Aceptaste la invitación a ${invitacion.nombre}. Ya puedes trabajar en esa cuenta desde "Mis cuentas".`
          : `Rechazaste la invitación a ${invitacion.nombre}. Si fue un error, pide que te inviten de nuevo.`,
      )
      onResuelta()
    } catch (issue) {
      setErrores((actuales) => ({ ...actuales, [membresiaId]: mensajeDeError(issue) }))
    } finally {
      setOcupada(null)
    }
  }

  if (disponibles.length === 0) return null
  return (
    <section ref={resumen} aria-label={tr('Invitaciones pendientes')} data-testid="resumen-invitaciones">
      <Button variant="outline" size="sm" fullWidth className="md:w-auto md:justify-self-start" aria-haspopup="dialog" aria-label={tr('Ver invitaciones pendientes')}
        icon={<Icono nombre="mail" tamano={20} />} onClick={() => seleccionar(disponibles[0]!.membresia_id!)}>
        <Texto>Ver invitaciones</Texto> <span className="ms-1 rounded-pill bg-blue-100 px-2 py-0.5 text-sm tabular-nums">{disponibles.length}</span>
      </Button>
      {invitacion && <ModalInvitacion key={invitacion.membresia_id} invitacion={invitacion} total={disponibles.length}
        ocupada={!!ocupada} error={errores[invitacion.membresia_id!]} cerrar={cerrar} resolver={aceptar => { void resolver(invitacion, aceptar) }} />}
    </section>
  )
}

/* ───────────── Resumen de la cuenta activa ───────────── */

function textoPrueba(prueba: Suscripcion['prueba']) {
  if (!prueba.vigente) return null
  if (!prueba.fecha_fin) return 'Prueba gratuita vigente.'
  return `La prueba gratuita termina el ${new Date(prueba.fecha_fin).toLocaleString(localeActual(), { dateStyle: 'long', timeStyle: 'short', timeZone: 'America/Santo_Domingo' })} (hora dominicana).`
}

type EstadoCarga = { tipo: 'cargando' } | { tipo: 'lista'; datos: Suscripcion } | { tipo: 'error' }

export function ResumenCuenta({ cuenta, token, mostrarAcciones = true }: { cuenta: CuentaMe; token: string; mostrarAcciones?: boolean }) {
  const [estado, setEstado] = useState<EstadoCarga>({ tipo: 'cargando' })
  const [intento, setIntento] = useState(0)

  // Al cambiar de cuenta activa se vuelve a consultar la suscripción de la cuenta nueva.
  useEffect(() => {
    let vigente = true
    obtenerSuscripcion(token, cuenta.cuenta_id)
      .then((datos) => vigente && setEstado({ tipo: 'lista', datos }))
      .catch(() => vigente && setEstado({ tipo: 'error' }))
    return () => {
      vigente = false
    }
  }, [token, cuenta.cuenta_id, intento])

  const suscripcion = estado.tipo === 'lista' ? estado.datos : null
  const estadoSuscripcion = suscripcion?.estado ?? cuenta.estado_suscripcion
  const accesoOperativo = suscripcion?.acceso_operativo ?? cuenta.acceso_operativo
  const sinAcceso = accesoOperativo === false || estadoSuscripcion === 'vencida'
  const prueba = suscripcion ? textoPrueba(suscripcion.prueba) : null

  return (
    <section aria-labelledby="titulo-resumen" className="flex flex-col gap-3" data-testid="resumen-cuenta">
      <h2 id="titulo-resumen" className="break-words text-seccion text-ink"><Texto>{"Resumen de "}</Texto>{cuenta.nombre}
      </h2>
      <div className="grid grid-cols-2 gap-4 rounded-md border border-surface-2 bg-surface p-4 shadow-1">
        <Datum label={tr("Tipo de cuenta")} value={TIPO_TEXTO[cuenta.tipo]} />
        <Datum label={tr("Tu rol")} value={cuenta.es_titular ? `${ROL_TEXTO[cuenta.rol]} · titular` : ROL_TEXTO[cuenta.rol]} />
        <Datum label={tr("Suscripción")} value={suscripcionTexto(estadoSuscripcion)} />
        <Datum label={tr("Acceso a las funciones")} value={sinAcceso ? 'Sin acceso operativo' : 'Con acceso operativo'} />
      </div>
      {estado.tipo === 'cargando' && (
        <p role="status" className="text-sm text-muted"><Texto>{"Consultando la suscripción…"}</Texto></p>
      )}
      {estado.tipo === 'error' && (
        <Aviso tipo="advertencia">
          <p><Texto>{"No se pudo consultar el detalle de la suscripción."}</Texto></p>
          <Button
            variant="ghost"
            className="-ml-4"
            onClick={() => {
              setEstado({ tipo: 'cargando' })
              setIntento((n) => n + 1)
            }}
          ><Texto>{"Reintentar"}</Texto></Button>
        </Aviso>
      )}
      {prueba && <Aviso tipo="info">{tr(prueba)}</Aviso>}
      {sinAcceso && (
        <Aviso tipo="advertencia"><Texto>{"Esta cuenta no tiene acceso operativo. Puedes consultar sus datos y acceder a la suscripción según tu rol."}</Texto></Aviso>
      )}
      <div className="flex flex-wrap gap-2">
        {puedeConsultarSuscripcion(cuenta) && <ButtonLink to={`/operacion/${encodeURIComponent(cuenta.cuenta_id)}/suscripcion`} variant="outline" size="sm"><Texto>{"Ver suscripción y pagos"}</Texto></ButtonLink>}
        {mostrarAcciones && <ButtonLink to={`/operacion/${encodeURIComponent(cuenta.cuenta_id)}/cuenta`} variant="outline" size="sm"><Texto>{"Abrir cuenta"}</Texto></ButtonLink>}
        {mostrarAcciones && !sinAcceso && puedeGestionarMiembros(cuenta) && (
          <ButtonLink to={/^[1-9][0-9]{0,18}$/.test(cuenta.cuenta_id) ? `/operacion/${cuenta.cuenta_id}/miembros` : '/cuenta/miembros'} variant="outline" size="sm"><Texto>{"Miembros de la cuenta"}</Texto></ButtonLink>
        )}
      </div>
    </section>
  )
}
