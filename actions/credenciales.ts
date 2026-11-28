'use server'

// Accesos de cada cliente. La contraseña se cifra aquí antes de llegar a
// Supabase y solo se descifra a petición (verPassword), nunca en el listado.

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { requireUser } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { errorDeZod, type Resultado } from '@/lib/acciones'
import { cifrar, descifrar } from '@/lib/cifrado'

const credencialSchema = z.object({
  id: z.string().uuid().optional(),
  cliente_id: z.string().uuid(),
  servicio: z.string().min(1, 'Indica de qué es el acceso (web, hosting, Instagram…)'),
  url: z.string().url('El enlace tiene que empezar por https://').optional(),
  usuario: z.string().optional(),
  password: z.string().optional(),
  notas: z.string().optional(),
})

export async function guardarCredencial(_prev: Resultado, formData: FormData): Promise<Resultado> {
  await requireUser()
  // Sin leerForm: la contraseña no se recorta (un espacio puede ser parte de ella).
  const obj: Record<string, string | undefined> = {}
  formData.forEach((v, k) => {
    if (typeof v !== 'string') return
    const valor = k === 'password' ? v : v.trim()
    obj[k] = valor === '' ? undefined : valor
  })
  const parsed = credencialSchema.safeParse(obj)
  if (!parsed.success) return errorDeZod(parsed.error)
  const { id, password, ...datos } = parsed.data

  let password_cifrada: string | undefined
  try {
    if (password !== undefined) password_cifrada = cifrar(password)
  } catch (e) {
    return { error: (e as Error).message }
  }

  const fila = {
    ...datos,
    url: datos.url ?? null,
    usuario: datos.usuario ?? null,
    notas: datos.notas ?? null,
    updated_at: new Date().toISOString(),
    // Al editar con el campo vacío se conserva la contraseña que ya había.
    ...(password_cifrada !== undefined && { password_cifrada }),
  }

  const supabase = await createClient()
  const { error } = id
    ? await supabase.from('cliente_credenciales').update(fila).eq('id', id)
    : await supabase.from('cliente_credenciales').insert(fila)
  if (error) return { error: `No se pudo guardar el acceso: ${error.message}` }

  revalidatePath(`/clientes/${datos.cliente_id}`)
  return { ok: true }
}

export async function eliminarCredencial(id: string, clienteId: string) {
  await requireUser()
  const supabase = await createClient()
  const { error } = await supabase.from('cliente_credenciales').delete().eq('id', id)
  if (error) throw new Error(`No se pudo eliminar el acceso: ${error.message}`)
  revalidatePath(`/clientes/${clienteId}`)
}

export async function verPassword(id: string): Promise<{ password?: string; error?: string }> {
  await requireUser()
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('cliente_credenciales')
    .select('password_cifrada')
    .eq('id', id)
    .maybeSingle()
  if (error || !data) return { error: 'No se encontró el acceso' }
  if (!data.password_cifrada) return { password: '' }
  try {
    return { password: descifrar(data.password_cifrada) }
  } catch {
    return { error: 'No se pudo descifrar (¿cambió CREDENCIALES_KEY?)' }
  }
}

/**
 * Todos los accesos del cliente en texto plano, listos para enviárselos.
 * Se descifran solo cuando se pide la exportación, nunca al cargar la ficha.
 */
export async function exportarCredenciales(
  clienteId: string
): Promise<{ texto?: string; archivo?: string; error?: string }> {
  await requireUser()
  if (!z.string().uuid().safeParse(clienteId).success) return { error: 'Cliente no válido' }
  const supabase = await createClient()
  const [{ data: cliente }, { data: filas, error }] = await Promise.all([
    supabase.from('clientes').select('empresa').eq('id', clienteId).maybeSingle(),
    supabase.from('cliente_credenciales').select('*').eq('cliente_id', clienteId).order('servicio'),
  ])
  if (error || !cliente) return { error: 'No se pudieron leer los accesos' }
  if (!filas || filas.length === 0) return { error: 'Este cliente no tiene accesos guardados' }

  const bloques: string[] = []
  for (const c of filas) {
    let password = ''
    if (c.password_cifrada) {
      try {
        password = descifrar(c.password_cifrada)
      } catch {
        return { error: `No se pudo descifrar «${c.servicio}» (¿cambió CREDENCIALES_KEY?)` }
      }
    }
    const lineas = [c.servicio.toUpperCase()]
    if (c.url) lineas.push(`Enlace: ${c.url}`)
    if (c.usuario) lineas.push(`Usuario: ${c.usuario}`)
    if (c.password_cifrada) lineas.push(`Contraseña: ${password}`)
    if (c.notas) lineas.push(`Notas: ${c.notas}`)
    bloques.push(lineas.join('\n'))
  }

  const fecha = new Date().toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' })
  const texto = [`Accesos de ${cliente.empresa} · ${fecha}`, ...bloques].join('\n\n') + '\n'
  const slug = cliente.empresa
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
  return { texto, archivo: `accesos-${slug || 'cliente'}.txt` }
}
