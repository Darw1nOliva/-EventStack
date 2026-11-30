import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { collection, doc, onSnapshot, runTransaction, serverTimestamp } from 'firebase/firestore';
import { Camera, CameraOff, Search, CheckCircle2, XCircle, AlertTriangle, ScanLine } from 'lucide-react';
import { db } from '../config/firebase';
import { useAuth } from '../context/AuthContext';
import AppShell from '../components/AppShell';
import { formatMoney } from '../utils/currencies';

export default function GateScanner() {
  const { profile } = useAuth();
  const [registrants, setRegistrants] = useState([]);
  const [manualQuery, setManualQuery] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [scanResult, setScanResult] = useState(null);

  const scannerRef = useRef(null);
  const processingRef = useRef(false);

  useEffect(() => {
    const unsub = onSnapshot(collection(db, 'inscripciones'), (snap) => {
      setRegistrants(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });
    return () => unsub();
  }, []);

  // Limpiar cámara al salir de la pantalla
  useEffect(() => {
    return () => {
      if (scannerRef.current) {
        scannerRef.current.stop().catch(() => {});
        scannerRef.current = null;
      }
    };
  }, []);

  // Remediación F-07: Transacción atómica anti-TOCTOU
  const processCheckIn = async (inscripcionId) => {
    const cleanId = String(inscripcionId || '').trim();
    if (!cleanId || processingRef.current) return;
    processingRef.current = true;

    try {
      const docRef = doc(db, 'inscripciones', cleanId);
      const outcome = await runTransaction(db, async (tx) => {
        const snap = await tx.get(docRef);
        if (!snap.exists()) {
          return { status: 'not_found', id: cleanId };
        }

        const data = { id: snap.id, ...snap.data() };
        if (data.asistio === true) {
          return { status: 'duplicate', attendee: data };
        }

        // Actualiza EXCLUSIVAMENTE los 3 campos permitidos por isValidGateCheckin()
        tx.update(docRef, {
          asistio: true,
          fechaHoraCheckin: serverTimestamp(),
          registradoPor: profile?.nombre || 'Staff Puerta',
        });

        return {
          status: 'authorized',
          attendee: { ...data, asistio: true, registradoPor: profile?.nombre || 'Staff Puerta' },
        };
      });

      setScanResult(outcome);
    } catch (err) {
      console.error('Error en transacción check-in:', err);
      setScanResult({ status: 'error', message: 'Error de conexión al validar el pase.' });
    } finally {
      setTimeout(() => {
        processingRef.current = false;
      }, 1500);
    }
  };

  const startCamera = async () => {
    setCameraError('');
    try {
      const html5Qr = new Html5Qrcode('qr-reader-region');
      scannerRef.current = html5Qr;
      await html5Qr.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 240, height: 240 } },
        (decodedText) => {
          processCheckIn(decodedText);
        },
        () => {}
      );
      setCameraActive(true);
    } catch (err) {
      console.error('Error iniciando cámara:', err);
      setCameraError('No se pudo abrir la cámara. Verifica los permisos HTTPS del navegador.');
    }
  };

  const stopCamera = async () => {
    if (scannerRef.current) {
      await scannerRef.current.stop().catch(() => {});
      scannerRef.current = null;
    }
    setCameraActive(false);
  };

  const manualMatches = useMemo(() => {
    if (!manualQuery.trim()) return [];
    const q = manualQuery.toLowerCase();
    return registrants
      .filter((r) => `${r.nombre} ${r.apellido}`.toLowerCase().includes(q) || r.id.toLowerCase().includes(q))
      .slice(0, 6);
  }, [registrants, manualQuery]);

  const formatTimestamp = (ts) => {
    if (!ts) return 'recién registrado';
    if (typeof ts.toDate === 'function') {
      return ts.toDate().toLocaleTimeString('es-HN', { hour: '2-digit', minute: '2-digit' });
    }
    return String(ts);
  };

  return (
    <AppShell>
      <div className="max-w-2xl mx-auto space-y-5">
        <div className="text-center">
          <h1 className="text-2xl font-extrabold text-slate-900">Escáner QR en Puerta</h1>
          <p className="text-xs text-slate-500 mt-1">
            Validación atómica en tiempo real contra ingresos duplicados.
          </p>
        </div>

        {/* Resultado de Alto Contraste */}
        {scanResult && (
          <div
            className={`rounded-3xl p-6 shadow-lg border-2 text-white ${
              scanResult.status === 'authorized'
                ? 'bg-emerald-600 border-emerald-300'
                : scanResult.status === 'duplicate'
                ? 'bg-rose-600 border-rose-300'
                : 'bg-amber-500 border-amber-300'
            }`}
          >
            <div className="text-center">
              {scanResult.status === 'authorized' && <CheckCircle2 className="w-14 h-14 mx-auto mb-2" />}
              {scanResult.status === 'duplicate' && <XCircle className="w-14 h-14 mx-auto mb-2" />}
              {(scanResult.status === 'not_found' || scanResult.status === 'error') && (
                <AlertTriangle className="w-14 h-14 mx-auto mb-2" />
              )}

              <h2 className="text-2xl font-black uppercase">
                {scanResult.status === 'authorized'
                  ? 'ACCESO AUTORIZADO'
                  : scanResult.status === 'duplicate'
                  ? '¡ALERTA! CÓDIGO DUPLICADO'
                  : 'CÓDIGO NO VÁLIDO'}
              </h2>
              {scanResult.status === 'duplicate' && (
                <p className="text-sm font-bold mt-1">
                  Ya ingresó a las {formatTimestamp(scanResult.attendee?.fechaHoraCheckin)} (por {scanResult.attendee?.registradoPor})
                </p>
              )}
              {scanResult.status === 'not_found' && (
                <p className="text-sm font-bold mt-1">No existe ningún registro con ID "{scanResult.id}".</p>
              )}
            </div>

            {scanResult.attendee && (
              <div className="mt-5 bg-white text-slate-900 rounded-2xl p-4 space-y-3">
                <div>
                  <h3 className="text-xl font-extrabold">
                    {scanResult.attendee.nombre} {scanResult.attendee.apellido}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {scanResult.attendee.iglesiaNombre} • {scanResult.attendee.paisOrigen}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {scanResult.attendee.esPastor && (
                    <span className="px-3.5 py-1.5 rounded-xl text-xs font-black bg-indigo-600 text-white">
                      ES PASTOR
                    </span>
                  )}
                  {scanResult.attendee.requiereHospedaje && (
                    <span className="px-3.5 py-1.5 rounded-xl text-xs font-black bg-cyan-600 text-white">
                      TIENE HOSPEDAJE
                    </span>
                  )}
                  <span
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-black ${
                      scanResult.attendee.estadoPago === 'pagado'
                        ? 'bg-emerald-100 text-emerald-800'
                        : scanResult.attendee.estadoPago === 'exonerado'
                        ? 'bg-purple-100 text-purple-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {scanResult.attendee.estadoPago === 'pagado'
                      ? `PAGADO: ${formatMoney(scanResult.attendee.montoPagado, scanResult.attendee.moneda)}`
                      : scanResult.attendee.estadoPago === 'exonerado'
                      ? 'EXONERADO ($0)'
                      : 'PAGO PENDIENTE'}
                  </span>
                </div>
              </div>
            )}

            <button
              onClick={() => setScanResult(null)}
              className="mt-4 w-full py-2.5 rounded-xl bg-white text-slate-900 font-black text-xs uppercase"
            >
              Listo / Siguiente Asistente
            </button>
          </div>
        )}

        {/* Visor de Cámara Real (html5-qrcode) */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-slate-500 flex items-center gap-1.5">
              <ScanLine className="w-4 h-4 text-[#4880FF]" /> Cámara QR
            </span>
            {!cameraActive ? (
              <button
                onClick={startCamera}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#4880FF] text-white text-xs font-bold"
              >
                <Camera className="w-4 h-4" /> Activar Cámara
              </button>
            ) : (
              <button
                onClick={stopCamera}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold"
              >
                <CameraOff className="w-4 h-4" /> Detener Cámara
              </button>
            )}
          </div>

          {cameraError && (
            <div className="p-3 rounded-xl bg-rose-50 text-rose-700 text-xs font-bold">{cameraError}</div>
          )}

          <div id="qr-reader-region" className="w-full rounded-xl overflow-hidden bg-slate-900 min-h-[220px]" />
        </div>

        {/* Búsqueda Manual */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-3">
          <label className="block text-xs font-bold uppercase text-slate-500">
            Búsqueda Manual (Nombre o ID)
          </label>
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={manualQuery}
              onChange={(e) => setManualQuery(e.target.value)}
              placeholder="Escribe nombre o ID de pase..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm"
            />
          </div>

          {manualMatches.length > 0 && (
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
              {manualMatches.map((m) => (
                <div key={m.id} className="p-3 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-slate-900">{m.nombre} {m.apellido}</p>
                    <p className="text-xs text-slate-500">{m.iglesiaNombre} • {m.id}</p>
                  </div>
                  <button
                    onClick={() => {
                      processCheckIn(m.id);
                      setManualQuery('');
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                      m.asistio ? 'bg-rose-100 text-rose-700' : 'bg-emerald-600 text-white'
                    }`}
                  >
                    {m.asistio ? 'Ya ingresó' : 'Validar Entrada'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}