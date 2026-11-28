'use client'

import { useState, useTransition } from 'react'
import { Check, Copy, ExternalLink, Eye, EyeOff, KeyRound, Pencil, Trash2 } from 'lucide-react'
import { eliminarCredencial, guardarCredencial, verPassword } from '@/actions/credenciales'
import { FormDialogo } from '@/components/form-dialogo'
import { BotonAccion } from '@/components/boton-accion'
import { Campo, Input, Textarea } from '@/components/ui/input'
import { EstadoVacio } from '@/components/ui/estado-vacio'
import type { CredencialPublica } from '@/lib/supabase/types'

export function Credenciales({ clienteId, credenciales }: { clienteId: string; credenciales: CredencialPublica[] }) {
  if (credenciales.length === 0) {
    return (
      <EstadoVacio
        icon={<KeyRound size={20} />}
        titulo="Sin accesos guardados"
        texto="Guarda aquí usuarios y contraseñas de la web, el hosting, las redes o GHL del cliente."
      />
    )
  }

  return (
    <ul className="space-y-2">
      {credenciales.map((c) => (
        <li key={c.id} className="rounded-xl border border-hairline/[0.06] bg-elevated p-3">
          <div className="flex items-start justify-between gap-3">
            <p className="min-w-0 truncate text-sm font-semibold text-ink">{c.servicio}</p>
            <div className="-my-1.5 flex flex-shrink-0 items-center">
              {c.url && (
                <a
                  href={c.url}
                  target="_blank"
                  rel="noreferrer"
                  title="Abrir enlace"
                  aria-label="Abrir enlace"
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-ink/60 hover:bg-hairline/5 hover:text-ink"
                >
                  <ExternalLink size={15} />
                </a>
              )}
              <FormDialogo
                titulo="Editar acceso"
                trigger={<Pencil size={15} />}
                triggerVariant="ghost"
                triggerSize="icon"
                triggerTitle="Editar"
                action={guardarCredencial}
              >
                <CamposCredencial clienteId={clienteId} credencial={c} />
              </FormDialogo>
              <BotonAccion
                action={eliminarCredencial.bind(null, c.id, clienteId)}
                confirmar={`¿Eliminar el acceso «${c.servicio}»? La contraseña se pierde para siempre.`}
                size="icon"
                title="Eliminar"
              >
                <Trash2 size={15} />
              </BotonAccion>
            </div>
          </div>
          <dl className="mt-2 space-y-1.5 text-xs">
            {c.usuario && (
              <Fila label="Usuario">
                <span className="min-w-0 break-all text-ink/85">{c.usuario}</span>
                <BotonCopiar obtener={async () => c.usuario ?? ''} />
              </Fila>
            )}
            {c.tiene_password && (
              <Fila label="Contraseña">
                <Password id={c.id} />
              </Fila>
            )}
          </dl>
          {c.notas && <p className="mt-2 whitespace-pre-line text-xs text-ink/55">{c.notas}</p>}
        </li>
      ))}
    </ul>
  )
}

function Fila({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2">
      <dt className="w-20 flex-shrink-0 text-ink/45">{label}</dt>
      <dd className="flex min-w-0 items-center gap-1">{children}</dd>
    </div>
  )
}

/** La contraseña solo se pide al servidor (y se descifra) al pulsar ver o copiar. */
function Password({ id }: { id: string }) {
  const [visible, setVisible] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  async function obtener() {
    const r = await verPassword(id)
    if (r.error) {
      setError(r.error)
      throw new Error(r.error)
    }
    setError(null)
    return r.password ?? ''
  }

  return (
    <>
      <span className="min-w-0 break-all font-mono text-ink/85">{error ?? visible ?? '••••••••••'}</span>
      <button
        type="button"
        title={visible === null ? 'Mostrar' : 'Ocultar'}
        aria-label={visible === null ? 'Mostrar contraseña' : 'Ocultar contraseña'}
        disabled={pending}
        onClick={() =>
          visible !== null
            ? setVisible(null)
            : startTransition(async () => {
                try {
                  setVisible(await obtener())
                } catch {}
              })
        }
        className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-md text-ink/50 hover:bg-hairline/5 hover:text-ink disabled:opacity-50"
      >
        {visible === null ? <Eye size={14} /> : <EyeOff size={14} />}
      </button>
      <BotonCopiar obtener={async () => visible ?? (await obtener())} />
    </>
  )
}

function BotonCopiar({ obtener }: { obtener: () => Promise<string> }) {
  const [copiado, setCopiado] = useState(false)
  return (
    <button
      type="button"
      title="Copiar"
      aria-label="Copiar"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(await obtener())
          setCopiado(true)
          setTimeout(() => setCopiado(false), 1500)
        } catch {}
      }}
      className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-md text-ink/50 hover:bg-hairline/5 hover:text-ink"
    >
      {copiado ? <Check size={14} className="text-emerald-300" /> : <Copy size={14} />}
    </button>
  )
}

export function CamposCredencial({ clienteId, credencial }: { clienteId: string; credencial?: CredencialPublica }) {
  const id = credencial?.id ?? 'nueva'
  const [mostrar, setMostrar] = useState(false)

  return (
    <>
      <input type="hidden" name="cliente_id" value={clienteId} />
      {credencial && <input type="hidden" name="id" value={credencial.id} />}
      <Campo label="Acceso" htmlFor={`servicio-${id}`}>
        <Input
          id={`servicio-${id}`}
          name="servicio"
          required
          defaultValue={credencial?.servicio}
          placeholder="WordPress, hosting, Instagram, GHL…"
        />
      </Campo>
      <Campo label="Enlace" htmlFor={`url-${id}`}>
        <Input id={`url-${id}`} name="url" type="url" defaultValue={credencial?.url ?? ''} placeholder="https://" />
      </Campo>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Campo label="Usuario o email" htmlFor={`usuario-${id}`}>
          <Input id={`usuario-${id}`} name="usuario" autoComplete="off" defaultValue={credencial?.usuario ?? ''} />
        </Campo>
        <Campo label="Contraseña" htmlFor={`password-${id}`}>
          <div className="relative">
            <Input
              id={`password-${id}`}
              name="password"
              type={mostrar ? 'text' : 'password'}
              autoComplete="new-password"
              className="pr-10"
              placeholder={credencial?.tiene_password ? 'Vacío = no cambiarla' : ''}
            />
            <button
              type="button"
              aria-label={mostrar ? 'Ocultar contraseña' : 'Mostrar contraseña'}
              onClick={() => setMostrar((m) => !m)}
              className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-ink/45 hover:text-ink"
            >
              {mostrar ? <EyeOff size={15} /> : <Eye size={15} />}
            </button>
          </div>
        </Campo>
      </div>
      <Campo label="Notas" htmlFor={`notas-${id}`}>
        <Textarea id={`notas-${id}`} name="notas" defaultValue={credencial?.notas ?? ''} placeholder="Código 2FA al móvil del cliente, PIN…" />
      </Campo>
    </>
  )
}
