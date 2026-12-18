/* Conversación operativa de CuidaRed, efímera y separada por cuenta. © 2026 Equipo CuidaRed – INTEC. */
import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Aviso, Button, Icono } from '@/components/ui'
import { Texto } from '@/i18n/Texto'
import { tr } from '@/i18n/traducir'
import { usePreferencias } from '@/i18n/preferencias'
import { fechaCorta, hora12 } from '@/domain/dates'
import { api, ApiError } from '../../client'
import { useConexionReal } from '../controles'
import { destinoAsistente, esContinuacionAsistente, NOMBRES_DETALLES, NOMBRES_MODULOS, type ConfigAsistente, type ContextoAsistente, type RespuestaAsistente } from './asistente-modelo'

interface Persona { id: string; nombre: string }
interface Mensaje { id: string; pregunta: string; hora: string; respuesta?: RespuestaAsistente; error?: string }
function AvatarCuidaRed() {
  return <span className="grid size-8 flex-none place-items-center rounded-full bg-navy" role="img" aria-label="CuidaRed"><img src="/brand/logosimbolo.png" alt="" width={172} height={205} className="h-6 w-auto brightness-0 invert" /></span>
}

export function Asistente({ contexto, raiz, abierto, cerrar }: { contexto: ContextoAsistente; raiz: string; abierto: boolean; cerrar: () => void }) {
  const { cuenta, token } = contexto, base = `/cuentas/${encodeURIComponent(cuenta.cuenta_id)}`
  const { idioma } = usePreferencias()
  const [config, setConfig] = useState<ConfigAsistente>()
  const [errorConfig, setErrorConfig] = useState('')
  const [recarga, setRecarga] = useState(0)
  const [mensaje, setMensaje] = useState('')
  const [mensajes, setMensajes] = useState<Mensaje[]>([])
  const [ocupado, setOcupado] = useState(false)
  const [adulto, setAdulto] = useState<Persona>()
  const dialogo = useRef<HTMLDialogElement>(null), historial = useRef<HTMLDivElement>(null), entrada = useRef<HTMLTextAreaElement>(null)
  const secuencia = useRef(0), enviando = useRef(false), tituloId = useId(), ayudaId = useId()
  const enLinea = useConexionReal()
  useEffect(() => () => { secuencia.current++ }, [])
  useEffect(() => {
    if (!abierto) return
    const d = dialogo.current!, previo = document.activeElement as HTMLElement | null
    const overflow = document.body.style.overflow
    d.showModal(); document.body.style.overflow = 'hidden'
    return () => { d.close(); document.body.style.overflow = overflow; if (previo?.isConnected) previo.focus({ preventScroll: true }) }
  }, [abierto])
  useEffect(() => {
    if (!abierto || !enLinea) return
    let vigente = true
    void api<ConfigAsistente>(`${base}/asistente?idioma=${idioma}`, token).then(datos => {
      if (!vigente) return
      if (datos.modo !== 'privado' || !Array.isArray(datos.sugerencias)) throw new Error('No se pudo abrir el asistente.')
      setConfig(datos); setErrorConfig('')
    }).catch(error => { if (vigente) setErrorConfig(error instanceof ApiError && error.status === 404 ? 'El asistente todavía no está habilitado en el servidor.' : 'No se pudo abrir el asistente. Revisa tu conexión y acceso a la cuenta.') })
    return () => { vigente = false }
  }, [abierto, base, token, idioma, recarga, enLinea])
  useEffect(() => {
    const log = historial.current
    if (!abierto || !log) return
    const intercambio = log.querySelector<HTMLElement>('ol > li:last-child')
    // Una respuesta extensa debe conservar a la vista la pregunta que la originó.
    const top = intercambio && intercambio.offsetHeight > log.clientHeight
      ? intercambio.getBoundingClientRect().top - log.getBoundingClientRect().top + log.scrollTop - 12
      : log.scrollHeight
    log.scrollTo({ top, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
  }, [mensajes, ocupado, abierto])
  const ultimo = [...mensajes].reverse().find(m => m.respuesta)?.respuesta
  const preguntar = async (pregunta: string, tema?: string, persona?: Persona, paginaAdultos?: number, cuidador?: Persona, paginaCuidadores?: number, origenConsulta = ultimo) => {
    if (enviando.current || !enLinea || !config || errorConfig || !pregunta.trim()) return
    enviando.current = true
    const id = crypto.randomUUID(), orden = ++secuencia.current, elegida = persona ?? (esContinuacionAsistente(pregunta) ? adulto : undefined)
    setMensajes(actual => [...actual.slice(-11), { id, pregunta, hora: new Date().toISOString() }]); setOcupado(true); setMensaje('')
    try {
      const respuesta = await api<RespuestaAsistente>(`${base}/asistente/consulta`, token, 'POST', {
        mensaje: pregunta.trim(), ...(tema && { tema }), ...(origenConsulta?.tema && { anterior: origenConsulta.tema }), idioma,
        ...(elegida && { adulto_id: elegida.id }), ...((origenConsulta?.requiere_adulto || persona) && { seleccion_adulto: true }),
        ...(paginaAdultos && { pagina_adultos: paginaAdultos, seleccion_adulto: true }),
        ...(origenConsulta?.contexto && { contexto: origenConsulta.contexto }),
        ...(cuidador && { cuidador_id: cuidador.id }),
        ...((origenConsulta?.requiere_cuidador || cuidador) && { seleccion_cuidador: true }),
        ...(paginaCuidadores && { pagina_cuidadores: paginaCuidadores, seleccion_cuidador: true }),
      })
      if (orden !== secuencia.current) return
      if (respuesta.modo !== 'privado' || typeof respuesta.respuesta !== 'string' || !Array.isArray(respuesta.tarjetas) || !Array.isArray(respuesta.enlaces)) throw new Error('Respuesta no disponible.')
      if (Object.hasOwn(respuesta, 'adulto_actual')) setAdulto(respuesta.adulto_actual ?? undefined)
      else if (persona) setAdulto(persona)
      setMensajes(actual => actual.map(m => m.id === id ? { ...m, respuesta } : m))
    } catch (error) {
      if (orden !== secuencia.current) return
      const fallo = error instanceof ApiError && error.status === 429 ? 'Espera un momento antes de hacer otra consulta.'
        : error instanceof ApiError && error.status === 403 ? 'Tu rol no permite consultar ese módulo en esta cuenta.'
          : 'No se pudo consultar. Tu información no se ha modificado. Puedes intentarlo de nuevo.'
      setMensaje(pregunta)
      setMensajes(actual => actual.map(m => m.id === id ? { ...m, error: fallo } : m))
    } finally { if (orden === secuencia.current) { setOcupado(false); enviando.current = false } }
  }
  const enviar = (e: FormEvent) => { e.preventDefault(); void preguntar(mensaje) }
  const vinculo = (e: RespuestaAsistente['enlaces'][number], clave: string) => {
    const destino = destinoAsistente(e, raiz, cuenta)
    return destino && <Link key={clave} to={destino} onClick={cerrar} className="inline-flex min-h-12 items-center gap-1 rounded-sm px-1 text-sm font-semibold text-navy underline underline-offset-4 hover:bg-blue-100">{tr(e.registro ? NOMBRES_DETALLES[e.modulo] ?? NOMBRES_MODULOS[e.modulo] : NOMBRES_MODULOS[e.modulo])}<Icono nombre="chevron_right" tamano={18} /></Link>
  }
  if (!abierto) return null
  return <dialog ref={dialogo} aria-labelledby={tituloId} aria-describedby={ayudaId} onCancel={e => { e.preventDefault(); cerrar() }} className="asistente-cuidared border border-line-soft bg-bg p-0 text-ink shadow-2 backdrop:bg-navy/30">
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex flex-none items-center gap-2 border-b border-line-soft bg-surface p-3">
        <AvatarCuidaRed /><div className="min-w-0 flex-1"><h2 id={tituloId} className="text-base font-bold text-navy"><span className="sr-only"><Texto>Asistente CuidaRed</Texto></span><span aria-hidden="true">CuidaRed</span></h2><p className="truncate text-sm text-muted" translate="no">{cuenta.nombre}</p></div>
        <button type="button" disabled={ocupado || !mensajes.length} aria-label={tr('Nueva conversación')} title={tr('Nueva conversación')} onClick={() => { setMensajes([]); setMensaje(''); setAdulto(undefined); entrada.current?.focus() }} className="grid size-12 flex-none place-items-center rounded-sm text-navy hover:bg-blue-100 disabled:opacity-40"><Icono nombre="add" /></button>
        <button type="button" aria-label={tr('Minimizar asistente')} title={tr('Minimizar asistente')} onClick={cerrar} className="grid size-12 flex-none place-items-center rounded-sm text-navy hover:bg-blue-100"><Icono nombre="close" /></button>
      </header>
      <div ref={historial} className="min-h-24 flex-1 overflow-y-auto overscroll-contain px-3 py-5" role="log" aria-label={tr('Conversación con el asistente')} aria-live="polite" aria-relevant="additions text" tabIndex={0}>
        {mensajes.length === 0 && <div className="mb-5 flex items-start gap-2"><AvatarCuidaRed /><section className="max-w-[calc(100%-40px)] rounded-2xl rounded-tl-sm border border-line-soft bg-surface px-3 py-3"><h3 className="sr-only"><Texto>Inicio de la conversación</Texto></h3><p className="text-sm leading-relaxed"><Texto>¡Hola! Soy el asistente de CuidaRed. ¿Qué te gustaría revisar hoy?</Texto></p></section></div>}
        <ol className="grid gap-5">{mensajes.map(m => <li key={m.id} className="grid min-w-0 gap-4">
          <article aria-label={tr('Tu mensaje')} className="max-w-[85%] justify-self-end rounded-2xl rounded-br-sm bg-navy px-3 py-2 text-white"><p className="whitespace-pre-wrap text-sm leading-relaxed wrap-anywhere" translate="no">{m.pregunta}</p><time dateTime={m.hora} className="mt-1 block text-right text-xs text-white/80">{hora12(m.hora)}</time></article>
          {(m.respuesta || m.error) && <div className="flex min-w-0 items-start gap-2"><AvatarCuidaRed /><article aria-label={tr('Respuesta de CuidaRed')} className="grid min-w-0 max-w-[calc(100%-40px)] flex-1 gap-2 rounded-2xl rounded-tl-sm border border-line-soft bg-surface px-3 py-3">
            {m.error ? <Aviso tipo="error">{tr(m.error)}</Aviso> : m.respuesta && <>
              <p className="whitespace-pre-line text-sm leading-relaxed wrap-anywhere" translate="no">{m.respuesta.respuesta}</p>
              {!!m.respuesta.tarjetas.length && <ul className="grid gap-2">{m.respuesta.tarjetas.map((t, i) => <li key={i} className={`grid min-w-0 gap-1 rounded-md border p-2 ${t.destacada ? 'border-warning-700 bg-warning-100' : 'border-line-soft bg-bg'}`}>
                <h3 className="text-sm font-semibold wrap-anywhere" translate="no">{t.titulo}</h3>{t.subtitulo && <p className="text-sm text-ink-2 wrap-anywhere" translate="no">{t.subtitulo}</p>}
                {(t.estado || t.prioridad) && <p className="text-sm text-ink-2">{t.prioridad && <><Texto>Prioridad </Texto>{tr(t.prioridad)} · </>}{t.estado && tr(t.estado.replaceAll('_', ' '))}</p>}
                {t.fecha && <time dateTime={t.fecha} className="text-xs text-muted">{fechaCorta(t.fecha)}{t.hora && ` · ${t.hora}`}</time>}
                {m.respuesta?.requiere_adulto && t.adulto_id ? <Button size="sm" variant="outline" disabled={ocupado} onClick={() => { void preguntar(t.titulo, m.respuesta?.tema, { id: t.adulto_id!, nombre: t.titulo }, undefined, undefined, undefined, m.respuesta) }}><Texto>Elegir a esta persona</Texto></Button> : m.respuesta?.requiere_cuidador && t.cuidador_id ? <Button size="sm" variant="outline" disabled={ocupado} onClick={() => { void preguntar(t.titulo, m.respuesta?.tema, undefined, undefined, { id: t.cuidador_id!, nombre: t.titulo }, undefined, m.respuesta) }}><Texto>Elegir cuidador</Texto></Button> : vinculo(t.enlace, String(i))}
              </li>)}</ul>}
              {m.respuesta.pagina_adultos && m.respuesta.pagina_adultos.total > 1 && <div className="flex flex-wrap gap-2"><Button size="sm" variant="ghost" disabled={ocupado || m.respuesta.pagina_adultos.actual <= 1} onClick={() => { void preguntar(tr('Ver personas anteriores'), m.respuesta?.tema, undefined, m.respuesta!.pagina_adultos!.actual - 1, undefined, undefined, m.respuesta) }}><Texto>Anterior</Texto></Button><Button size="sm" variant="outline" disabled={ocupado || m.respuesta.pagina_adultos.actual >= m.respuesta.pagina_adultos.total} onClick={() => { void preguntar(tr('Ver otras personas'), m.respuesta?.tema, undefined, m.respuesta!.pagina_adultos!.actual + 1, undefined, undefined, m.respuesta) }}><Texto>Ver otras personas</Texto></Button></div>}
              {m.respuesta.pagina_cuidadores && m.respuesta.pagina_cuidadores.total > 1 && <div className="flex flex-wrap gap-2"><Button size="sm" variant="ghost" disabled={ocupado || m.respuesta.pagina_cuidadores.actual <= 1} onClick={() => { void preguntar(tr('Ver cuidadores anteriores'), m.respuesta?.tema, undefined, undefined, undefined, m.respuesta!.pagina_cuidadores!.actual - 1, m.respuesta) }}><Texto>Anterior</Texto></Button><Button size="sm" variant="outline" disabled={ocupado || m.respuesta.pagina_cuidadores.actual >= m.respuesta.pagina_cuidadores.total} onClick={() => { void preguntar(tr('Ver otros cuidadores'), m.respuesta?.tema, undefined, undefined, undefined, m.respuesta!.pagina_cuidadores!.actual + 1, m.respuesta) }}><Texto>Ver otros cuidadores</Texto></Button></div>}
              {m.respuesta.nota && typeof m.respuesta.total === 'number' && <p className="text-xs text-muted" translate="no">{m.respuesta.nota}</p>}
              <nav aria-label={tr('Enlaces de la respuesta')} className="flex flex-wrap gap-1">{m.respuesta.enlaces.map((e, i) => vinculo(e, `modulo-${i}`))}</nav>
              <time dateTime={m.respuesta.generado_en} className="text-xs text-muted">{hora12(m.respuesta.generado_en)}</time>
            </>}
          </article></div>}
        </li>)}</ol>
        {ocupado && <div className="mt-5 flex items-start gap-2" role="status"><AvatarCuidaRed /><span className="flex min-h-12 items-center gap-2 rounded-2xl rounded-tl-sm border border-line-soft bg-surface px-3 text-sm text-muted"><span aria-hidden className="motion-safe:animate-pulse">•••</span><Texto>Estoy revisando…</Texto></span></div>}
      </div>
      <footer className="grid flex-none gap-2 border-t border-line-soft bg-surface p-3">
        {errorConfig ? <><Aviso tipo="error">{tr(errorConfig)}</Aviso><Button variant="outline" size="sm" onClick={() => setRecarga(n => n + 1)}><Texto>Reintentar</Texto></Button></> : !config && enLinea && <p role="status" className="text-sm text-muted"><Texto>Preparando tus consultas…</Texto></p>}
        {!enLinea && <Aviso tipo="advertencia" role="status"><Texto>Conéctate a Internet para consultar datos actuales. El asistente no guarda ni envía consultas sin conexión.</Texto></Aviso>}
        {config && !errorConfig && <details open={mensajes.length === 0}><summary className="min-h-10 cursor-pointer text-sm text-navy"><Texto>Ideas para preguntar</Texto></summary><div className="flex max-h-24 flex-wrap gap-2 overflow-y-auto py-1">{config.sugerencias.map(s => <button key={s.tema} type="button" disabled={ocupado || !enLinea} onClick={() => { void preguntar(s.pregunta, s.tema) }} className="min-h-12 rounded-pill border border-line-soft bg-bg px-3 py-2 text-left text-sm text-navy hover:border-primary hover:bg-blue-100 disabled:opacity-50">{s.pregunta}</button>)}</div></details>}
        <form onSubmit={enviar} className="grid grid-cols-[minmax(0,1fr)_48px] items-center gap-2"><label className="block min-w-0"><span className="sr-only"><Texto>Escribe tu mensaje</Texto></span><textarea ref={entrada} value={mensaje} maxLength={800} rows={1} disabled={ocupado || !enLinea || !config || !!errorConfig} placeholder={tr('Escribe un mensaje…')} onChange={e => setMensaje(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void preguntar(mensaje) } }} className="block h-12 min-h-12 w-full resize-none rounded-2xl border border-line bg-bg px-3 py-[11px] text-base leading-6 text-ink" /></label>
          <button type="submit" aria-label={tr('Enviar mensaje')} title={tr('Enviar mensaje')} disabled={ocupado || !enLinea || !config || !!errorConfig || !mensaje.trim()} className="inline-flex size-12 shrink-0 items-center justify-center rounded-full border border-transparent bg-navy p-0 text-white transition-colors hover:enabled:bg-navy-700 disabled:cursor-not-allowed disabled:opacity-55"><Icono nombre="send" tamano={22} /></button></form>
        <p id={ayudaId} className="text-xs leading-relaxed text-muted"><Texto>Asistente operativo de CuidaRed. No emite diagnósticos ni prescripciones médicas.</Texto></p>
      </footer>
    </div>
  </dialog>
}
