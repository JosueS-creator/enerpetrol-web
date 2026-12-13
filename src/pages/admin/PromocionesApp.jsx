import { useEffect, useState } from 'react'
import { Plus, Pencil, Trash2, Megaphone, ImagePlus, Video, UploadCloud, X } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { PageHeader, Modal, Badge } from '../../components/AdminUI'
import { formatoFecha } from '../../lib/constants'

const BUCKET = 'banners'
const MAX_IMAGE = 10 * 1024 * 1024
const MAX_VIDEO = 50 * 1024 * 1024
const VACIA = { titulo: '', descripcion: '', imagen_url: '', video_url: '', enlace_url: '', activo: false, orden: 0, fecha_inicio: '', fecha_fin: '' }

const fechaInput = (valor) => valor ? new Date(valor).toISOString().slice(0, 16) : ''
const rutaStorage = (url) => {
  if (!url) return null
  const marker = '/storage/v1/object/public/' + BUCKET + '/'
  const index = url.indexOf(marker)
  return index >= 0 ? decodeURIComponent(url.slice(index + marker.length).split('?')[0]) : null
}

export default function Banners() {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [modal, setModal] = useState(null)
  const [guardando, setGuardando] = useState(false)
  const [subiendo, setSubiendo] = useState({ imagen: false, video: false })
  const [error, setError] = useState('')

  const cargar = async () => {
    setLoading(true)
    const { data, error } = await supabase.from('promociones_app').select('*').order('orden').order('creado_en', { ascending: false })
    if (error) {
      console.error('No se pudieron cargar las promociones:', error)
      setError('No se pudieron cargar las promociones: ' + error.message)
    } else setItems(data || [])
    setLoading(false)
  }

  useEffect(() => { cargar() }, [])

  const cambiar = (campo, valor) => setModal(actual => ({ ...actual, datos: { ...actual.datos, [campo]: valor } }))

  const subirArchivo = async (tipo, archivo) => {
    if (!archivo) return
    setError('')
    const esImagen = tipo === 'imagen'
    const permitidos = esImagen ? ['image/jpeg', 'image/png', 'image/webp'] : ['video/mp4', 'video/webm']
    const limite = esImagen ? MAX_IMAGE : MAX_VIDEO
    if (!permitidos.includes(archivo.type)) {
      setError(esImagen ? 'Usa una imagen JPG, PNG o WEBP.' : 'Usa un video MP4 o WEBM.')
      return
    }
    if (archivo.size > limite) {
      setError(esImagen ? 'La imagen no debe superar 10 MB.' : 'El video no debe superar 50 MB.')
      return
    }
    setSubiendo(actual => ({ ...actual, [tipo]: true }))
    const extension = archivo.name.split('.').pop()?.toLowerCase() || (esImagen ? 'jpg' : 'mp4')
    const path = `promociones/${Date.now()}-${crypto.randomUUID()}.${extension}`
    const { error: uploadError } = await supabase.storage.from(BUCKET).upload(path, archivo, { cacheControl: '31536000', upsert: false, contentType: archivo.type })
    if (uploadError) {
      setError('No se pudo subir el archivo: ' + uploadError.message)
    } else {
      const { data } = supabase.storage.from(BUCKET).getPublicUrl(path)
      cambiar(esImagen ? 'imagen_url' : 'video_url', data.publicUrl)
    }
    setSubiendo(actual => ({ ...actual, [tipo]: false }))
  }

  const guardar = async (e) => {
    e.preventDefault()
    setError('')
    const d = modal.datos
    if (!d.imagen_url && !d.video_url) {
      setError('Sube al menos una imagen o un video para la promoción.')
      return
    }
    setGuardando(true)
    const payload = {
      titulo: d.titulo.trim(),
      descripcion: d.descripcion.trim() || null,
      imagen_url: d.imagen_url || null,
      video_url: d.video_url || null,
      enlace_url: d.enlace_url.trim() || null,
      activo: !!d.activo,
      orden: Number.parseInt(d.orden, 10) || 0,
      fecha_inicio: d.fecha_inicio ? new Date(d.fecha_inicio).toISOString() : null,
      fecha_fin: d.fecha_fin ? new Date(d.fecha_fin).toISOString() : null,
    }
    const result = modal.modo === 'crear'
      ? await supabase.from('promociones_app').insert(payload)
      : await supabase.from('promociones_app').update(payload).eq('id', d.id)
    setGuardando(false)
    if (result.error) {
      setError(result.error.message)
      return
    }
    setModal(null)
    await cargar()
  }

  const eliminar = async (item) => {
    if (!confirm(`¿Eliminar la promoción "${item.titulo}"? También se eliminarán los archivos que se hayan subido a este panel.`)) return
    const rutas = [rutaStorage(item.imagen_url), rutaStorage(item.video_url)].filter(Boolean)
    if (rutas.length) {
      const { error: storageError } = await supabase.storage.from(BUCKET).remove(rutas)
      if (storageError) {
        alert('No se pudieron eliminar los archivos: ' + storageError.message)
        return
      }
    }
    const { error } = await supabase.from('promociones_app').delete().eq('id', item.id)
    if (error) {
      alert('No se pudo eliminar la promoción: ' + error.message)
      return
    }
    cargar()
  }

  const toggleActivo = async (item) => {
    const { error } = await supabase.from('promociones_app').update({ activo: !item.activo }).eq('id', item.id)
    if (error) return alert('No se pudo actualizar: ' + error.message)
    cargar()
  }

  const abrir = (item = null) => {
    setError('')
    setModal({ modo: item ? 'editar' : 'crear', datos: item ? { ...item, fecha_inicio: fechaInput(item.fecha_inicio), fecha_fin: fechaInput(item.fecha_fin) } : { ...VACIA } })
  }

  return <div>
    <PageHeader title="Promociones de la app" subtitle={`${items.length} promociones · administra imágenes y videos que aparecen en el inicio de Enerpetrol`} action={<button onClick={() => abrir()} className="flex items-center gap-2 bg-verde-metal hover:brightness-110 text-white text-sm font-semibold px-4 py-2.5 rounded-lg"><Plus size={16}/> Nueva promoción</button>} />
    <div className="px-8 pb-3">
      <div className="rounded-xl border border-blue-100 bg-blue-50 p-4 text-sm text-blue-900">
        <p className="font-semibold mb-1">Carga directa desde tu computadora</p>
        <p>Selecciona imágenes JPG, PNG o WEBP (máx. 10 MB) y videos MP4 o WEBM (máx. 50 MB). Los archivos se guardan automáticamente en el almacenamiento de Enerpetrol; no necesitas copiar enlaces ni entrar a Supabase.</p>
      </div>
    </div>
    {error && !modal && <p className="mx-8 mb-4 text-sm text-red-600">{error}</p>}
    <div className="px-8 pb-10 grid sm:grid-cols-2 xl:grid-cols-3 gap-5">
      {loading && <p className="text-sm text-navy/50">Cargando promociones…</p>}
      {!loading && items.map(item => <article key={item.id} className="bg-white rounded-2xl border border-navy/5 shadow-sm overflow-hidden">
        <div className="relative h-44 bg-navy/5">
          {item.imagen_url ? <img src={item.imagen_url} alt="" className="w-full h-full object-cover"/> : <div className="h-full flex items-center justify-center text-navy/30"><Video size={34}/></div>}
          {item.video_url && <span className="absolute bottom-3 left-3 bg-navy/85 text-white text-xs px-2 py-1 rounded-md flex items-center gap-1"><Video size={13}/> Video disponible</span>}
        </div>
        <div className="p-4">
          <div className="flex items-start justify-between gap-2"><h3 className="font-semibold text-navy">{item.titulo}</h3><button onClick={() => toggleActivo(item)}><Badge tone={item.activo ? 'verde' : 'default'}>{item.activo ? 'Activa' : 'Inactiva'}</Badge></button></div>
          {item.descripcion && <p className="text-sm text-navy/60 mt-2 line-clamp-3">{item.descripcion}</p>}
          <p className="text-xs text-navy/40 mt-3">Orden: {item.orden ?? 0} · {formatoFecha(item.creado_en)}</p>
          <div className="flex justify-end gap-2 mt-3 border-t border-navy/5 pt-3">
            <button onClick={() => abrir(item)} className="p-2 rounded-lg hover:bg-navy/5 text-navy/60" aria-label="Editar"><Pencil size={16}/></button>
            <button onClick={() => eliminar(item)} className="p-2 rounded-lg hover:bg-red-50 text-red-500" aria-label="Eliminar"><Trash2 size={16}/></button>
          </div>
        </div>
      </article>)}
      {!loading && items.length === 0 && <div className="col-span-full text-center py-14 text-navy/40"><Megaphone size={34} className="mx-auto mb-3 opacity-40"/><p>Aún no hay promociones creadas.</p><p className="text-xs mt-1">Crea la primera para que aparezca en el carrusel de inicio.</p></div>}
    </div>

    {modal && <Modal title={modal.modo === 'crear' ? 'Nueva promoción' : 'Editar promoción'} onClose={() => !guardando && setModal(null)}>
      <form onSubmit={guardar} className="space-y-4 max-h-[75vh] overflow-y-auto pr-1">
        <div><label className="block text-navy/60 text-xs uppercase tracking-wide mb-1.5">Título</label><input required maxLength={120} value={modal.datos.titulo} onChange={e => cambiar('titulo', e.target.value)} className="w-full border border-navy/10 rounded-lg px-3 py-2.5 text-sm outline-none focus:border-verde" placeholder="Ej. Ahorra más este fin de semana"/></div>
        <div><label className="block text-navy/60 text-xs uppercase tracking-wide mb-1.5">Descripción</label><textarea rows={2} maxLength={500} value={modal.datos.descripcion || ''} onChange={e => cambiar('descripcion', e.target.value)} className="w-full border border-navy/10 rounded-lg px-3 py-2.5 text-sm outline-none focus:border-verde resize-none" placeholder="Texto breve para acompañar la promoción"/></div>
        <div className="rounded-xl border border-navy/10 p-3 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-navy"><ImagePlus size={17}/> Imagen de portada</div>
          {modal.datos.imagen_url && <div className="relative"><img src={modal.datos.imagen_url} alt="Vista previa" className="w-full h-36 object-cover rounded-lg"/><button type="button" onClick={() => cambiar('imagen_url','')} className="absolute top-2 right-2 bg-white rounded-full p-1 text-red-500"><X size={15}/></button></div>}
          <label className="flex items-center justify-center gap-2 border border-dashed border-navy/20 rounded-lg p-3 text-sm text-navy/70 cursor-pointer hover:border-verde"><UploadCloud size={17}/>{subiendo.imagen ? 'Subiendo imagen…' : 'Seleccionar imagen'}<input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" disabled={subiendo.imagen} onChange={e => subirArchivo('imagen', e.target.files?.[0])}/></label>
        </div>
        <div className="rounded-xl border border-navy/10 p-3 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-navy"><Video size={17}/> Video promocional (opcional)</div>
          {modal.datos.video_url && <div className="flex items-center justify-between bg-navy/5 rounded-lg p-2 text-xs text-navy/70"><span className="truncate">Video cargado correctamente</span><button type="button" onClick={() => cambiar('video_url','')} className="text-red-500 p-1"><X size={15}/></button></div>}
          <label className="flex items-center justify-center gap-2 border border-dashed border-navy/20 rounded-lg p-3 text-sm text-navy/70 cursor-pointer hover:border-verde"><UploadCloud size={17}/>{subiendo.video ? 'Subiendo video…' : 'Seleccionar video'}<input type="file" accept="video/mp4,video/webm" className="hidden" disabled={subiendo.video} onChange={e => subirArchivo('video', e.target.files?.[0])}/></label>
          <p className="text-xs text-navy/40">Si agregas un video, el usuario podrá reproducirlo al tocar la promoción.</p>
        </div>
        <div><label className="block text-navy/60 text-xs uppercase tracking-wide mb-1.5">Enlace al tocar la promoción (opcional)</label><input type="url" value={modal.datos.enlace_url || ''} onChange={e => cambiar('enlace_url',e.target.value)} className="w-full border border-navy/10 rounded-lg px-3 py-2.5 text-sm outline-none focus:border-verde" placeholder="https://…"/></div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="block text-navy/60 text-xs uppercase tracking-wide mb-1.5">Mostrar desde</label><input type="datetime-local" value={modal.datos.fecha_inicio || ''} onChange={e => cambiar('fecha_inicio',e.target.value)} className="w-full border border-navy/10 rounded-lg px-2 py-2 text-xs"/></div>
          <div><label className="block text-navy/60 text-xs uppercase tracking-wide mb-1.5">Mostrar hasta</label><input type="datetime-local" value={modal.datos.fecha_fin || ''} onChange={e => cambiar('fecha_fin',e.target.value)} className="w-full border border-navy/10 rounded-lg px-2 py-2 text-xs"/></div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="block text-navy/60 text-xs uppercase tracking-wide mb-1.5">Orden</label><input type="number" value={modal.datos.orden ?? 0} onChange={e => cambiar('orden',e.target.value)} className="w-full border border-navy/10 rounded-lg px-3 py-2.5 text-sm"/></div>
          <label className="flex items-center gap-2 text-sm text-navy/70 pt-6"><input type="checkbox" checked={!!modal.datos.activo} onChange={e => cambiar('activo',e.target.checked)}/> Publicar promoción</label>
        </div>
        {error && <p className="text-red-500 text-sm">{error}</p>}
        <button type="submit" disabled={guardando || subiendo.imagen || subiendo.video} className="w-full bg-verde-metal hover:brightness-110 disabled:opacity-60 text-white font-semibold py-3 rounded-lg">{guardando ? 'Guardando…' : 'Guardar promoción'}</button>
      </form>
    </Modal>}
  </div>
}
