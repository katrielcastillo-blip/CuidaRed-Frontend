import { Texto } from '@/i18n/Texto'
import { tr } from '@/i18n/traducir'
/*
 * CuidadorUi.tsx — Perfil de cuidador de un usuario (tabla Cuidador: Tipo_cuidado_Id, Fecha_Inicio, Fecha_Fin,
 * Cuidador_Indep, user_empleador): ficha de solo lectura y hoja de edición que guarda con guardarCuidador.
 * Módulo: admin (CU-13 · modelo de datos V3.0 · agenda de cuidado).
 * © 2026 Equipo CuidaRed – INTEC. Todos los derechos reservados.
 */
import { useMemo, useState } from 'react'
import { Button, ChoicePills, Datum, SelectField, Sheet, TextField, useToast } from '@/components/ui'
import { guardarCuidador, type DatosCuidador } from '@/domain/api'
import { nombreCompleto, useUser } from '@/domain/auth'
import { useEnLinea } from '@/domain/conectividad'
import { fechaCorta, todayISO } from '@/domain/dates'
import { nombreUsuario } from '@/domain/relaciones'
import { useDB } from '@/domain/store'
import type { Cuidador, Usuario } from '@/domain/types'
import { useMiembros } from '../lib/datos'
import { rolTexto } from './MiembroUi'
import { AvisoSinConexion } from './Nota'

/** Ficha del perfil de cuidador (o aviso si no tiene). */
export function PerfilCuidador({ cuidador }: { cuidador?: Cuidador }) {
  const catalogos = useDB((s) => s.catalogos)
  const usuarios = useDB((s) => s.usuarios)
  if (!cuidador) {
    return <p className="text-sm text-muted"><Texto>{"Sin perfil de cuidador. Regístralo si esta persona realiza tareas de cuidado (agenda de tareas, voluntariado o cuidado remunerado)."}</Texto></p>
  }
  const tipo = catalogos.tiposCuidado.find((t) => t.id === cuidador.tipoCuidadoId)?.nombre ?? cuidador.tipoCuidadoId
  const vigente = !cuidador.fechaFin || cuidador.fechaFin >= todayISO()
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-3">
      <Datum label={tr("Tipo de cuidado")} value={tipo} />
      <Datum label={tr("Situación")} value={vigente ? 'Vigente' : 'Finalizado'} />
      <Datum label={tr("Fecha de inicio")} value={fechaCorta(`${cuidador.fechaInicio}T12:00:00`)} />
      <Datum label={tr("Fecha de fin")} value={cuidador.fechaFin ? fechaCorta(`${cuidador.fechaFin}T12:00:00`) : 'Sin fecha de fin'} />
      <div className="col-span-2">
        <Datum label={tr("Relación laboral")} value={cuidador.independiente ? 'Independiente (por cuenta propia)' : `Empleado por ${nombreUsuario(usuarios, cuidador.empleadorUsuarioId)}`} />
      </div>
    </div>
  )
}

type Relacion = 'independiente' | 'empleado'
const RELACIONES: Array<{ value: Relacion; label: string }> = [
  { value: 'independiente', label: 'Independiente' },
  { value: 'empleado', label: 'Empleado por…' },
]

/** Hoja «Perfil de cuidador»: crea o actualiza el registro Cuidador del usuario. */
export function EditarCuidador({ usuario, cuidador, onClose }: { usuario: Usuario; cuidador?: Cuidador; onClose: () => void }) {
  const yo = useUser()
  const toast = useToast()
  const enLinea = useEnLinea()
  const catalogos = useDB((s) => s.catalogos)
  const miembros = useMiembros()
  const [d, setD] = useState<DatosCuidador>({
    tipoCuidadoId: cuidador?.tipoCuidadoId ?? '',
    fechaInicio: cuidador?.fechaInicio ?? todayISO(),
    fechaFin: cuidador?.fechaFin ?? '',
    independiente: cuidador?.independiente ?? true,
    empleadorUsuarioId: cuidador?.empleadorUsuarioId ?? '',
  })
  const [errores, setErrores] = useState<Record<string, string | undefined>>({})

  const empleadores = useMemo(
    () =>
      miembros
        .filter((m) => m.usuario.id !== usuario.id && m.estado !== 'inactivo')
        .sort((a, b) => nombreCompleto(a.usuario).localeCompare(nombreCompleto(b.usuario)))
        .map((m) => ({ value: m.usuario.id, label: `${nombreCompleto(m.usuario)} · ${rolTexto(m.rol)}` })),
    [miembros, usuario.id],
  )

  const set = <K extends keyof DatosCuidador>(k: K, v: DatosCuidador[K]) => {
    setD((x) => ({ ...x, [k]: v }))
    if (errores[k]) setErrores((e) => ({ ...e, [k]: undefined }))
  }

  const guardar = () => {
    const r = guardarCuidador(yo, usuario.id, d)
    if (!r.ok) {
      setErrores(r.errores ?? {})
      toast(r.error, 'error')
      return
    }
    toast(cuidador ? 'Perfil de cuidador actualizado' : 'Perfil de cuidador registrado')
    onClose()
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={tr(`Perfil de cuidador · ${usuario.nombre}`)}
      footer={
        <>
          <Button variant="light" onClick={onClose}><Texto>{"Cancelar"}</Texto></Button>
          <Button onClick={guardar} disabled={!enLinea}><Texto>{"Guardar"}</Texto></Button>
        </>
      }
    >
      {!enLinea && <AvisoSinConexion />}
      <SelectField
        label={tr("Tipo de cuidado")}
        required
        placeholder={tr("Seleccionar")}
        options={catalogos.tiposCuidado.map((t) => ({ value: t.id, label: t.nombre }))}
        value={d.tipoCuidadoId}
        error={tr(errores.tipoCuidadoId)}
        help="Voluntario comunitario, cuidador remunerado o familiar cuidador (catálogo Tipo de cuidado)."
        onChange={(e) => set('tipoCuidadoId', e.target.value)}
      />
      <div className="grid gap-4 grid-cols-1 sm:grid-cols-2">
        <TextField label={tr("Fecha de inicio")} required type="date" value={d.fechaInicio} error={tr(errores.fechaInicio)} onChange={(e) => set('fechaInicio', e.target.value)} />
        <TextField
          label={tr("Fecha de fin (opcional)")}
          type="date"
          min={d.fechaInicio || undefined}
          value={d.fechaFin}
          error={tr(errores.fechaFin)}
          hint={tr("Déjala vacía si sigue cuidando.")}
          onChange={(e) => set('fechaFin', e.target.value)}
        />
      </div>
      <ChoicePills
        label={tr("Relación laboral")}
        value={d.independiente ? 'independiente' : 'empleado'}
        options={RELACIONES}
        help="Independiente: trabaja por cuenta propia o como voluntario. Si lo emplea otra persona (por ejemplo, un familiar responsable), indica quién."
        onChange={(v) => {
          set('independiente', v === 'independiente')
          if (v === 'independiente') set('empleadorUsuarioId', '')
        }}
      />
      {!d.independiente && (
        <SelectField
          label={tr("Empleado por")}
          required
          placeholder={tr("Seleccionar usuario")}
          options={empleadores}
          value={d.empleadorUsuarioId}
          error={tr(errores.empleadorUsuarioId)}
          onChange={(e) => set('empleadorUsuarioId', e.target.value)}
        />
      )}
    </Sheet>
  )
}
