import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { collection, doc, onSnapshot, orderBy, query, updateDoc } from 'firebase/firestore';
import {
  Users, UserCheck, Home, ScanLine, Search, Download,
  Eye, Upload, CreditCard, MessageCircle, X, CheckCircle2, Clock, Shield,
} from 'lucide-react';
import { db } from '../config/firebase';
import AppShell from '../components/AppShell';
import ReceiptImage from '../components/ReceiptImage';
import { downloadSafeCSV } from '../utils/csvExport';
import { openSafeWhatsApp } from '../utils/whatsappHelper';
import { uploadSafeReceipt } from '../utils/storageHelper';
import { formatMoney } from '../utils/currencies';

function StatusBadge({ status }) {
  if (status === 'pagado') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
        <CheckCircle2 className="w-3.5 h-3.5" /> Pagado
      </span>
    );
  }
  if (status === 'exonerado') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-purple-50 text-purple-700 border border-purple-200">
        <Shield className="w-3.5 h-3.5" /> Exonerado
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200">
      <Clock className="w-3.5 h-3.5" /> Pendiente
    </span>
  );
}

export default function AdminDashboard() {
  const navigate = useNavigate();
  const [registrants, setRegistrants] = useState([]);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('todos');
  const [previewPath, setPreviewPath] = useState('');
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    const q = query(collection(db, 'inscripciones'), orderBy('fechaRegistro', 'desc'));
    const unsub = onSnapshot(q, (snap) => {
      setRegistrants(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });
    return () => unsub();
  }, []);

  const kpis = useMemo(() => ({
    total: registrants.length,
    pastores: registrants.filter((r) => r.esPastor).length,
    hospedaje: registrants.filter((r) => r.requiereHospedaje).length,
    asistieron: registrants.filter((r) => r.asistio).length,
  }), [registrants]);

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return registrants.filter((r) => {
      const match =
        `${r.nombre} ${r.apellido}`.toLowerCase().includes(q) ||
        (r.iglesiaNombre || '').toLowerCase().includes(q) ||
        (r.correo || '').toLowerCase().includes(q) ||
        r.id.toLowerCase().includes(q);
      if (!match) return false;
      if (filter === 'pendiente_wa') return r.estadoNotificacion !== 'notificado';
      if (filter === 'asistieron') return r.asistio === true;
      return true;
    });
  }, [registrants, search, filter]);

  const handleWhatsApp = async (reg) => {
    openSafeWhatsApp(reg);
    try {
      await updateDoc(doc(db, 'inscripciones', reg.id), { estadoNotificacion: 'notificado' });
    } catch (err) {
      console.error('Error actualizando estado WhatsApp:', err);
    }
  };

  const handleBackupUpload = async (regId, file) => {
    if (!file) return;
    setFeedback('');
    try {
      const path = await uploadSafeReceipt(regId, file);
      await updateDoc(doc(db, 'inscripciones', regId), { comprobantePath: path });
      setFeedback('Comprobante de respaldo subido correctamente.');
    } catch (err) {
      setFeedback(err.message || 'No se pudo subir el comprobante.');
    }
  };

  const handleExportCSV = () => {
    const rows = [
      ['ID', 'Nombre', 'Apellido', 'Correo', 'Teléfono', 'Iglesia', 'Ciudad', 'País', 'Pastor', 'Hospedaje', 'Estado Pago', 'Moneda', 'Monto', 'WhatsApp', 'Asistió'],
      ...filtered.map((r) => [
        r.id,
        r.nombre,
        r.apellido,
        r.correo,
        `${r.codigoPais} ${r.telefono}`,
        r.iglesiaNombre,
        r.iglesiaCiudad,
        r.paisOrigen,
        r.esPastor ? 'Sí' : 'No',
        r.requiereHospedaje ? 'Sí' : 'No',
        (r.estadoPago || 'pendiente').toUpperCase(),
        r.moneda || '-',
        r.estadoPago === 'pagado' ? Number(r.montoPagado || 0).toFixed(2) : '0.00',
        r.estadoNotificacion === 'notificado' ? 'Notificado' : 'Pendiente',
        r.asistio ? 'Sí' : 'No',
      ]),
    ];
    downloadSafeCSV(`Inscritos-EventStack-${new Date().toISOString().slice(0, 10)}.csv`, rows);
  };

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900">Panel de Inscritos</h1>
            <p className="text-sm text-slate-500">Sincronización en tiempo real con Firestore y WhatsApp.</p>
          </div>
          <button
            onClick={handleExportCSV}
            className="inline-flex items-center justify-center gap-2 bg-white hover:bg-slate-50 text-slate-700 font-bold px-4 py-2.5 rounded-xl border border-slate-200 shadow-xs text-xs"
          >
            <Download className="w-4 h-4 text-[#4880FF]" />
            Exportar CSV Seguro
          </button>
        </div>

        {feedback && (
          <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200 text-xs font-semibold text-blue-800 flex items-center justify-between">
            <span>{feedback}</span>
            <button onClick={() => setFeedback('')}><X className="w-4 h-4" /></button>
          </div>
        )}

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: 'Total Inscritos', value: kpis.total, icon: Users, color: 'bg-blue-50 text-[#4880FF]' },
            { label: 'Total Pastores', value: kpis.pastores, icon: UserCheck, color: 'bg-indigo-50 text-indigo-600' },
            { label: 'Requieren Hospedaje', value: kpis.hospedaje, icon: Home, color: 'bg-cyan-50 text-cyan-600' },
            { label: 'Asistieron (Check-in)', value: kpis.asistieron, icon: ScanLine, color: 'bg-emerald-50 text-emerald-600' },
          ].map((k) => {
            const Icon = k.icon;
            return (
              <div key={k.label} className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold text-slate-500">{k.label}</p>
                  <p className="text-2xl font-extrabold text-slate-900 mt-1">{k.value}</p>
                </div>
                <div className={`w-11 h-11 rounded-2xl flex items-center justify-center ${k.color}`}>
                  <Icon className="w-5 h-5" />
                </div>
              </div>
            );
          })}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar por nombre, iglesia, correo o ID..."
                className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-[#4880FF] outline-none text-sm"
              />
            </div>

            <div className="flex items-center gap-1.5">
              {[
                { id: 'todos', label: 'Todos' },
                { id: 'pendiente_wa', label: 'Pendientes WhatsApp' },
                { id: 'asistieron', label: 'Ya Asistieron' },
              ].map((f) => (
                <button
                  key={f.id}
                  onClick={() => setFilter(f.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                    filter === f.id ? 'bg-[#4880FF] text-white' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-100">
                  <th className="py-3.5 px-4">Asistente</th>
                  <th className="py-3.5 px-4">Iglesia / Logística</th>
                  <th className="py-3.5 px-4">Comprobante</th>
                  <th className="py-3.5 px-4">Pago</th>
                  <th className="py-3.5 px-4 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((reg) => (
                  <tr key={reg.id} className="hover:bg-slate-50/60">
                    <td className="py-3.5 px-4">
                      <div className="font-bold text-slate-900">{reg.nombre} {reg.apellido}</div>
                      <div className="text-xs text-slate-500 font-mono">{reg.id} • {reg.codigoPais} {reg.telefono}</div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="text-xs font-semibold text-slate-700">{reg.iglesiaNombre}</div>
                      <div className="flex flex-wrap gap-1 mt-1">
                        {reg.esPastor && <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-50 text-indigo-700">PASTOR</span>}
                        {reg.requiereHospedaje && <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-cyan-50 text-cyan-700">HOSPEDAJE</span>}
                        {reg.asistio && <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 text-emerald-700">INGRESÓ</span>}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      {reg.comprobantePath ? (
                        <button
                          onClick={() => setPreviewPath(reg.comprobantePath)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-blue-50 text-[#4880FF] text-xs font-bold"
                        >
                          <Eye className="w-3.5 h-3.5" /> Ver Foto
                        </button>
                      ) : (
                        <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-100 text-slate-600 text-xs font-bold cursor-pointer">
                          <Upload className="w-3.5 h-3.5" /> Subir
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            className="hidden"
                            onChange={(e) => handleBackupUpload(reg.id, e.target.files?.[0])}
                          />
                        </label>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusBadge status={reg.estadoPago} />
                      {reg.estadoPago === 'pagado' && (
                        <div className="text-[11px] font-bold text-slate-500 mt-1">
                          {formatMoney(reg.montoPagado, reg.moneda)} ({reg.moneda})
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => navigate(`/facturacion?id=${reg.id}`)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-[#4880FF] text-xs font-bold"
                        >
                          <CreditCard className="w-3.5 h-3.5" /> Facturación
                        </button>
                        <button
                          onClick={() => handleWhatsApp(reg)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold ${
                            reg.estadoNotificacion === 'notificado'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                          }`}
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          {reg.estadoNotificacion === 'notificado' ? 'Notificado' : 'WhatsApp'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan="5" className="py-10 text-center text-sm text-slate-400">
                      No se encontraron inscritos.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {previewPath && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4" onClick={() => setPreviewPath('')}>
          <div className="bg-white rounded-2xl max-w-lg w-full p-4 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-bold text-slate-800 text-sm">Comprobante de Pago</h3>
              <button onClick={() => setPreviewPath('')} className="p-1 rounded-lg hover:bg-slate-100"><X className="w-4 h-4" /></button>
            </div>
            <ReceiptImage path={previewPath} className="w-full max-h-[70vh] object-contain rounded-xl border border-slate-200" />
          </div>
        </div>
      )}
    </AppShell>
  );
}
