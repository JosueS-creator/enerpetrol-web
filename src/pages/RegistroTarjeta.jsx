import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { CreditCard, Fuel, ShieldCheck } from 'lucide-react'
import LogoMark from '../components/LogoMark'
import { supabase } from '../lib/supabase'
const SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY || ''
const REGISTRO_ACTIVO = import.meta.env.VITE_TARJETA_REGISTRO_ACTIVO === 'true' && Boolean(SITE_KEY)
const TURNSTILE_SCRIPT_ID = 'cf-turnstile-api'

const estaciones = [
  { ciudad: 'Tegucigalpa', nombre: 'Texaco Triángulo' },
  { ciudad: 'Tegucigalpa', nombre: 'Uno Montecarlo' },
  { ciudad: 'Tegucigalpa', nombre: 'Uno Palma Real' },
  { ciudad: 'San Pedro Sula', nombre: 'Uno Copantl' },
  { ciudad: 'Siguatepeque', nombre: 'Uno Zaragoza' },
]
export default function RegistroTarjeta() {
  const [datos, setDatos] = useState({ nombre: '', identidad: '', telefono: '', vehiculo: '', placa: '', tipo_combustible: '', estacion: '' })
  const [consentimiento, setConsentimiento] = useState(false)
  const [website, setWebsite] = useState('')
  const [turnstileToken, setTurnstileToken] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [mensaje, setMensaje] = useState('')
  const [exito, setExito] = useState(false)
  const captchaRef = useRef(null)
  const widgetIdRef = useRef(undefined)
  const enviandoRef = useRef(false)

  useEffect(() => {
    if (!REGISTRO_ACTIVO || !captchaRef.current) return
    const render = () => {
      if (!window.turnstile || !captchaRef.current || widgetIdRef.current !== undefined) return
      widgetIdRef.current = window.turnstile.render(captchaRef.current, {
        sitekey: SITE_KEY,
        callback: token => { setTurnstileToken(token); setMensaje('') },
        'expired-callback': () => setTurnstileToken(''),
        'error-callback': () => {
          setTurnstileToken('')
          setMensaje('No se pudo completar la verificación de seguridad. Espera un momento e inténtalo de nuevo.')
        },
      })
    }
    // Reutiliza el script si ya existe: evita cargar api.js más de una vez
    let script = document.getElementById(TURNSTILE_SCRIPT_ID)
    if (!script) {
      script = document.createElement('script')
      script.id = TURNSTILE_SCRIPT_ID
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
      script.async = true
      document.head.appendChild(script)
    }
    script.addEventListener('load', render)
    render()
    return () => {
      script.removeEventListener('load', render)
      if (widgetIdRef.current !== undefined && window.turnstile) {
        try { window.turnstile.remove(widgetIdRef.current) } catch {}
      }
      widgetIdRef.current = undefined
    }
  }, [])

  async function enviar(e) {
    e.preventDefault()
    if (!REGISTRO_ACTIVO || enviandoRef.current || exito || !consentimiento || !turnstileToken) return
    // El backend exige exactamente 13 dígitos: se aceptan guiones/espacios y se normaliza
    const identidadLimpia = datos.identidad.replace(/\D/g, '')
    const telefonoLimpio = datos.telefono.replace(/\D/g, '')
    if (identidadLimpia.length !== 13) { setMensaje('El número de identidad debe tener 13 dígitos.'); return }
    if (!/^[2389][0-9]{7}$/.test(telefonoLimpio)) { setMensaje('Ingresa un número hondureño válido de 8 dígitos.'); return }
    enviandoRef.current = true
    setEnviando(true); setMensaje('')
    try {
      const { data, error } = await supabase.functions.invoke('solicitar-tarjeta-fisica', { body: { ...datos, identidad: identidadLimpia, telefono: telefonoLimpio, consentimiento, website, turnstileToken, origen: 'web', tipo_combustible: datos.tipo_combustible } })
      // En respuestas no-2xx supabase-js devuelve data=null; el cuerpo está en error.context
      let respuesta = data
      if (error) { try { respuesta = await error.context.json() } catch {} }
      if (error || !respuesta?.ok) throw new Error(respuesta?.error || 'No se pudo enviar la solicitud')
      setTurnstileToken(''); setExito(true); setMensaje('Solicitud recibida. Te contactaremos según el proceso de emisión de tarjetas.')
    } catch (err) {
      setMensaje(err.message || 'Error al enviar la solicitud')
      // El token es de un solo uso: se invalida y se pide uno nuevo
      setTurnstileToken('')
      try { if (window.turnstile && widgetIdRef.current !== undefined) window.turnstile.reset(widgetIdRef.current) } catch {}
    } finally {
      enviandoRef.current = false
      setEnviando(false)
    }
  }
  const set = (k, v) => setDatos(d => ({ ...d, [k]: v }))
  return <main className="min-h-screen bg-navy-ink text-white px-5 py-10">
    <div className="max-w-2xl mx-auto">
      <Link to="/" className="inline-flex items-center gap-2 text-xl font-bold mb-10"><LogoMark size={28}/> ENERPETROL</Link>
      <div className="rounded-3xl bg-gradient-to-br from-emerald-700 to-emerald-950 p-7 mb-7 shadow-2xl">
        <Fuel className="mb-4" size={34}/>
        <p className="uppercase tracking-widest text-xs text-emerald-100">Tarjeta física Enerpetrol</p>
        <h1 className="text-4xl md:text-5xl font-bold mt-2">L 2 de descuento por galón</h1>
        <p className="mt-4 text-emerald-50">Solicita tu tarjeta física para utilizarla en cinco estaciones participantes. La solicitud no garantiza su emisión.</p>
      </div>
      <section className="bg-white text-slate-900 rounded-3xl p-6 md:p-9 shadow-xl">
        <h2 className="text-2xl font-bold flex items-center gap-2"><CreditCard/> Datos del conductor</h2>
        <p className="text-slate-600 mt-2 mb-6">Completa tus datos para solicitar la tarjeta. No necesitas instalar la aplicación.</p>
        <form onSubmit={enviar} className="space-y-5">
          {[
            ['nombre','Nombre completo','text','Nombre y apellidos'],
            ['identidad','Número de identidad','text','0000-0000-00000'],
            ['vehiculo','Marca y modelo del vehículo','text','Ej. Toyota Corolla'],
            ['placa','Número de placa','text','Ej. HAA 1234'],
          ].map(([key,label,type,placeholder])=><label key={key} className="block text-sm font-semibold">{label}
            <input type={type} autoComplete="off" value={datos[key]} onChange={e=>set(key,e.target.value)} placeholder={placeholder} required maxLength={90} className="mt-2 w-full border border-slate-300 rounded-xl p-3 min-h-12 focus:outline-none focus:ring-2 focus:ring-emerald-600"/>
          </label>)}
          <label className="block text-sm font-semibold">Teléfono de contacto
            <div className="mt-2 flex">
              <span className="inline-flex items-center px-3 rounded-l-xl border border-r-0 border-slate-300 bg-slate-100 text-slate-700">+504</span>
              <input type="tel" inputMode="numeric" autoComplete="tel-national" value={datos.telefono} onChange={e=>set('telefono',e.target.value.replace(/[^0-9]/g,'').slice(0,8))} placeholder="0000-0000" required maxLength={8} pattern="[2389][0-9]{7}" title="Ingresa un número hondureño de 8 dígitos" className="w-full border border-slate-300 rounded-r-xl p-3 min-h-12 focus:outline-none focus:ring-2 focus:ring-emerald-600"/>
            </div>
            <span className="mt-1 block text-xs font-normal text-slate-500">Lo utilizaremos para coordinar la entrega de tu tarjeta.</span>
          </label>
          <label className="block text-sm font-semibold">Tipo de combustible
            <select required value={datos.tipo_combustible} onChange={e=>set('tipo_combustible',e.target.value)} className="mt-2 w-full border border-slate-300 rounded-xl p-3 min-h-12 bg-white">
              <option value="">Selecciona el combustible</option>
              <option value="Super">Gasolina Súper</option>
              <option value="Regular">Gasolina Regular</option>
              <option value="Diesel">Diésel</option>
            </select>
          </label>
          <label className="block text-sm font-semibold">Estación de preferencia
            <select required value={datos.estacion} onChange={e=>set('estacion',e.target.value)} className="mt-2 w-full border border-slate-300 rounded-xl p-3 min-h-12 bg-white">
              <option value="">Selecciona una estación</option>
              {estaciones.map(s=><option key={s.nombre} value={s.nombre}>{s.ciudad} — {s.nombre}</option>)}
            </select>
          </label>
          <p className="text-sm text-slate-600">Todas las estaciones indicadas ofrecen L 2 de descuento por galón mediante la tarjeta física, una vez emitida y conforme a las condiciones del programa.</p>
          <div aria-hidden="true" className="absolute -left-[9999px]"><label>Sitio web<input tabIndex={-1} autoComplete="off" value={website} onChange={e=>setWebsite(e.target.value)}/></label></div>
          <label className="flex items-start gap-3 text-sm text-slate-700">
            <input type="checkbox" checked={consentimiento} onChange={e=>setConsentimiento(e.target.checked)} className="mt-1 h-5 w-5"/>
            <span>Autorizo a Enerpetrol a recopilar y tratar mi nombre, número de identidad, teléfono, datos del vehículo (marca, modelo y placa), tipo de combustible y estación de preferencia para gestionar mi solicitud de tarjeta física. También autorizo que estos datos se compartan con Vedeppesa exclusivamente para gestionar y emitir la tarjeta, conforme al acuerdo vigente entre las partes. La información se conservará por un máximo de 12 meses desde la recepción de la solicitud y luego se eliminará o anonimizará, salvo obligación legal o una reclamación, disputa o investigación que justifique conservarla temporalmente. La verificación de seguridad puede ser procesada por Cloudflare Turnstile. Consulta el <a href="/privacidad.html" target="_blank" rel="noreferrer" className="text-emerald-700 underline">aviso de privacidad</a>.</span>
          </label>
          {!REGISTRO_ACTIVO && <div role="status" className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-amber-900 text-sm">Registro próximamente disponible. Pendiente de activar el consentimiento legal y las protecciones contra abuso.</div>}
          {REGISTRO_ACTIVO && <div ref={captchaRef} aria-label="Verificación de seguridad" />}
          {mensaje && <p role="status" className={exito ? "text-emerald-700" : "text-red-700"}>{mensaje}</p>}
          <button type="submit" disabled={!REGISTRO_ACTIVO || !consentimiento || !turnstileToken || enviando || exito} className="w-full rounded-xl bg-emerald-700 text-white font-bold py-4 disabled:bg-slate-400 disabled:cursor-not-allowed">{exito ? "Solicitud enviada" : enviando ? "Enviando…" : REGISTRO_ACTIVO ? "Solicitar tarjeta física" : "Registro próximamente disponible"}</button>
        </form>
      </section>
      <p className="text-center text-white/60 text-sm mt-6 flex justify-center gap-2 items-center"><ShieldCheck size={16}/> Tu información requiere tratamiento protegido.</p>
    </div>
  </main>
}
