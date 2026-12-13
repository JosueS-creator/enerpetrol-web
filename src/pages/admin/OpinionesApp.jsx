import { useEffect, useMemo, useState } from 'react'
import { Search, MessageSquare, Lightbulb, Bug, Star } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { PageHeader, StatCard, Badge } from '../../components/AdminUI'
import { formatoFecha } from '../../lib/constants'

const TONO = { excelente: 'verde', bueno: 'default', regular: 'amber', malo: 'red' }
const TIPO = { general: 'Opinión general', sugerencia: 'Sugerencia', problema: 'Problema técnico' }

export default function OpinionesApp() {
  const [items, setItems] = useState([])
  const [perfiles, setPerfiles] = useState({})
  const [loading, setLoading] = useState(true)
  const [busqueda, setBusqueda] = useState('')
  const [filtroTipo, setFiltroTipo] = useState('todas')
  const [filtroValoracion, setFiltroValoracion] = useState('todas')

  useEffect(() => {
    async function cargar() {
      setLoading(true)
      const { data, error } = await supabase.from('opiniones_app').select('*').order('creado_en', { ascending: false })
      if (error) console.error('No se pudieron cargar opiniones de la app:', error)
      const ids = [...new Set((data || []).map(x => x.usuario_id).filter(Boolean))]
      let mapa = {}
      if (ids.length) {
        const { data: usuarios } = await supabase.from('perfiles').select('id,nombre,numero_tarjeta').in('id', ids)
        mapa = Object.fromEntries((usuarios || []).map(x => [x.id, x]))
      }
      setItems(data || [])
      setPerfiles(mapa)
      setLoading(false)
    }
    cargar()
  }, [])

  const filtrados = useMemo(() => items.filter(x => {
    if (filtroTipo !== 'todas' && x.tipo !== filtroTipo) return false
    if (filtroValoracion !== 'todas' && x.calificacion !== filtroValoracion) return false
    const p = perfiles[x.usuario_id]
    return !busqueda || `${x.comentario} ${p?.nombre || ''} ${p?.numero_tarjeta || ''}`.toLowerCase().includes(busqueda.toLowerCase())
  }), [items, perfiles, filtroTipo, filtroValoracion, busqueda])

  const conteo = (tipo) => items.filter(x => x.tipo === tipo).length
  return <div>
    <PageHeader title="Opiniones sobre Enerpetrol" subtitle={`${items.length} comentarios enviados por usuarios de la aplicación`} />
    <div className="px-8 grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
      <StatCard label="Opiniones generales" value={loading ? '—' : conteo('general')} icon={MessageSquare} accent="navy" />
      <StatCard label="Sugerencias" value={loading ? '—' : conteo('sugerencia')} icon={Lightbulb} accent="verde" />
      <StatCard label="Problemas técnicos" value={loading ? '—' : conteo('problema')} icon={Bug} accent="amber" />
      <StatCard label="Valoraciones" value={loading ? '—' : items.length} icon={Star} accent="navy" />
    </div>
    <div className="px-8 pb-4 flex flex-wrap gap-3">
      <div className="relative min-w-[220px] flex-1 max-w-md">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-navy/30" />
        <input value={busqueda} onChange={e => setBusqueda(e.target.value)} placeholder="Buscar comentario o usuario…" className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-navy/10 text-sm outline-none focus:border-verde bg-white" />
      </div>
      <select value={filtroTipo} onChange={e => setFiltroTipo(e.target.value)} className="border border-navy/10 rounded-lg px-3 py-2.5 text-sm bg-white">
        <option value="todas">Todos los tipos</option><option value="general">Opinión general</option><option value="sugerencia">Sugerencias</option><option value="problema">Problemas técnicos</option>
      </select>
      <select value={filtroValoracion} onChange={e => setFiltroValoracion(e.target.value)} className="border border-navy/10 rounded-lg px-3 py-2.5 text-sm bg-white">
        <option value="todas">Todas las valoraciones</option><option value="excelente">Excelente</option><option value="bueno">Bueno</option><option value="regular">Regular</option><option value="malo">Malo</option>
      </select>
    </div>
    <div className="px-8 pb-10 space-y-3">
      {loading && <p className="text-sm text-navy/50">Cargando opiniones…</p>}
      {!loading && filtrados.length === 0 && <div className="bg-white rounded-xl p-10 text-center text-sm text-navy/40">No hay opiniones con estos filtros.</div>}
      {filtrados.map(x => {
        const p = perfiles[x.usuario_id]
        return <article key={x.id} className="bg-white rounded-2xl border border-navy/5 shadow-sm p-5">
          <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
            <div><p className="font-semibold text-navy">{p?.nombre || 'Usuario'}</p><p className="text-xs text-navy/40">{p?.numero_tarjeta || ''} · {formatoFecha(x.creado_en)}</p></div>
            <div className="flex gap-2 flex-wrap"><Badge tone={TONO[x.calificacion] || 'default'}>{x.calificacion}</Badge><Badge tone={x.tipo === 'problema' ? 'red' : x.tipo === 'sugerencia' ? 'verde' : 'default'}>{TIPO[x.tipo] || x.tipo}</Badge></div>
          </div>
          <p className="text-sm text-navy/80 whitespace-pre-wrap break-words">{x.comentario}</p>
          <div className="mt-3 flex gap-3 text-xs text-navy/40"><span>Versión: {x.version_app || 'No indicada'}</span><span>Plataforma: {x.plataforma || 'No indicada'}</span></div>
        </article>
      })}
    </div>
  </div>
}
