import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  collection,
  query,
  where,
  limit,
  onSnapshot,
  doc,
  writeBatch,
  serverTimestamp,
} from 'firebase/firestore';
import { ref, uploadBytes } from 'firebase/storage';
import { db, storage, isStorageEnabled } from '../config/firebase';
import { sha256Text } from '../utils/hashHelper';
import { drawQrToCanvas, downloadEventPassPng } from '../utils/qrGenerator';
import EventHeroCover from '../components/EventHeroCover';
import TurnstileWidget from '../components/TurnstileWidget';
import {
  Calendar,
  CheckCircle2,
  AlertCircle,
  LogIn,
  Loader2,
  Upload,
  QrCode,
  Download,
  Copy,
  Check,
} from 'lucide-react';

const COUNTRY_CODES = [
  { code: '+504', label: 'HN (+504)' },
  { code: '+502', label: 'GT (+502)' },
  { code: '+503', label: 'SV (+503)' },
  { code: '+505', label: 'NI (+505)' },
  { code: '+506', label: 'CR (+506)' },
  { code: '+507', label: 'PA (+507)' },
  { code: '+52', label: 'MX (+52)' },
  { code: '+1', label: 'US/CA (+1)' },
];

const INITIAL_FORM = {
  nombre: '',
  apellido: '',
  correo: '',
  codigoPais: '+504',
  telefono: '',
  edad: '',
  genero: '',
  iglesiaNombre: '',
  iglesiaCiudad: '',
  paisOrigen: 'Honduras',
  esPastor: false,
  requiereHospedaje: false,
  referenciaPago: '',
  aceptoTerminos: false,
};

