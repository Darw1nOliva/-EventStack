import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, doc, writeBatch, serverTimestamp } from 'firebase/firestore';
import { ref, uploadBytes } from 'firebase/storage';
import { Turnstile } from '@marsidev/react-turnstile';
import { QrCode, Upload, X, AlertTriangle, ShieldCheck, CheckCircle2 } from 'lucide-react';
import { db, storage } from '../config/firebase';
import { sha256Hex } from '../utils/hashHelper';
import QrTicketCard from '../components/QrTicketCard';

const COUNTRY_CODES = [
  { code: '+504', label: 'HN (+504)' },
  { code: '+502', label: 'GT (+502)' },
  { code: '+503', label: 'SV (+503)' },
  { code: '+505', label: 'NI (+505)' },
  { code: '+506', label: 'CR (+506)' },
  { code: '+507', label: 'PA (+507)' },
  { code: '+52', label: 'MX (+52)' },
  { code: '+1', label: 'US (+1)' },
];

const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export default function PublicRegistration() {
  const eventName = import.meta.env.VITE_EVENT_NAME || 'EventStack 2026';
  const eventOrg = import.meta.env.VITE_EVENT_ORG || 'Organización Anfitriona';
  const turnstileSiteKey = import.meta.env.VITE_TURNSTILE_SITE_KEY || '';

  const [form, setForm] = useState({
    nombre: '',
    apellido: '',
    correo: '',
    codigoPais: '+504',
    telefono: '',
    edad: '',
    iglesiaNombre: '',
    iglesiaCiudad: '',
    paisOrigen: 'Honduras',
    esPastor: false,
    requiereHospedaje: false,
    referenciaPago: '',
    aceptoTerminos: false,
  });

  const [receiptFile, setReceiptFile] = useState(null);
  const [receiptPreview, setReceiptPreview] = useState(null);
  const [turnstileToken, setTurnstileToken] = useState(turnstileSiteKey ? '' : 'dev-bypass');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [createdAttendee, setCreatedAttendee] = useState(null);

  const handleFileChange = (e) => {
    setErrorMsg('');
    const file = e.target.files?.[0];
    if (!file) return;

    // Remediación F-05: bloquear SVG y validar tamaño máximo
    if (!ALLOWED_MIME_TYPES.includes(file.type)) {
      setErrorMsg('Formato no permitido. Solo se aceptan imágenes JPG, PNG o WEBP.');
      e.target.value = '';
      return;
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      setErrorMsg('La imagen del comprobante excede el límite máximo de 5 MB.');
      e.target.value = '';
      return;
    }

    setReceiptFile(file);
    const previewUrl = URL.createObjectURL(file);
    setReceiptPreview(previewUrl);
  };

  const clearReceipt = () => {
    if (receiptPreview) URL.revokeObjectURL(receiptPreview);
    setReceiptFile(null);
    setReceiptPreview(null);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    const cleanEmail = form.correo.trim().toLowerCase();
    const cleanPhone = form.telefono.replace(/\D/g, '');
    const numericAge = Number(form.edad);

    if (cleanPhone.length < 6 || cleanPhone.length > 15) {
      setErrorMsg('Ingresa un número de WhatsApp válido (entre 6 y 15 dígitos).');
      return;
    }
    if (!form.aceptoTerminos) {
      setErrorMsg('Debes aceptar los Términos y Condiciones para inscribirte.');
      return;
    }
    if (turnstileSiteKey && !turnstileToken) {
      setErrorMsg('Completa la verificación de seguridad ("No soy un robot") antes de enviar.');
      return;
    }

    setSubmitting(true);
    try {
      // 1. Pre-generar ID único de inscripción
      const inscripcionRef = doc(collection(db, 'inscripciones'));
      const inscripcionId = inscripcionRef.id;

      // 2. Subir comprobante opcional a Firebase Storage (si el usuario adjuntó imagen)
      let comprobantePath = '';
      if (receiptFile) {
        const ext = receiptFile.type === 'image/png' ? 'png' : receiptFile.type === 'image/webp' ? 'webp' : 'jpg';
        comprobantePath = `comprobantes/${inscripcionId}/comprobante_${Date.now()}.${ext}`;
        const storageRef = ref(storage, comprobantePath);
        await uploadBytes(storageRef, receiptFile, { contentType: receiptFile.type });
      }

      // 3. Calcular hashes SHA-256 para el índice anti-duplicados (F-08)
      const emailHash = await sha256Hex(`correo:${cleanEmail}`);
      const phoneHash = await sha256Hex(`tel:${form.codigoPais}${cleanPhone}`);

      // 4. Escritura atómica en Firestore (si correo o teléfono ya existen, rechaza todo)
      const batch = writeBatch(db);
      const nowServer = serverTimestamp();

      const payload = {
        nombre: form.nombre.trim(),
        apellido: form.apellido.trim(),
        correo: cleanEmail,
        codigoPais: form.codigoPais,
        telefono: cleanPhone,
        edad: numericAge,
        iglesiaNombre: form.iglesiaNombre.trim(),
        iglesiaCiudad: form.iglesiaCiudad.trim(),
        paisOrigen: form.paisOrigen.trim(),
        esPastor: Boolean(form.esPastor),
        requiereHospedaje: Boolean(form.requiereHospedaje),
        aceptoTerminos: true,
        referenciaPago: form.referenciaPago.trim(),
        comprobantePath,
        estadoPago: 'pendiente',
        montoPagado: 0,
        moneda: '',
        precioAplicadoId: '',
        conceptoPrecio: '',
        verificadoPor: '',
        fechaVerificacionPago: null,
        estadoNotificacion: 'pendiente',
        asistio: false,
        fechaHoraCheckin: null,
        registradoPor: '',
        fechaRegistro: nowServer,
      };

      batch.set(inscripcionRef, payload);
      batch.set(doc(db, 'indice_duplicados', emailHash), {
        tipo: 'correo',
        fechaRegistro: nowServer,
      });
      batch.set(doc(db, 'indice_duplicados', phoneHash), {
        tipo: 'telefono',
        fechaRegistro: nowServer,
      });

      await batch.commit();

      setCreatedAttendee({ id: inscripcionId, ...payload });
      clearReceipt();
    } catch (err) {
      console.error('Error al registrar inscripción:', err);
      if (err?.code === 'permission-denied') {
        // Remediación F-08: mensaje genérico sin filtrar datos de terceros
        setErrorMsg(
          'Ya existe una inscripción asociada a este correo o teléfono, o los datos no son válidos. Si necesitas ayuda con tu pase, contacta al equipo organizador.'
        );
      } else {
        setErrorMsg('Ocurrió un error al guardar tu inscripción. Verifica tu conexión e intenta nuevamente.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F6FA] py-8 px-4 sm:px-6">
      <div className="max-w-3xl mx-auto">
        <div className="text-center mb-7">
          <span className="inline-block px-3 py-1 rounded-full bg-blue-50 text-[#4880FF] text-xs font-bold uppercase tracking-wider mb-2">
            {eventOrg}
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
            Inscripción — {eventName}
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Completa tus datos para generar tu Pase Digital QR al instante.
          </p>
        </div>

        {createdAttendee ? (
          <div className="space-y-6">
            <div className="text-center">
              <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-600 mb-2">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <h2 className="text-xl font-extrabold text-slate-900">¡Inscripción Registrada!</h2>
            </div>

            <QrTicketCard attendee={createdAttendee} />

            <div className="text-center">
              <button
                type="button"
                onClick={() => {
                  setCreatedAttendee(null);
                  setForm({
                    nombre: '',
                    apellido: '',
                    correo: '',
                    codigoPais: '+504',
                    telefono: '',
                    edad: '',
                    iglesiaNombre: '',
                    iglesiaCiudad: '',
                    paisOrigen: 'Honduras',
                    esPastor: false,
                    requiereHospedaje: false,
                    referenciaPago: '',
                    aceptoTerminos: false,
                  });
                }}
                className="text-sm font-semibold text-[#4880FF] hover:underline"
              >
                + Registrar a otra persona
              </button>
            </div>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="bg-white rounded-2xl shadow-sm border border-slate-200/80 p-6 sm:p-8 space-y-6"
          >
            {errorMsg && (
              <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div>
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-4">
                1. Información Personal
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Nombre *</label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    value={form.nombre}
                    onChange={(e) => setForm({ ...form, nombre: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white focus:border-[#4880FF] outline-none text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Apellido *</label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    value={form.apellido}
                    onChange={(e) => setForm({ ...form, apellido: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white focus:border-[#4880FF] outline-none text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Correo Electrónico *</label>
                  <input
                    type="email"
                    required
                    maxLength={120}
                    value={form.correo}
                    onChange={(e) => setForm({ ...form, correo: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white focus:border-[#4880FF] outline-none text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Teléfono WhatsApp *</label>
                  <div className="flex gap-2">
                    <select
                      value={form.codigoPais}
                      onChange={(e) => setForm({ ...form, codigoPais: e.target.value })}
                      className="w-32 px-2.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white focus:border-[#4880FF] outline-none text-sm"
                    >
                      {COUNTRY_CODES.map((c) => (
                        <option key={c.code} value={c.code}>{c.label}</option>
                      ))}
                    </select>
                    <input
                      type="tel"
                      required
                      value={form.telefono}
                      onChange={(e) => setForm({ ...form, telefono: e.target.value.replace(/\D/g, '') })}
                      placeholder="Solo dígitos"
                      className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white focus:border-[#4880FF] outline-none text-sm"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Edad *</label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={120}
                    value={form.edad}
                    onChange={(e) => setForm({ ...form, edad: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white focus:border-[#4880FF] outline-none text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Iglesia / Ministerio *</label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={120}
                    value={form.iglesiaNombre}
                    onChange={(e) => setForm({ ...form, iglesiaNombre: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white focus:border-[#4880FF] outline-none text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Ciudad *</label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    value={form.iglesiaCiudad}
                    onChange={(e) => setForm({ ...form, iglesiaCiudad: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white focus:border-[#4880FF] outline-none text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">País de Origen *</label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    value={form.paisOrigen}
                    onChange={(e) => setForm({ ...form, paisOrigen: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white focus:border-[#4880FF] outline-none text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-5">
                <label className="flex items-center gap-3 p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-blue-50/40 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.esPastor}
                    onChange={(e) => setForm({ ...form, esPastor: e.target.checked })}
                    className="w-4 h-4 rounded text-[#4880FF]"
                  />
                  <div>
                    <span className="block text-sm font-semibold text-slate-800">¿Es Pastor?</span>
                    <span className="block text-xs text-slate-500">Protocolo especial en puerta</span>
                  </div>
                </label>

                <label className="flex items-center gap-3 p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-blue-50/40 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.requiereHospedaje}
                    onChange={(e) => setForm({ ...form, requiereHospedaje: e.target.checked })}
                    className="w-4 h-4 rounded text-[#4880FF]"
                  />
                  <div>
                    <span className="block text-sm font-semibold text-slate-800">¿Requiere Hospedaje?</span>
                    <span className="block text-xs text-slate-500">Logística de estadía</span>
                  </div>
                </label>
              </div>
            </div>

            <hr className="border-slate-100" />

            <div>
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                2. Comprobante de Pago (Opcional)
              </h2>
              <p className="text-xs text-slate-500 mb-4">
                Si ya realizaste tu depósito o transferencia, adjunta la foto aquí. La validación final será realizada internamente por el área de Facturación.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Foto del Comprobante (JPG, PNG o WEBP • Máx 5MB)
                  </label>
                  <label className="flex flex-col items-center justify-center w-full h-32 border-2 border-dashed border-slate-300 rounded-xl bg-slate-50/70 hover:border-[#4880FF] cursor-pointer p-3 text-center">
                    <Upload className="w-6 h-6 text-[#4880FF] mb-1.5" />
                    <span className="text-xs font-semibold text-slate-700">
                      {receiptFile ? 'Cambiar imagen' : 'Seleccionar comprobante'}
                    </span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleFileChange}
                      className="hidden"
                    />
                  </label>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Número de Referencia (Opcional)
                    </label>
                    <input
                      type="text"
                      maxLength={80}
                      value={form.referenciaPago}
                      onChange={(e) => setForm({ ...form, referenciaPago: e.target.value })}
                      placeholder="Ej. DEP-88412"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white focus:border-[#4880FF] outline-none text-sm font-mono"
                    />
                  </div>

                  {receiptPreview && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-2 flex items-center gap-3">
                      <img
                        src={receiptPreview}
                        alt="Vista previa"
                        className="w-14 h-14 object-cover rounded-lg border border-slate-200"
                      />
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-bold text-emerald-700">Imagen lista</p>
                        <p className="text-[11px] text-slate-500 truncate">{receiptFile?.name}</p>
                      </div>
                      <button
                        type="button"
                        onClick={clearReceipt}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <hr className="border-slate-100" />

            {/* Verificación anti-robots Cloudflare Turnstile */}
            {turnstileSiteKey && (
              <div className="flex justify-center">
                <Turnstile
                  siteKey={turnstileSiteKey}
                  onSuccess={(token) => setTurnstileToken(token)}
                  onExpire={() => setTurnstileToken('')}
                  onError={() => setTurnstileToken('')}
                />
              </div>
            )}

            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                required
                checked={form.aceptoTerminos}
                onChange={(e) => setForm({ ...form, aceptoTerminos: e.target.checked })}
                className="w-4 h-4 mt-0.5 rounded text-[#4880FF]"
              />
              <span className="text-xs text-slate-600 leading-relaxed">
                Acepto los <strong>Términos y Condiciones</strong> y autorizo el uso de mis datos para logística del evento y confirmación por WhatsApp.
              </span>
            </label>

            <button
              type="submit"
              disabled={submitting || (Boolean(turnstileSiteKey) && !turnstileToken)}
              className="w-full bg-[#4880FF] hover:bg-blue-600 disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-bold py-3.5 px-6 rounded-xl shadow-sm transition-all flex items-center justify-center gap-2"
            >
              <QrCode className="w-5 h-5" />
              {submitting ? 'Guardando inscripción...' : 'Completar Inscripción y Generar Pase QR'}
            </button>
          </form>
        )}

        <div className="mt-8 text-center">
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-slate-700"
          >
            <ShieldCheck className="w-4 h-4" />
            Acceso Exclusivo Equipo Organizador
          </Link>
        </div>
      </div>
    </div>
  );
}