'use client'

import { useState, useTransition } from 'react'
import { Check, Copy, Download } from 'lucide-react'
import { exportarCredenciales } from '@/actions/credenciales'
import { Button } from '@/components/ui/button'

/** Exporta todos los accesos del cliente (contraseñas incluidas) para enviárselos. */
export function ExportarCredenciales({ clienteId }: { clienteId: string }) {
  const [pending, startTransition] = useTransition()
  const [copiado, setCopiado] = useState(false)

  function exportar(modo: 'descargar' | 'copiar') {
    startTransition(async () => {
      const r = await exportarCredenciales(clienteId)
      if (r.error || !r.texto) {
        alert(r.error ?? 'No se pudo exportar')
        return
      }
      if (modo === 'copiar') {
        try {
          await navigator.clipboard.writeText(r.texto)
          setCopiado(true)
          setTimeout(() => setCopiado(false), 1500)
        } catch {
          alert('No se pudo copiar al portapapeles')
        }
        return
      }
      const url = URL.createObjectURL(new Blob([r.texto], { type: 'text/plain;charset=utf-8' }))
      const a = document.createElement('a')
      a.href = url
      a.download = r.archivo ?? 'accesos.txt'
      a.click()
      URL.revokeObjectURL(url)
    })
  }

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        title="Copiar todos los accesos"
        aria-label="Copiar todos los accesos"
        disabled={pending}
        onClick={() => exportar('copiar')}
      >
        {copiado ? <Check size={15} className="text-emerald-300" /> : <Copy size={15} />}
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        title="Descargar todos los accesos (.txt)"
        aria-label="Descargar todos los accesos"
        disabled={pending}
        onClick={() => exportar('descargar')}
      >
        <Download size={15} />
      </Button>
    </>
  )
}
