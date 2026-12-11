/*
 * g2-reglas-acceso.test.tsx — Reglas compartidas del acceso conectado: contraseña (lista en vivo = validación al enviar =
 * política ASCII de Supabase Auth), teléfono con la regla de la base y mensajes de error de Supabase Auth y de la API.
 * Módulo: pruebas · access-real.
 * © 2026 Equipo CuidaRed – INTEC. Todos los derechos reservados.
 */
import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { REGLAS_PASSWORD } from '@/domain/seguridad'
import { RequisitosPassword } from '@/features/auth/components/Piezas'
import { ApiError, normalizarTelefono, passwordError, telefonoError } from '@/features/access-real/client'
import { falloDelServicioAuth, mensajeDeAuth, mensajeDeError } from '@/features/access-real/errores'

const MUESTRAS = ['Fuerte123!', 'Ñandú2024!', 'Contraseña1', 'Señora123!', 'ÁRBOL123!a', 'Segura123\\', 'Corta1!', 'sinmayus1!', 'Abc def 1!', 'Abcdefg1#']

describe('Contraseña · una sola regla', () => {
  it.each(MUESTRAS)('%s: la lista en vivo y la validación al enviar coinciden', (clave) => {
    const todasEnVerde = REGLAS_PASSWORD.every((regla) => regla.ok(clave))
    expect(passwordError(clave) === undefined).toBe(todasEnVerde)
  })

  it('la Ñ y las vocales con tilde no cuentan como mayúscula, minúscula ni símbolo (Supabase solo cuenta ASCII)', () => {
    expect(passwordError('Ñandú2024!')).toBeDefined()
    expect(passwordError('Contraseña1')).toBeDefined()
    expect(passwordError('Señora123!')).toBeUndefined()
  })

  it('la lista en vivo deja pendiente la mayúscula de «Ñandú2024!» y el símbolo de «Contraseña1»', () => {
    const { rerender } = render(<RequisitosPassword password="Ñandú2024!" />)
    const item = (texto: string) => screen.getByText(texto).closest('li') as HTMLElement
    expect(item('Una letra mayúscula (A-Z)')).toHaveTextContent('(pendiente)')
    expect(item('Un carácter especial (por ejemplo ! @ # $)')).toHaveTextContent('(cumplido)')
    rerender(<RequisitosPassword password="Contraseña1" />)
    expect(item('Una letra mayúscula (A-Z)')).toHaveTextContent('(cumplido)')
    expect(item('Un carácter especial (por ejemplo ! @ # $)')).toHaveTextContent('(pendiente)')
    expect(within(screen.getByRole('list')).getAllByRole('listitem')).toHaveLength(REGLAS_PASSWORD.length)
  })
})

describe('Teléfono · regla de la base (^\\+?[0-9]{10,15}$)', () => {
  it.each([
    ['809-555-1234', '8095551234'],
    ['(809) 555-1234', '8095551234'],
    ['809.555.1234', '8095551234'],
    [' +1 809 555 1234 ', '+18095551234'],
  ])('%s se normaliza a %s y es válido', (escrito, normal) => {
    expect(normalizarTelefono(escrito)).toBe(normal)
    expect(telefonoError(escrito)).toBeUndefined()
  })

  it.each(['123', '809-555-12', '809 555 1234 ext 2', '1234567890123456', '809+5551234'])('%s se rechaza con un mensaje junto al campo', (escrito) => {
    expect(telefonoError(escrito)).toBe('Escribe un teléfono de 10 a 15 dígitos, por ejemplo 809-555-1234.')
  })

  it('vacío es válido: el teléfono es opcional', () => {
    expect(telefonoError('')).toBeUndefined()
    expect(telefonoError('   ')).toBeUndefined()
  })
})

describe('Supabase Auth · mensajes', () => {
  const credenciales = 'Correo o contraseña incorrectos.'

  it('sin conexión, 429 y 5xx no se presentan como credenciales o código incorrectos', () => {
    expect(mensajeDeAuth({ status: 0, code: undefined }, credenciales)).toMatch(/No se pudo conectar/)
    expect(mensajeDeAuth({}, credenciales)).toMatch(/No se pudo conectar/)
    expect(mensajeDeAuth({ status: 429, code: 'over_request_rate_limit' }, credenciales)).toMatch(/demasiados intentos/)
    expect(mensajeDeAuth({ status: 400, code: 'over_email_send_rate_limit' }, credenciales)).toMatch(/demasiados intentos/)
    expect(mensajeDeAuth({ status: 503 }, credenciales)).toMatch(/no está disponible/)
    expect(mensajeDeAuth({ status: 500, code: 'unexpected_failure' }, credenciales)).toMatch(/no está disponible/)
  })

  it('un correo sin confirmar no se presenta como contraseña incorrecta', () => {
    expect(mensajeDeAuth({ status: 400, code: 'email_not_confirmed' }, credenciales)).toMatch(/confirmas tu correo/)
  })

  it('las credenciales o el código incorrectos usan el mensaje propio de cada pantalla', () => {
    expect(mensajeDeAuth({ status: 400, code: 'invalid_credentials' }, credenciales)).toBe(credenciales)
    expect(falloDelServicioAuth({ status: 403, code: 'otp_expired' })).toBeUndefined()
  })

  it('una contraseña repetida o débil se explica', () => {
    expect(mensajeDeAuth({ status: 422, code: 'same_password' }, 'x')).toMatch(/distinta/)
    expect(mensajeDeAuth({ status: 422, code: 'weak_password' }, 'x')).toMatch(/requisitos de seguridad/)
  })
})

describe('API · RATE_LIMITED', () => {
  const limite = new ApiError(429, 'Espera un momento.', 'RATE_LIMITED')

  it('el limitador general da un mensaje genérico', () => {
    expect(mensajeDeError(limite)).toBe('Hiciste muchas solicitudes seguidas. Espera un momento e intenta de nuevo.')
  })

  it('el flujo de invitar conserva su texto propio', () => {
    expect(mensajeDeError(limite, 'invitar')).toBe('Hiciste demasiadas invitaciones seguidas. Espera unos minutos e intenta de nuevo.')
    // Los demás códigos no cambian en el flujo de invitar.
    expect(mensajeDeError(new ApiError(409, 'x', 'ALREADY_MEMBER'), 'invitar')).toBe(mensajeDeError(new ApiError(409, 'x', 'ALREADY_MEMBER')))
  })
})
