/* Imágenes privadas de indicaciones, alertas y administraciones. © 2026 Equipo CuidaRed – INTEC. */
import { useId, useState } from 'react'
import { Texto } from '@/i18n/Texto'
import { tr } from '@/i18n/traducir'
import { avisar } from '@/domain/avisos'
import { Aviso, Button, Icono } from '@/components/ui'
import { Estado, idRuta, useConexionReal, useDatos } from './controles'
import { subirImagenCuidado, type FuenteAdjunto } from './cuidados-archivos'

interface Adjunto { adjunto_id: string; nombre_archivo: string; url_descarga: string; observacion?: string | null }
export function AdjuntosCuidado({ base, token, tipo, referencia, permiteSubir = false, alOcuparse }: {
  base: string; token: string; tipo: FuenteAdjunto; referencia: string; permiteSubir?: boolean; alOcuparse?: (valor: boolean) => void
}) {
  const id = useId()
  const [revision, refrescar] = useState(0)
  const [error, setError] = useState('')
  const [ocupada, setOcupada] = useState(false)
  const consulta = useDatos<Adjunto[]>(`${base}/cuidados/${tipo}/${idRuta(referencia)}/adjuntos`, token, revision)
  const enLinea = useConexionReal()
  return <section className="grid min-w-0 gap-3 rounded-md border border-line-soft bg-surface p-4" aria-labelledby={id}>
    <div className="flex flex-wrap items-center justify-between gap-2"><h3 id={id} className="flex items-center gap-2 font-semibold"><Icono nombre="image" /><Texto>Imágenes de respaldo</Texto></h3>
      <Button variant="ghost" size="sm" disabled={!enLinea || ocupada} onClick={() => refrescar(n => n + 1)}><Texto>Actualizar imágenes</Texto></Button></div>
    <Estado consulta={consulta} vacio={consulta.datos?.length === 0 ? 'No hay imágenes adjuntas.' : undefined} />
    {!!consulta.datos?.length && <ul className="grid min-w-0 gap-2">{consulta.datos.map(a => <li key={a.adjunto_id} className="min-w-0"><a className="flex min-h-12 items-center gap-2 rounded-md px-2 text-navy underline hover:bg-blue-100" href={a.url_descarga} target="_blank" rel="noopener noreferrer"><Icono nombre="chevron_right" tamano={20} /><span className="min-w-0 wrap-anywhere" translate="no">{a.nombre_archivo}</span></a></li>)}</ul>}
    {permiteSubir && (consulta.datos?.length ?? 0) < 5 && <label className="grid gap-2 text-sm font-semibold">
      <Texto>Adjuntar una imagen</Texto><input type="file" accept="image/jpeg,image/png,image/webp" disabled={!enLinea || ocupada} className="min-h-12 w-full min-w-0 rounded-md border border-line bg-bg p-2 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-navy file:px-3 file:py-2 file:text-white" onChange={async event => {
        const input = event.currentTarget, archivo = input.files?.[0]
        if (!archivo || ocupada) return
        setError(''); setOcupada(true); alOcuparse?.(true)
        try { await subirImagenCuidado(base, token, tipo, referencia, archivo); input.value = ''; refrescar(n => n + 1); avisar('Imagen adjuntada.'); }
        catch (issue) { setError(issue instanceof Error ? issue.message : 'No se pudo adjuntar la imagen.') }
        finally { setOcupada(false); alOcuparse?.(false) }
      }} />
      <span className="font-normal text-muted"><Texto>Hasta 5 imágenes JPG, PNG o WebP de 5 MB. Adjunta solo información autorizada.</Texto></span>
    </label>}
    {ocupada && <p role="status" className="text-sm text-muted"><Texto>Guardando imagen…</Texto></p>}
    {error && <Aviso tipo="error">{tr(error)}</Aviso>}
  </section>
}
