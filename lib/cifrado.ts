import 'server-only'
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'

// Cifrado de las contraseñas de los clientes (tabla cliente_credenciales).
// AES-256-GCM con la clave de CREDENCIALES_KEY (32 bytes en base64). Si la
// clave se pierde, las contraseñas guardadas no se pueden recuperar: guardarla
// también fuera del proyecto (gestor de contraseñas).
// Formato guardado: v1:<iv>:<tag>:<texto cifrado>, todo en base64.

function clave(): Buffer {
  const raw = process.env.CREDENCIALES_KEY
  if (!raw) throw new Error('Falta CREDENCIALES_KEY en las variables de entorno')
  const key = Buffer.from(raw, 'base64')
  if (key.length !== 32) throw new Error('CREDENCIALES_KEY tiene que ser de 32 bytes en base64')
  return key
}

export function cifrar(texto: string): string {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', clave(), iv)
  const cifrado = Buffer.concat([cipher.update(texto, 'utf8'), cipher.final()])
  return ['v1', iv.toString('base64'), cipher.getAuthTag().toString('base64'), cifrado.toString('base64')].join(':')
}

export function descifrar(guardado: string): string {
  const [version, iv, tag, cifrado] = guardado.split(':')
  if (version !== 'v1' || !iv || !tag || !cifrado) throw new Error('Formato de contraseña cifrada no reconocido')
  const decipher = createDecipheriv('aes-256-gcm', clave(), Buffer.from(iv, 'base64'))
  decipher.setAuthTag(Buffer.from(tag, 'base64'))
  return Buffer.concat([decipher.update(Buffer.from(cifrado, 'base64')), decipher.final()]).toString('utf8')
}
