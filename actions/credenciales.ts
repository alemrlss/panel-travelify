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
