import { useEffect, useState } from 'react'
import { Plus, Pencil, Trash2, Search } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { supaUpdate } from '../../lib/supaUpdate'
import { PageHeader, Modal, Badge } from '../../components/AdminUI'
import { CIUDADES, DEPARTAMENTOS } from '../../lib/constants'

const VACIA = { nombre: '', direccion: '', departamento: DEPARTAMENTOS[0], ciudad: '', descuento: 1, activa: true, acumula_puntos: true, modalidad_tarjeta: '', lat: '', lng: '' }

export default function Estaciones() {
  const [estaciones, setEstaciones] = useState([])
  const [loading, setLoading] = useState(true)
  const [busqueda, setBusqueda] = useState('')
  const [modal, setModal] = useState(null) // null | { modo: 'crear' | 'editar', datos }
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')

  const cargar = async () => {
    setLoading(true)
    const { data, error } = await supabase.from('estaciones').select('*').order('ciudad').order('nombre')
    if (error) console.error(error)
    setEstaciones(data ?? [])
    setLoading(false)
  }

  useEffect(() => {
    cargar()
  }, [])

  const filtradas = estaciones.filter(
    (e) =>
      e.nombre.toLowerCase().includes(busqueda.toLowerCase()) ||
      e.ciudad.toLowerCase().includes(busqueda.toLowerCase()) ||
      (e.departamento || '').toLowerCase().includes(busqueda.toLowerCase())
  )

  const guardar = async (e) => {
    e.preventDefault()
    setError('')
    if (modal.modo === 'crear' && !['digital', 'fisica'].includes(modal.datos.modalidad_tarjeta)) {
      setError('Selecciona si la estación acepta tarjeta digital o requiere tarjeta física.')
      return
    }
    setGuardando(true)
    const payload = {
      nombre: modal.datos.nombre,
      direccion: modal.datos.direccion || null,
      departamento: modal.datos.departamento || null,
      ciudad: modal.datos.ciudad.trim(),
      lat: parseFloat(modal.datos.lat) || 0,
      lng: parseFloat(modal.datos.lng) || 0,
      descuento: parseFloat(modal.datos.descuento) || 0,
      activa: modal.datos.activa,
      acumula_puntos: modal.datos.acumula_puntos,
      modalidad_tarjeta: modal.datos.modalidad_tarjeta || 'pendiente',
    }

    const { error: dbError } =
      modal.modo === 'crear'
        ? await supabase.from('estaciones').insert(payload)
        : await supaUpdate('estaciones', `id=eq.${modal.datos.id}`, payload)

    setGuardando(false)
    if (dbError) {
      setError(dbError.message)
      return
    }
    setModal(null)
    cargar()
  }

  const eliminar = async (estacion) => {
    if (!confirm(`¿Eliminar la estación "${estacion.nombre}"? Esta acción no se puede deshacer.`)) return
    const { error } = await supabase.from('estaciones').delete().eq('id', estacion.id)
    if (error) {
      if (error.message.includes('facturas_estacion_id_fkey')) {
        if (
          confirm(
            `"${estacion.nombre}" ya tiene facturas registradas, así que no se puede eliminar (se perdería ese historial). ¿Quieres desactivarla en su lugar? Así desaparece de la app pero conservas los reportes.`
          )
        ) {
          await toggleActiva(estacion)
        }
        return
      }
      alert('No se pudo eliminar: ' + error.message)
      return
    }
    cargar()
  }

  const cambiarModalidadTarjeta = async (estacion, modalidad) => {
    const { error } = await supaUpdate('estaciones', `id=eq.${estacion.id}`, { modalidad_tarjeta: modalidad })
    if (error) {
      alert('No se pudo actualizar la modalidad de tarjeta: ' + error.message)
      return
    }
    setEstaciones((actuales) => actuales.map((item) =>
      item.id === estacion.id ? { ...item, modalidad_tarjeta: modalidad } : item
    ))
  }

  const cambiarDescuento = async (estacion, valor) => {
    const descuento = Number.parseFloat(valor)
    if (!Number.isFinite(descuento) || descuento < 0) {
      alert('Ingresa un monto de descuento válido.')
      return
    }
    const { error } = await supaUpdate('estaciones', `id=eq.${estacion.id}`, { descuento })
    if (error) {
      alert('No se pudo actualizar el descuento: ' + error.message)
      return
    }
    setEstaciones((actuales) => actuales.map((item) =>
      item.id === estacion.id ? { ...item, descuento } : item
    ))
  }

  const toggleActiva = async (estacion) => {
    const { error } = await supaUpdate('estaciones', `id=eq.${estacion.id}`, { activa: !estacion.activa })
    if (error) {
      alert('No se pudo actualizar: ' + error.message)
      return
    }
    cargar()
  }

  const toggleEnermonedas = async (estacion) => {
    const nuevoValor = !estacion.acumula_puntos
    const advertencia = nuevoValor
      ? `¿Volver a permitir que "${estacion.nombre}" acredite Enermonedas a sus clientes?`
      : `¿Bloquear la acumulación de Enermonedas en "${estacion.nombre}"? Las facturas de esta estación se podrán seguir aprobando, pero no acreditarán galones al saldo del cliente.`
    if (!confirm(advertencia)) return
    const { error } = await supaUpdate('estaciones', `id=eq.${estacion.id}`, { acumula_puntos: nuevoValor })
    if (error) {
      alert('No se pudo actualizar: ' + error.message)
      return
    }
    cargar()
  }

  return (
    <div>
      <PageHeader
        title="Estaciones"
        subtitle={`${estaciones.length} estaciones registradas en la red`}
        action={
          <button
            onClick={() => setModal({ modo: 'crear', datos: VACIA })}
            className="flex items-center gap-2 bg-verde-metal hover:brightness-110 text-white text-sm font-semibold px-4 py-2.5 rounded-lg transition-colors"
          >
            <Plus size={16} /> Nueva estación
          </button>
        }
      />

      <div className="px-8 pb-4">
        <div className="relative max-w-xs">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-navy/30" />
          <input
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar por nombre o ciudad…"
            className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-navy/10 text-sm outline-none focus:border-verde bg-white"
          />
        </div>
      </div>

      <div className="px-8 pb-10">
        <div className="bg-white rounded-2xl border border-navy/5 shadow-sm overflow-x-auto thin-scroll">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-navy/40 text-xs uppercase tracking-wide border-b border-navy/5">
                <th className="px-6 py-3 font-medium">Estación</th>
                <th className="px-6 py-3 font-medium">Departamento</th>
                <th className="px-6 py-3 font-medium">Ciudad</th>
                <th className="px-6 py-3 font-medium">Descuento</th>
                <th className="px-6 py-3 font-medium">Tarjeta</th>
                <th className="px-6 py-3 font-medium">Estado</th>
                <th className="px-6 py-3 font-medium">Enermonedas</th>
                <th className="px-6 py-3 font-medium text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-navy/5">
              {!loading &&
                filtradas.map((e) => (
                  <tr key={e.id}>
                    <td className="px-6 py-3.5">
                      <p className="text-navy font-medium">{e.nombre}</p>
                      {e.direccion && <p className="text-navy/40 text-xs">{e.direccion}</p>}
                    </td>
                    <td className="px-6 py-3.5 text-navy/70">{e.departamento || '—'}</td>
                    <td className="px-6 py-3.5 text-navy/70">{e.ciudad}</td>
                    <td className="px-6 py-3.5">
                      <div className="flex items-center gap-2">
                        <span className="text-navy/50 text-xs">L</span>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          aria-label={`Descuento por galón para ${e.nombre}`}
                          defaultValue={e.descuento ?? 0}
                          key={`${e.id}-${e.descuento}`}
                          onBlur={(event) => {
                            if (String(event.target.value) !== String(e.descuento)) {
                              cambiarDescuento(e, event.target.value)
                            }
                          }}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter') event.currentTarget.blur()
                          }}
                          className="w-24 border border-navy/10 rounded-lg px-2.5 py-2 text-sm font-mono text-navy outline-none focus:border-verde"
                        />
                      </div>
                    </td>
                    <td className="px-6 py-3.5">
                      <select
                        aria-label={`Modalidad de tarjeta para ${e.nombre}`}
                        value={['digital', 'fisica'].includes(e.modalidad_tarjeta) ? e.modalidad_tarjeta : ''}
                        onChange={(event) => cambiarModalidadTarjeta(e, event.target.value)}
                        className="min-w-40 border border-navy/10 rounded-lg px-3 py-2 text-sm bg-white text-navy outline-none focus:border-verde"
                      >
                        <option value="" disabled>Seleccionar tarjeta</option>
                        <option value="digital">Tarjeta digital</option>
                        <option value="fisica">Tarjeta física</option>
                      </select>
                    </td>
                    <td className="px-6 py-3.5">
                      <button onClick={() => toggleActiva(e)}>
                        <Badge tone={e.activa ? 'verde' : 'default'}>{e.activa ? 'Activa' : 'Inactiva'}</Badge>
                      </button>
                    </td>
                    <td className="px-6 py-3.5">
                      <button onClick={() => toggleEnermonedas(e)} title="Click para cambiar">
                        <Badge tone={e.acumula_puntos ? 'verde' : 'red'}>
                          {e.acumula_puntos ? 'Permitidas' : 'Bloqueadas'}
                        </Badge>
                      </button>
                    </td>
                    <td className="px-6 py-3.5">
                      <div className="flex justify-end gap-2">
                        <button
                          onClick={() => setModal({ modo: 'editar', datos: { ...e } })}
                          className="p-2 rounded-lg hover:bg-navy/5 text-navy/60"
                          aria-label="Editar"
                        >
                          <Pencil size={16} />
                        </button>
                        <button
                          onClick={() => eliminar(e)}
                          className="p-2 rounded-lg hover:bg-red-50 text-red-500"
                          aria-label="Eliminar"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              {!loading && filtradas.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-6 py-10 text-center text-navy/40">
                    No se encontraron estaciones.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {modal && (
        <Modal title={modal.modo === 'crear' ? 'Nueva estación' : 'Editar estación'} onClose={() => setModal(null)}>
          <form onSubmit={guardar} className="space-y-4">
            <div>
              <label className="block text-navy/60 text-xs uppercase tracking-wide mb-1.5">Nombre</label>
              <input
                required
                value={modal.datos.nombre}
                onChange={(e) => setModal({ ...modal, datos: { ...modal.datos, nombre: e.target.value } })}
                className="w-full border border-navy/10 rounded-lg px-3 py-2.5 outline-none focus:border-verde text-sm"
              />
            </div>
            <div>
              <label className="block text-navy/60 text-xs uppercase tracking-wide mb-1.5">Dirección</label>
              <input
                value={modal.datos.direccion || ''}
                onChange={(e) => setModal({ ...modal, datos: { ...modal.datos, direccion: e.target.value } })}
                className="w-full border border-navy/10 rounded-lg px-3 py-2.5 outline-none focus:border-verde text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-navy/60 text-xs uppercase tracking-wide mb-1.5">Departamento</label>
                <select
                  value={modal.datos.departamento || ''}
                  onChange={(e) => setModal({ ...modal, datos: { ...modal.datos, departamento: e.target.value } })}
                  className="w-full border border-navy/10 rounded-lg px-3 py-2.5 outline-none focus:border-verde text-sm bg-white"
                >
                  {DEPARTAMENTOS.map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-navy/60 text-xs uppercase tracking-wide mb-1.5">Ciudad</label>
                <input
                  required
                  list="lista-ciudades"
                  value={modal.datos.ciudad}
                  onChange={(e) => setModal({ ...modal, datos: { ...modal.datos, ciudad: e.target.value } })}
                  placeholder="Escribe o elige una ciudad"
                  className="w-full border border-navy/10 rounded-lg px-3 py-2.5 outline-none focus:border-verde text-sm"
                />
                <datalist id="lista-ciudades">
                  {CIUDADES.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
                <p className="text-navy/40 text-xs mt-1.5">Elige una sugerida o escribe una ciudad nueva.</p>
              </div>
            </div>
            <div>
              <label className="block text-navy/60 text-xs uppercase tracking-wide mb-1.5">Descuento</label>
              <input
                type="number"
                step="0.01"
                value={modal.datos.descuento}
                onChange={(e) => setModal({ ...modal, datos: { ...modal.datos, descuento: e.target.value } })}
                className="w-full border border-navy/10 rounded-lg px-3 py-2.5 outline-none focus:border-verde text-sm"
              />
            </div>
            <div>
              <label className="block text-navy/60 text-xs uppercase tracking-wide mb-1.5">Modalidad de tarjeta aceptada</label>
              <select
                required
                value={modal.datos.modalidad_tarjeta || ''}
                onChange={(e) => setModal({ ...modal, datos: { ...modal.datos, modalidad_tarjeta: e.target.value } })}
                className="w-full border border-navy/10 rounded-lg px-3 py-2.5 outline-none focus:border-verde text-sm bg-white"
              >
                <option value="" disabled>Selecciona una modalidad</option>
                <option value="digital">Acepta tarjeta digital</option>
                <option value="fisica">Requiere tarjeta física</option>
                {modal.modo === 'editar' && <option value="pendiente">Por confirmar</option>}
              </select>
              <p className="text-navy/40 text-xs mt-1.5">Esta configuración determina qué indicación verá el cliente en la aplicación.</p>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-navy/60 text-xs uppercase tracking-wide mb-1.5">Latitud</label>
                <input
                  type="number"
                  step="any"
                  value={modal.datos.lat}
                  onChange={(e) => setModal({ ...modal, datos: { ...modal.datos, lat: e.target.value } })}
                  className="w-full border border-navy/10 rounded-lg px-3 py-2.5 outline-none focus:border-verde text-sm"
                />
              </div>
              <div>
                <label className="block text-navy/60 text-xs uppercase tracking-wide mb-1.5">Longitud</label>
                <input
                  type="number"
                  step="any"
                  value={modal.datos.lng}
                  onChange={(e) => setModal({ ...modal, datos: { ...modal.datos, lng: e.target.value } })}
                  className="w-full border border-navy/10 rounded-lg px-3 py-2.5 outline-none focus:border-verde text-sm"
                />
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm text-navy/70">
              <input
                type="checkbox"
                checked={modal.datos.activa}
                onChange={(e) => setModal({ ...modal, datos: { ...modal.datos, activa: e.target.checked } })}
              />
              Estación activa (visible en la app)
            </label>
            <label className="flex items-center gap-2 text-sm text-navy/70">
              <input
                type="checkbox"
                checked={modal.datos.acumula_puntos}
                onChange={(e) => setModal({ ...modal, datos: { ...modal.datos, acumula_puntos: e.target.checked } })}
              />
              Permite acumular Enermonedas (si lo desmarcas, las facturas de esta estación no acreditarán galones al cliente)
            </label>

            {error && <p className="text-red-500 text-sm">{error}</p>}

            <button
              type="submit"
              disabled={guardando}
              className="w-full bg-verde-metal hover:brightness-110 disabled:opacity-60 text-white font-semibold py-3 rounded-lg transition-colors"
            >
              {guardando ? 'Guardando…' : 'Guardar estación'}
            </button>
          </form>
        </Modal>
      )}
    </div>
  )
}