export default function PublicRegistration() {
  const [activeEvent, setActiveEvent] = useState(null);
  const [loadingEvent, setLoadingEvent] = useState(true);

  const [form, setForm] = useState(INITIAL_FORM);
  const [receiptFile, setReceiptFile] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [submittedRecord, setSubmittedRecord] = useState(null);
  const [copiedCode, setCopiedCode] = useState(false);

  // Referencia al canvas del código QR generado tras el registro
  const qrCanvasRef = useRef(null);

  // Controles anti-bot: Cloudflare Turnstile + campo honeypot + tiempo mínimo de llenado
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);
  const [honeypot, setHoneypot] = useState('');
  const formLoadedAtRef = useRef(Date.now());

  useEffect(() => {
    const q = query(
      collection(db, 'eventos'),
      where('estado', '==', 'activo'),
      limit(1)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        if (!snapshot.empty) {
          const docSnap = snapshot.docs[0];
          setActiveEvent({ id: docSnap.id, ...docSnap.data() });
          formLoadedAtRef.current = Date.now();
        } else {
          setActiveEvent(null);
        }
        setLoadingEvent(false);
      },
      (err) => {
        console.error('Error cargando evento activo:', err);
        setActiveEvent(null);
        setLoadingEvent(false);
      }
    );

    return () => unsubscribe();
  }, []);

  // Dibuja el código QR en el canvas apenas se confirme la inscripción
  useEffect(() => {
    if (submittedRecord?.id && qrCanvasRef.current) {
      try {
        drawQrToCanvas(qrCanvasRef.current, submittedRecord.id, {
          pixelSize: 220,
          quietZone: 4,
          darkColor: '#000000',
          lightColor: '#FFFFFF',
        });
      } catch (err) {
        console.error('Error dibujando código QR:', err);
      }
    }
  }, [submittedRecord]);

  const handleCopyCode = async () => {
    if (!submittedRecord?.id) return;
    try {
      await navigator.clipboard.writeText(submittedRecord.id);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2500);
    } catch {
      // Ignorar si el navegador bloquea el portapapeles
    }
  };

  const handleDownloadPass = () => {
    if (!submittedRecord?.id) return;
    downloadEventPassPng({
      registrationId: submittedRecord.id,
      eventName: submittedRecord.eventoNombre,
      participantName: `${submittedRecord.nombre} ${submittedRecord.apellido}`.trim(),
      churchName: `${submittedRecord.iglesiaNombre} (${submittedRecord.iglesiaCiudad})`,
    });
  };

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setForm((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }));
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) {
      setReceiptFile(null);
      return;
    }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setErrorMsg('El comprobante debe ser una imagen JPG, PNG o WEBP.');
      e.target.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setErrorMsg('La imagen no debe superar los 5 MB.');
      e.target.value = '';
      return;
    }
    setErrorMsg('');
    setReceiptFile(file);
  };

  const validateForm = () => {
    const nombre = form.nombre.trim();
    const apellido = form.apellido.trim();
    const correo = form.correo.trim().toLowerCase();
    const telefono = form.telefono.replace(/\D/g, '');
    const edadNum = Number(form.edad);

    if (nombre.length < 2 || nombre.length > 80) {
      return 'Ingresa tu nombre completo (mínimo 2 caracteres).';
    }
    if (apellido.length < 2 || apellido.length > 80) {
      return 'Ingresa tu apellido (mínimo 2 caracteres).';
    }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(correo)) {
      return 'Ingresa un correo electrónico válido.';
    }
    if (!/^[0-9]{6,15}$/.test(telefono)) {
      return 'Ingresa un número de teléfono válido (solo dígitos, 6 a 15 números).';
    }
    if (!Number.isFinite(edadNum) || edadNum < 1 || edadNum > 120) {
      return 'Ingresa una edad válida entre 1 y 120 años.';
    }
    if (!['femenino', 'masculino'].includes(form.genero)) {
      return 'Selecciona si tu género es Femenino o Masculino.';
    }
    if (form.iglesiaNombre.trim().length < 2) {
      return 'Ingresa el nombre de tu iglesia o congregación.';
    }
    if (form.iglesiaCiudad.trim().length < 2) {
      return 'Ingresa la ciudad de tu iglesia.';
    }
    if (form.paisOrigen.trim().length < 2) {
      return 'Ingresa tu país de origen.';
    }
    if (!form.aceptoTerminos) {
      return 'Debes confirmar que los datos proporcionados son correctos.';
    }
    if (!turnstileToken) {
      return 'Completa la verificación de seguridad ("Verifica que eres humano") antes de enviar.';
    }
    return null;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    // Bloqueo silencioso si un bot rellena el campo trampa (honeypot)
    if (honeypot.trim() !== '') {
      return;
    }

    // Bloqueo si el envío ocurre en menos de 2.5 segundos desde la carga
    if (Date.now() - formLoadedAtRef.current < 2500) {
      setErrorMsg('Por favor tómate un momento para revisar tus datos antes de enviar.');
      return;
    }

    if (!activeEvent) {
      setErrorMsg('No hay un evento activo disponible para inscripción en este momento.');
      return;
    }

    const validationError = validateForm();
    if (validationError) {
      setErrorMsg(validationError);
      return;
    }

    setSubmitting(true);
    try {
      const nombreClean = form.nombre.trim();
      const apellidoClean = form.apellido.trim();
      const correoClean = form.correo.trim().toLowerCase();
      const telefonoClean = form.telefono.replace(/\D/g, '');
      const iglesiaNombreClean = form.iglesiaNombre.trim();
      const iglesiaCiudadClean = form.iglesiaCiudad.trim();
      const paisOrigenClean = form.paisOrigen.trim();
      const referenciaClean = form.referenciaPago.trim();

      const emailHash = await sha256Text(`${activeEvent.id}:correo:${correoClean}`);
      const phoneHash = await sha256Text(
        `${activeEvent.id}:telefono:${form.codigoPais}${telefonoClean}`
      );

      const inscripcionRef = doc(collection(db, 'inscripciones'));
      let uploadedPath = '';

      if (isStorageEnabled && storage && receiptFile) {
        const cleanFileName = receiptFile.name
          .replace(/[^a-zA-Z0-9._-]/g, '_')
          .slice(-80);
        uploadedPath = `comprobantes/${inscripcionRef.id}/${Date.now()}_${cleanFileName}`;
        const storageRef = ref(storage, uploadedPath);
        await uploadBytes(storageRef, receiptFile);
      }

      const batch = writeBatch(db);

      batch.set(doc(db, 'indice_duplicados', emailHash), {
        tipo: 'correo',
        eventoId: activeEvent.id,
        fechaRegistro: serverTimestamp(),
      });

      batch.set(doc(db, 'indice_duplicados', phoneHash), {
        tipo: 'telefono',
        eventoId: activeEvent.id,
        fechaRegistro: serverTimestamp(),
      });

      const payload = {
        eventoId: activeEvent.id,
        eventoNombre: activeEvent.nombreEvento,
        eventoFechaInicio: activeEvent.fechaInicio,
        eventoFechaFin: activeEvent.fechaFin,
        nombre: nombreClean,
        apellido: apellidoClean,
        correo: correoClean,
        codigoPais: form.codigoPais,
        telefono: telefonoClean,
        edad: Number(form.edad),
        genero: form.genero,
        iglesiaNombre: iglesiaNombreClean,
        iglesiaCiudad: iglesiaCiudadClean,
        paisOrigen: paisOrigenClean,
        esPastor: Boolean(form.esPastor),
        requiereHospedaje: Boolean(form.requiereHospedaje),
        aceptoTerminos: true,
        referenciaPago: referenciaClean,
        comprobantePath: uploadedPath,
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
        fechaRegistro: serverTimestamp(),
      };

      batch.set(inscripcionRef, payload);
      await batch.commit();

      setSubmittedRecord({
        id: inscripcionRef.id,
        ...payload,
      });
      setForm(INITIAL_FORM);
      setReceiptFile(null);
      setTurnstileToken('');
      setTurnstileResetKey((k) => k + 1);
    } catch (err) {
      console.error('Error al registrar inscripción:', err);
      setTurnstileToken('');
      setTurnstileResetKey((k) => k + 1);

      if (err?.code === 'permission-denied') {
        setErrorMsg(
          'Ya existe una inscripción registrada con este correo o teléfono para este evento, o el formulario fue cerrado.'
        );
      } else {
        setErrorMsg(
          'No se pudo completar tu inscripción. Verifica tu conexión e inténtalo nuevamente.'
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F6F8] text-[#1D2935] flex flex-col">
      <header className="bg-white border-b border-[#E5E9EE] sticky top-0 z-30">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#203B50] flex items-center justify-center text-white">
              <QrCode className="w-4 h-4" />
            </div>
            <span
              style={{ fontFamily: "'Manrope', sans-serif" }}
              className="font-extrabold text-base tracking-tight text-[#1D2935]"
            >
              eventosAD
            </span>
          </div>

          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-[#E5E9EE] bg-white hover:bg-slate-50 text-xs font-semibold text-[#1D2935] transition-colors"
          >
            <LogIn className="w-3.5 h-3.5 text-[#203B50]" />
            Iniciar Sesión
          </Link>
        </div>
      </header>

      {loadingEvent ? (
        <main className="flex-1 flex items-center justify-center p-8">
          <div className="flex items-center gap-2.5 text-sm text-[#687786]">
            <Loader2 className="w-5 h-5 animate-spin text-[#203B50]" />
            Cargando información del evento...
          </div>
        </main>
      ) : !activeEvent ? (
        <main className="flex-1 flex items-center justify-center px-4 py-16">
          <div className="max-w-md w-full bg-white rounded-[12px] border border-[#E5E9EE] p-8 text-center shadow-xs space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-[#203B50]/10 text-[#203B50] flex items-center justify-center mx-auto">
              <Calendar className="w-6 h-6" />
            </div>
            <h1
              style={{ fontFamily: "'Manrope', sans-serif" }}
              className="text-xl font-extrabold text-[#1D2935]"
            >
              No hay eventos abiertos en este momento
            </h1>
            <p className="text-sm text-[#687786] leading-relaxed">
              Actualmente no tenemos un formulario de inscripción publicado. Mantente atento a nuestras próximas fechas programadas.
            </p>
            <div className="pt-2">
              <Link
                to="/login"
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#203B50] hover:bg-[#192f40] text-white text-xs font-semibold transition-colors"
              >
                <LogIn className="w-3.5 h-3.5" />
                Iniciar Sesión
              </Link>
            </div>
          </div>
        </main>
      ) : (
        <div className="flex-1 pb-16">
          <EventHeroCover evento={activeEvent} />

          <main className="max-w-[720px] mx-auto px-4 sm:px-6 mt-8 sm:mt-10">
            {submittedRecord ? (
              <div className="bg-white rounded-[12px] border border-[#E5E9EE] p-6 sm:p-8 shadow-xs space-y-6">
                <div className="flex items-start gap-3.5">
                  <div className="w-10 h-10 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                  <div>
                    <h2
                      style={{ fontFamily: "'Manrope', sans-serif" }}
                      className="text-xl font-extrabold text-[#1D2935]"
                    >
                      ¡Inscripción registrada con éxito!
                    </h2>
                    <p className="text-sm text-[#687786] mt-1">
                      Hemos recibido tus datos para{' '}
                      <strong>{submittedRecord.eventoNombre}</strong>. Presenta o
                      descarga este <strong>código QR</strong> en recepción para
                      agilizar tu ingreso.
                    </p>
                  </div>
                </div>

                {/* Tarjeta con Código QR Escaneable */}
                <div className="flex flex-col items-center justify-center bg-[#F4F6F8] rounded-xl p-6 border border-[#E5E9EE] space-y-3">
                  <div className="bg-white p-3 rounded-xl border border-[#E5E9EE] shadow-xs">
                    <canvas
                      ref={qrCanvasRef}
                      aria-label={`Código QR de registro ${submittedRecord.id}`}
                      className="block w-[200px] h-[200px]"
                    />
                  </div>

                  <div className="text-center space-y-1">
                    <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#687786]">
                      Código de registro
                    </span>
                    <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white border border-[#E5E9EE]">
                      <span className="font-mono text-xs sm:text-sm font-bold text-[#1D2935] select-all">
                        {submittedRecord.id}
                      </span>
                      <button
                        type="button"
                        onClick={handleCopyCode}
                        title="Copiar código"
                        className="p-1 rounded-md text-[#687786] hover:text-[#203B50] hover:bg-slate-100 transition-colors"
                      >
                        {copiedCode ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleDownloadPass}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-colors"
                  >
                    <Download className="w-4 h-4" />
                    Descargar Pase QR (PNG)
                  </button>
                </div>

                {/* Resumen de datos del participante */}
                <div className="bg-white rounded-xl p-4 border border-[#E5E9EE] space-y-2 text-xs">
                  <div className="flex justify-between gap-2">
                    <span className="text-[#687786]">Participante:</span>
                    <span className="font-semibold text-[#1D2935]">
                      {submittedRecord.nombre} {submittedRecord.apellido}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[#687786]">Género:</span>
                    <span className="font-semibold text-[#1D2935] capitalize">
                      {submittedRecord.genero}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[#687786]">Iglesia:</span>
                    <span className="font-semibold text-[#1D2935]">
                      {submittedRecord.iglesiaNombre} (
                      {submittedRecord.iglesiaCiudad})
                    </span>
                  </div>
                </div>

                <div className="pt-1 flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setSubmittedRecord(null);
                      formLoadedAtRef.current = Date.now();
                    }}
                    className="px-4 py-2.5 rounded-lg bg-[#203B50] hover:bg-[#192f40] text-white text-xs font-semibold transition-colors"
                  >
                    Registrar otro participante
                  </button>
                </div>
              </div>
            ) : (
              <form
                onSubmit={handleSubmit}
                noValidate
                className="bg-white rounded-[12px] border border-[#E5E9EE] p-6 sm:p-8 shadow-xs space-y-6"
              >
                <div className="border-b border-[#E5E9EE] pb-4">
                  <h2
                    style={{ fontFamily: "'Manrope', sans-serif" }}
                    className="text-xl font-extrabold text-[#1D2935]"
                  >
                    Formulario de inscripción
                  </h2>
                  <p className="text-sm text-[#687786] mt-1">
                    Completa la información solicitada para confirmar tu participación.
                  </p>
                </div>

                {/* Campo trampa invisible (honeypot) contra bots automatizados */}
                <div className="hidden" aria-hidden="true">
                  <label htmlFor="website_url">No llenar este campo</label>
                  <input
                    id="website_url"
                    type="text"
                    name="website_url"
                    tabIndex={-1}
                    autoComplete="off"
                    value={honeypot}
                    onChange={(e) => setHoneypot(e.target.value)}
                  />
                </div>

                {errorMsg && (
                  <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs leading-relaxed">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#1D2935] mb-1.5">
                      Nombre *
                    </label>
                    <input
                      type="text"
                      name="nombre"
                      required
                      maxLength={80}
                      value={form.nombre}
                      onChange={handleChange}
                      placeholder="Ej. Juan Carlos"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E9EE] text-sm focus:outline-none focus:border-[#203B50]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#1D2935] mb-1.5">
                      Apellido *
                    </label>
                    <input
                      type="text"
                      name="apellido"
                      required
                      maxLength={80}
                      value={form.apellido}
                      onChange={handleChange}
                      placeholder="Ej. Pérez López"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E9EE] text-sm focus:outline-none focus:border-[#203B50]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#1D2935] mb-1.5">
                      Correo electrónico *
                    </label>
                    <input
                      type="email"
                      name="correo"
                      required
                      maxLength={120}
                      value={form.correo}
                      onChange={handleChange}
                      placeholder="correo@ejemplo.com"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E9EE] text-sm focus:outline-none focus:border-[#203B50]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#1D2935] mb-1.5">
                      Teléfono / WhatsApp *
                    </label>
                    <div className="flex gap-2">
                      <select
                        name="codigoPais"
                        value={form.codigoPais}
                        onChange={handleChange}
                        aria-label="Código de país"
                        className="px-2.5 py-2.5 rounded-lg border border-[#E5E9EE] text-sm bg-white focus:outline-none focus:border-[#203B50]"
                      >
                        {COUNTRY_CODES.map((c) => (
                          <option key={c.code} value={c.code}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                      <input
                        type="tel"
                        name="telefono"
                        required
                        maxLength={15}
                        value={form.telefono}
                        onChange={handleChange}
                        placeholder="99998888"
                        className="flex-1 min-w-0 px-3.5 py-2.5 rounded-lg border border-[#E5E9EE] text-sm focus:outline-none focus:border-[#203B50]"
                      />
                    </div>
                  </div>
                </div>

                {/* Edad y Género */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#1D2935] mb-1.5">
                      Edad *
                    </label>
                    <input
                      type="number"
                      name="edad"
                      required
                      min={1}
                      max={120}
                      value={form.edad}
                      onChange={handleChange}
                      placeholder="Ej. 28"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E9EE] text-sm focus:outline-none focus:border-[#203B50]"
                    />
                  </div>

                  <div>
                    <span className="block text-xs font-semibold text-[#1D2935] mb-1.5">
                      Género *
                    </span>
                    <div className="grid grid-cols-2 gap-2.5">
                      {[
                        { value: 'femenino', label: 'Femenino' },
                        { value: 'masculino', label: 'Masculino' },
                      ].map((option) => {
                        const selected = form.genero === option.value;
                        return (
                          <label
                            key={option.value}
                            className={`flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg border text-sm font-medium cursor-pointer transition-colors ${
                              selected
                                ? 'border-[#203B50] bg-[#203B50]/5 text-[#203B50] font-semibold'
                                : 'border-[#E5E9EE] bg-white text-[#1D2935] hover:bg-slate-50'
                            }`}
                          >
                            <input
                              type="radio"
                              name="genero"
                              value={option.value}
                              checked={selected}
                              onChange={handleChange}
                              className="sr-only"
                            />
                            <span
                              className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${
                                selected
                                  ? 'border-[#203B50]'
                                  : 'border-slate-300'
                              }`}
                            >
                              {selected && (
                                <span className="w-2 h-2 rounded-full bg-[#203B50]" />
                              )}
                            </span>
                            {option.label}
                          </label>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#1D2935] mb-1.5">
                      Iglesia / Congregación *
                    </label>
                    <input
                      type="text"
                      name="iglesiaNombre"
                      required
                      maxLength={120}
                      value={form.iglesiaNombre}
                      onChange={handleChange}
                      placeholder="Nombre de iglesia"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E9EE] text-sm focus:outline-none focus:border-[#203B50]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#1D2935] mb-1.5">
                      Ciudad *
                    </label>
                    <input
                      type="text"
                      name="iglesiaCiudad"
                      required
                      maxLength={80}
                      value={form.iglesiaCiudad}
                      onChange={handleChange}
                      placeholder="Ej. Tegucigalpa"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E9EE] text-sm focus:outline-none focus:border-[#203B50]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#1D2935] mb-1.5">
                      País de origen *
                    </label>
                    <input
                      type="text"
                      name="paisOrigen"
                      required
                      maxLength={80}
                      value={form.paisOrigen}
                      onChange={handleChange}
                      placeholder="Ej. Honduras"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E9EE] text-sm focus:outline-none focus:border-[#203B50]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <label className="flex items-center gap-3 p-3.5 rounded-lg border border-[#E5E9EE] hover:bg-slate-50/70 cursor-pointer">
                    <input
                      type="checkbox"
                      name="esPastor"
                      checked={form.esPastor}
                      onChange={handleChange}
                      className="w-4 h-4 rounded border-slate-300 text-[#203B50] focus:ring-[#203B50]"
                    />
                    <span className="text-xs font-semibold text-[#1D2935]">
                      Soy Pastor / Ministro acreditado
                    </span>
                  </label>

                  <label className="flex items-center gap-3 p-3.5 rounded-lg border border-[#E5E9EE] hover:bg-slate-50/70 cursor-pointer">
                    <input
                      type="checkbox"
                      name="requiereHospedaje"
                      checked={form.requiereHospedaje}
                      onChange={handleChange}
                      className="w-4 h-4 rounded border-slate-300 text-[#203B50] focus:ring-[#203B50]"
                    />
                    <span className="text-xs font-semibold text-[#1D2935]">
                      Requiero apoyo de hospedaje
                    </span>
                  </label>
                </div>

                <div className="space-y-3 pt-1 border-t border-[#E5E9EE]">
                  <div>
                    <label className="block text-xs font-semibold text-[#1D2935] mb-1.5">
                      Número de referencia / transferencia (opcional)
                    </label>
                    <input
                      type="text"
                      name="referenciaPago"
                      maxLength={80}
                      value={form.referenciaPago}
                      onChange={handleChange}
                      placeholder="Si ya realizaste un depósito, ingresa el número de referencia"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E9EE] text-sm focus:outline-none focus:border-[#203B50]"
                    />
                  </div>

                  {isStorageEnabled && (
                    <div>
                      <label className="block text-xs font-semibold text-[#1D2935] mb-1.5">
                        Comprobante de pago en imagen (opcional, máx. 5 MB)
                      </label>
                      <label className="flex items-center justify-center gap-2 px-4 py-3 rounded-lg border border-dashed border-[#E5E9EE] hover:border-[#203B50] text-xs text-[#687786] cursor-pointer transition-colors">
                        <Upload className="w-4 h-4 text-[#203B50]" />
                        <span>
                          {receiptFile
                            ? receiptFile.name
                            : 'Seleccionar imagen JPG, PNG o WEBP'}
                        </span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          onChange={handleFileChange}
                          className="hidden"
                        />
                      </label>
                    </div>
                  )}
                </div>

                {/* Verificación Humana Cloudflare Turnstile */}
                <TurnstileWidget
                  resetKey={turnstileResetKey}
                  onVerify={(token) => setTurnstileToken(token)}
                  onExpire={() => setTurnstileToken('')}
                  onError={() => setTurnstileToken('')}
                />

                <label className="flex items-start gap-2.5 pt-1 cursor-pointer">
                  <input
                    type="checkbox"
                    name="aceptoTerminos"
                    checked={form.aceptoTerminos}
                    onChange={handleChange}
                    className="w-4 h-4 mt-0.5 rounded border-slate-300 text-[#203B50] focus:ring-[#203B50]"
                  />
                  <span className="text-xs text-[#687786] leading-relaxed">
                    Confirmo que los datos ingresados son verídicos y autorizo su uso exclusivo para la organización y acreditación de este evento. *
                  </span>
                </label>

                <button
                  type="submit"
                  disabled={submitting || !turnstileToken}
                  className="w-full py-3 px-5 rounded-lg bg-[#203B50] hover:bg-[#192f40] disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors shadow-xs"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Enviando inscripción...
                    </>
                  ) : (
                    'Enviar inscripción'
                  )}
                </button>
              </form>
            )}
          </main>
        </div>
      )}
    </div>
  );
}