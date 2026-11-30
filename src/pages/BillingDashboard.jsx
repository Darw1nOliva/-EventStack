import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  addDoc, collection, deleteDoc, doc, onSnapshot,
  orderBy, query, serverTimestamp, updateDoc,
} from 'firebase/firestore';
import {
  Receipt, Tag, Search, Download, Plus, Edit2, Archive,
  RotateCcw, Trash2, X, Upload, CheckCircle2, Clock, Shield, Image as ImageIcon,
} from 'lucide-react';
import { db } from '../config/firebase';
import { useAuth } from '../context/AuthContext';
import AppShell from '../components/AppShell';
import ReceiptImage from '../components/ReceiptImage';
import { CURRENCIES, formatMoney } from '../utils/currencies';
import { downloadSafeCSV } from '../utils/csvExport';
import { uploadSafeReceipt } from '../utils/storageHelper';

export default function BillingDashboard() {
  const { profile } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const [subTab, setSubTab] = useState('caja');
  const [registrants, setRegistrants] = useState([]);
  const [prices, setPrices] = useState([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('todos');
  const [currencyFilter, setCurrencyFilter] = useState('TODAS');
  const [verifyingReg, setVerifyingReg] = useState(null);
  const [notice, setNotice] = useState('');

  // CRUD precios
  const [editingPriceId, setEditingPriceId] = useState(null);
  const [priceForm, setPriceForm] = useState({ nombre: '', moneda: 'HNL', monto: '', descripcion: '' });

  useEffect(() => {
    const unsubReg = onSnapshot(
      query(collection(db, 'inscripciones'), orderBy('fechaRegistro', 'desc')),
      (snap) => setRegistrants(snap.docs.map((d) => ({ id: d.id, ...d.data() })))
    );
    const unsubPrices = onSnapshot(collection(db, 'precios'), (snap) => {
      setPrices(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });
    return () => {
      unsubReg();
      unsubPrices();
    };
  }, []);

  // Abrir modal automáticamente si viene desde /admin?id=...
  useEffect(() => {
    const targetId = searchParams.get('id');
    if (targetId && registrants.length > 0) {
      const found = registrants.find((r) => r.id === targetId);
      if (found) {
        setSubTab('caja');
        setVerifyingReg(found);
      }
      setSearchParams({});
    }
  }, [searchParams, registrants, setSearchParams]);

  const billingStats = useMemo(() => {
    const pagados = registrants.filter((r) => r.estadoPago === 'pagado');
    const pendientes = registrants.filter((r) => r.estadoPago === 'pendiente');
    const exonerados = registrants.filter((r) => r.estadoPago === 'exonerado');
    const totalsByCurrency = {};
    pagados.forEach((r) => {
      const curr = r.moneda || 'USD';
      totalsByCurrency[curr] = (totalsByCurrency[curr] || 0) + (Number(r.montoPagado) || 0);
    });
    return {
      totalPagaron: pagados.length,
      totalPendientes: pendientes.length,
      totalExonerados: exonerados.length,
      totalsByCurrency,
    };
  }, [registrants]);

  const filteredRegistrants = useMemo(() => {
    const q = search.toLowerCase();
    return registrants.filter((r) => {
      const match =
        `${r.nombre} ${r.apellido}`.toLowerCase().includes(q) ||
        (r.iglesiaNombre || '').toLowerCase().includes(q) ||
        r.id.toLowerCase().includes(q) ||
        (r.referenciaPago || '').toLowerCase().includes(q);
      if (!match) return false;
      if (statusFilter === 'pendiente' && r.estadoPago !== 'pendiente') return false;
      if (statusFilter === 'pagado' && r.estadoPago !== 'pagado') return false;
      if (statusFilter === 'exonerado' && r.estadoPago !== 'exonerado') return false;
      if (statusFilter === 'comprobante' && !r.comprobantePath) return false;
      if (currencyFilter !== 'TODAS' && r.moneda !== currencyFilter) return false;
      return true;
    });
  }, [registrants, search, statusFilter, currencyFilter]);

  const handleExportBillingCSV = () => {
    const currencySummaryRows = Object.entries(billingStats.totalsByCurrency).map(([curr, total]) => [
      `Total en Caja (${curr})`, formatMoney(total, curr), '', '', '', '', '', curr, total.toFixed(2), '',
    ]);
    const rows = [
      ['ID', 'Nombre', 'Iglesia', 'País', 'Referencia', 'Estado Pago', 'Concepto Precio', 'Moneda', 'Monto Pagado', 'Verificado Por'],
      ...registrants.map((r) => [
        r.id,
        `${r.nombre} ${r.apellido}`,
        r.iglesiaNombre,
        r.paisOrigen,
        r.referenciaPago || 'Sin Ref',
        (r.estadoPago || 'pendiente').toUpperCase(),
        r.conceptoPrecio || (r.estadoPago === 'exonerado' ? 'Exonerado' : '-'),
        r.moneda || '-',
        r.estadoPago === 'pagado' ? Number(r.montoPagado || 0).toFixed(2) : '0.00',
        r.verificadoPor || '-',
      ]),
      [],
      ['=== RESUMEN DE CIERRE DE CAJA ===', '', '', '', '', '', '', '', '', ''],
      ['Total Pagaron', billingStats.totalPagaron, '', '', '', '', '', '', '', ''],
      ['Total Exonerados', billingStats.totalExonerados, '', '', '', '', '', '', '', ''],
      ['Total Pendientes', billingStats.totalPendientes, '', '', '', '', '', '', '', ''],
      ...currencySummaryRows,
    ];
    downloadSafeCSV(`Facturacion-MultiMoneda-${new Date().toISOString().slice(0, 10)}.csv`, rows);
  };

  const handleSavePrice = async (e) => {
    e.preventDefault();
    const numericAmount = parseFloat(priceForm.monto);
    if (isNaN(numericAmount) || numericAmount < 0) return;

    const payload = {
      nombre: priceForm.nombre.trim(),
      moneda: priceForm.moneda,
      monto: numericAmount,
      descripcion: priceForm.descripcion.trim(),
      activo: true,
    };

    try {
      if (editingPriceId) {
        await updateDoc(doc(db, 'precios', editingPriceId), payload);
        setNotice('Precio interno actualizado.');
        setEditingPriceId(null);
      } else {
        await addDoc(collection(db, 'precios'), payload);
        setNotice(`Precio agregado en ${payload.moneda}.`);
      }
      setPriceForm({ nombre: '', moneda: 'HNL', monto: '', descripcion: '' });
    } catch (err) {
      console.error(err);
      setNotice('Error al guardar el precio.');
    }
  };

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900">Facturación, Caja y Precios Multi-Moneda</h1>
            <p className="text-sm text-slate-500">Validación de comprobantes y cuadre separado por divisa.</p>
          </div>
          <div className="flex items-center gap-2 bg-white p-1.5 rounded-xl border border-slate-200 self-start">
            <button
              onClick={() => setSubTab('caja')}
              className={`px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 ${
                subTab === 'caja' ? 'bg-[#4880FF] text-white' : 'text-slate-600'
              }`}
            >
              <Receipt className="w-4 h-4" /> Caja y Validación
            </button>
            <button
              onClick={() => setSubTab('precios')}
              className={`px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 ${
                subTab === 'precios' ? 'bg-[#4880FF] text-white' : 'text-slate-600'
              }`}
            >
              <Tag className="w-4 h-4" /> Catálogo de Precios
            </button>
          </div>
        </div>

        {notice && (
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-800 flex justify-between">
            <span>{notice}</span>
            <button onClick={() => setNotice('')}><X className="w-4 h-4" /></button>
          </div>
        )}

        {/* KPIs Multi-Moneda */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl p-5 border border-slate-200/80">
            <p className="text-xs font-semibold text-slate-500">Pagaron (Verificados)</p>
            <p className="text-2xl font-extrabold text-emerald-600 mt-1">{billingStats.totalPagaron}</p>
          </div>
          <div className="bg-white rounded-2xl p-5 border border-slate-200/80">
            <p className="text-xs font-semibold text-slate-500">Exonerados ($0)</p>
            <p className="text-2xl font-extrabold text-purple-600 mt-1">{billingStats.totalExonerados}</p>
          </div>
          <div className="bg-white rounded-2xl p-5 border border-slate-200/80">
            <p className="text-xs font-semibold text-slate-500">Pendientes de Pago</p>
            <p className="text-2xl font-extrabold text-amber-600 mt-1">{billingStats.totalPendientes}</p>
          </div>
          <div className="bg-[#4880FF] rounded-2xl p-5 text-white">
            <p className="text-xs font-semibold text-blue-100 mb-1.5">Total en Caja por Moneda</p>
            {Object.keys(billingStats.totalsByCurrency).length === 0 ? (
              <p className="text-base font-extrabold">Sin ingresos aún</p>
            ) : (
              <div className="space-y-1">
                {Object.entries(billingStats.totalsByCurrency).map(([curr, total]) => (
                  <div key={curr} className="flex items-center justify-between text-xs font-extrabold bg-white/15 px-2.5 py-1 rounded-lg">
                    <span>{curr}</span>
                    <span>{formatMoney(total, curr)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {subTab === 'caja' ? (
          <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden">
            <div className="p-4 border-b border-slate-100 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-md">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Buscar por nombre, iglesia, ID o referencia..."
                    className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:border-[#4880FF] outline-none text-sm"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={currencyFilter}
                    onChange={(e) => setCurrencyFilter(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold"
                  >
                    <option value="TODAS">Todas las monedas</option>
                    {Object.values(CURRENCIES).map((c) => (
                      <option key={c.code} value={c.code}>{c.code} ({c.symbol})</option>
                    ))}
                  </select>
                  <button
                    onClick={handleExportBillingCSV}
                    className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-4 py-2 rounded-xl text-xs"
                  >
                    <Download className="w-4 h-4" /> Exportar Caja (.CSV)
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: 'todos', label: 'Todos' },
                  { id: 'pendiente', label: 'Pendientes' },
                  { id: 'pagado', label: 'Verificados' },
                  { id: 'exonerado', label: 'Exonerados' },
                  { id: 'comprobante', label: 'Con Comprobante' },
                ].map((f) => (
                  <button
                    key={f.id}
                    onClick={() => setStatusFilter(f.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                      statusFilter === f.id ? 'bg-[#4880FF] text-white' : 'bg-slate-100 text-slate-600'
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
                    <th className="py-3.5 px-4">Ref / Comprobante</th>
                    <th className="py-3.5 px-4">Estado</th>
                    <th className="py-3.5 px-4">Concepto</th>
                    <th className="py-3.5 px-4">Moneda / Monto</th>
                    <th className="py-3.5 px-4 text-right">Acción</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredRegistrants.map((reg) => {
                    const currObj = CURRENCIES[reg.moneda];
                    return (
                      <tr key={reg.id} className="hover:bg-slate-50/60">
                        <td className="py-3.5 px-4">
                          <div className="font-bold text-slate-900">{reg.nombre} {reg.apellido}</div>
                          <div className="text-xs text-slate-400 font-mono">{reg.id} • {reg.iglesiaNombre}</div>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-mono text-xs text-slate-700">{reg.referenciaPago || 'Sin ref.'}</div>
                          {reg.comprobantePath ? (
                            <button
                              onClick={() => setVerifyingReg(reg)}
                              className="inline-flex items-center gap-1 text-[11px] font-bold text-[#4880FF] hover:underline"
                            >
                              <ImageIcon className="w-3.5 h-3.5" /> Ver Comprobante
                            </button>
                          ) : (
                            <span className="text-[11px] text-slate-400">Sin imagen</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4">
                          <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold ${
                            reg.estadoPago === 'pagado'
                              ? 'bg-emerald-50 text-emerald-700'
                              : reg.estadoPago === 'exonerado'
                              ? 'bg-purple-50 text-purple-700'
                              : 'bg-amber-50 text-amber-700'
                          }`}>
                            {reg.estadoPago === 'pagado' && <CheckCircle2 className="w-3.5 h-3.5" />}
                            {reg.estadoPago === 'exonerado' && <Shield className="w-3.5 h-3.5" />}
                            {reg.estadoPago === 'pendiente' && <Clock className="w-3.5 h-3.5" />}
                            {(reg.estadoPago || 'pendiente').toUpperCase()}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-600">{reg.conceptoPrecio || '-'}</td>
                        <td className="py-3.5 px-4">
                          {reg.estadoPago === 'pagado' && currObj ? (
                            <div className="flex items-center gap-2">
                              <span className={`px-2 py-0.5 rounded-md text-[11px] font-bold border ${currObj.badge}`}>{currObj.code}</span>
                              <span className="font-bold text-slate-900">{formatMoney(reg.montoPagado, reg.moneda)}</span>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">0.00</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <button
                            onClick={() => setVerifyingReg(reg)}
                            className="px-3 py-1.5 rounded-lg bg-[#4880FF] hover:bg-blue-600 text-white text-xs font-bold"
                          >
                            Verificar Pago
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="bg-white rounded-2xl border border-slate-200/80 p-6 h-fit">
              <h3 className="font-extrabold text-slate-900 text-base mb-4">
                {editingPriceId ? 'Editar Precio Interno' : 'Agregar Precio Interno'}
              </h3>
              <form onSubmit={handleSavePrice} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Concepto *</label>
                  <input
                    type="text"
                    required
                    value={priceForm.nombre}
                    onChange={(e) => setPriceForm({ ...priceForm, nombre: e.target.value })}
                    placeholder="Ej. Inscripción Local Preventa"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Moneda *</label>
                    <select
                      value={priceForm.moneda}
                      onChange={(e) => setPriceForm({ ...priceForm, moneda: e.target.value })}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold"
                    >
                      {Object.values(CURRENCIES).map((c) => (
                        <option key={c.code} value={c.code}>{c.code} ({c.symbol})</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Monto *</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      required
                      value={priceForm.monto}
                      onChange={(e) => setPriceForm({ ...priceForm, monto: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Descripción</label>
                  <input
                    type="text"
                    value={priceForm.descripcion}
                    onChange={(e) => setPriceForm({ ...priceForm, descripcion: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full bg-[#4880FF] hover:bg-blue-600 text-white font-bold py-2.5 rounded-xl text-xs flex items-center justify-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  {editingPriceId ? 'Guardar Cambios' : 'Agregar Precio'}
                </button>
              </form>
            </div>

            <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/80 overflow-hidden">
              <div className="p-4 border-b border-slate-100">
                <h3 className="font-extrabold text-slate-900 text-sm">Precios Configurados ({prices.length})</h3>
              </div>
              <div className="divide-y divide-slate-100">
                {prices.map((p) => {
                  const currObj = CURRENCIES[p.moneda] || CURRENCIES.USD;
                  return (
                    <div key={p.id} className={`p-4 flex items-center justify-between gap-3 ${!p.activo ? 'opacity-60 bg-slate-50' : ''}`}>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900 text-sm">{p.nombre}</span>
                          <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${currObj.badge}`}>{currObj.code}</span>
                          <span className="text-[10px] font-bold text-slate-500">{p.activo ? 'ACTIVO' : 'ARCHIVADO'}</span>
                        </div>
                        <p className="text-xs text-slate-500">{p.descripcion || 'Sin descripción'}</p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-base font-extrabold text-[#4880FF]">{formatMoney(p.monto, p.moneda)}</span>
                        <button
                          onClick={() => {
                            setEditingPriceId(p.id);
                            setPriceForm({ nombre: p.nombre, moneda: p.moneda, monto: String(p.monto), descripcion: p.descripcion || '' });
                          }}
                          className="p-1.5 rounded-lg text-slate-500 hover:bg-blue-50 hover:text-[#4880FF]"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => updateDoc(doc(db, 'precios', p.id), { activo: !p.activo })}
                          className="p-1.5 rounded-lg text-slate-500 hover:bg-amber-50 hover:text-amber-600"
                        >
                          {p.activo ? <Archive className="w-4 h-4" /> : <RotateCcw className="w-4 h-4" />}
                        </button>
                        <button
                          onClick={() => deleteDoc(doc(db, 'precios', p.id))}
                          className="p-1.5 rounded-lg text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
                {prices.length === 0 && (
                  <p className="p-8 text-center text-xs text-slate-400">Aún no has creado precios internos.</p>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {verifyingReg && (
        <VerificationModal
          registrant={verifyingReg}
          prices={prices.filter((p) => p.activo)}
          operatorName={profile?.nombre || 'Facturación'}
          onClose={() => setVerifyingReg(null)}
          onSaved={() => {
            setVerifyingReg(null);
            setNotice('Validación de pago guardada en Firestore.');
          }}
        />
      )}
    </AppShell>
  );
}

function VerificationModal({ registrant, prices, operatorName, onClose, onSaved }) {
  const [estadoPago, setEstadoPago] = useState(registrant.estadoPago === 'pendiente' ? 'pagado' : registrant.estadoPago);
  const [selectedPriceId, setSelectedPriceId] = useState(registrant.precioAplicadoId || prices[0]?.id || '');
  const [referencia, setReferencia] = useState(registrant.referenciaPago || '');
  const [comprobantePath, setComprobantePath] = useState(registrant.comprobantePath || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const selectedPriceObj = prices.find((p) => p.id === selectedPriceId);
  const computedAmount = estadoPago === 'pagado' ? Number(selectedPriceObj?.monto || 0) : 0;
  const computedCurrency = estadoPago === 'pagado' ? (selectedPriceObj?.moneda || '') : '';

  const handleUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    try {
      const path = await uploadSafeReceipt(registrant.id, file);
      setComprobantePath(path);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleConfirm = async (e) => {
    e.preventDefault();
    setError('');
    if (estadoPago === 'pagado' && !selectedPriceObj) {
      setError('Debes crear y seleccionar al menos un precio activo en el Catálogo de Precios.');
      return;
    }

    setSaving(true);
    try {
      // Actualiza EXCLUSIVAMENTE los 9 campos permitidos en firestore.rules (isValidBillingUpdate)
      await updateDoc(doc(db, 'inscripciones', registrant.id), {
        estadoPago,
        montoPagado: computedAmount,
        moneda: computedCurrency,
        precioAplicadoId: estadoPago === 'pagado' ? selectedPriceId : estadoPago === 'exonerado' ? 'EXONERADO' : '',
        conceptoPrecio: estadoPago === 'pagado' ? selectedPriceObj.nombre : estadoPago === 'exonerado' ? 'Exonerado' : '',
        referenciaPago: referencia.trim(),
        comprobantePath,
        verificadoPor: estadoPago === 'pendiente' ? '' : operatorName,
        fechaVerificacionPago: estadoPago === 'pendiente' ? null : serverTimestamp(),
      });
      onSaved();
    } catch (err) {
      console.error('Error guardando validación:', err);
      setError('No se pudo guardar la validación. Verifica tus permisos.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl max-w-3xl w-full shadow-2xl overflow-hidden my-8">
        <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="font-extrabold text-slate-900 text-base">
              Validación de Pago — {registrant.nombre} {registrant.apellido}
            </h3>
            <p className="text-xs text-slate-500">{registrant.iglesiaNombre} • {registrant.id}</p>
          </div>
          <button onClick={onClose} className="p-2 rounded-xl hover:bg-slate-200/70"><X className="w-5 h-5" /></button>
        </div>

        <form onSubmit={handleConfirm} className="p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="flex flex-col">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">Comprobante en Storage</span>
            <ReceiptImage path={comprobantePath} className="max-h-64 w-full object-contain rounded-xl border border-slate-200 bg-slate-50" />
            <label className="mt-3 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              {comprobantePath ? 'Reemplazar Comprobante' : 'Subir Comprobante de Respaldo'}
              <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handleUpload} className="hidden" />
            </label>
          </div>

          <div className="space-y-4">
            {error && <div className="p-3 rounded-xl bg-rose-50 text-rose-700 text-xs font-bold">{error}</div>}

            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'pagado', label: 'Pagado', cls: 'bg-emerald-600 text-white border-emerald-600' },
                { id: 'exonerado', label: 'Exonerado', cls: 'bg-purple-600 text-white border-purple-600' },
                { id: 'pendiente', label: 'Pendiente', cls: 'bg-amber-500 text-white border-amber-500' },
              ].map((o) => (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => setEstadoPago(o.id)}
                  className={`py-2 rounded-xl text-xs font-bold border ${estadoPago === o.id ? o.cls : 'bg-white text-slate-600 border-slate-200'}`}
                >
                  {o.label}
                </button>
              ))}
            </div>

            {estadoPago === 'pagado' && (
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">Precio del Catálogo Interno</label>
                <select
                  value={selectedPriceId}
                  onChange={(e) => setSelectedPriceId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-medium"
                >
                  {prices.map((p) => (
                    <option key={p.id} value={p.id}>
                      [{p.moneda}] {p.nombre} — {formatMoney(p.monto, p.moneda)}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Referencia / Nota</label>
              <input
                type="text"
                maxLength={80}
                value={referencia}
                onChange={(e) => setReferencia(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-mono"
              />
            </div>

            <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-600">Total a registrar:</span>
              <span className="text-lg font-extrabold text-[#4880FF]">
                {estadoPago === 'pagado' && computedCurrency ? formatMoney(computedAmount, computedCurrency) : '0.00'}
              </span>
            </div>

            <div className="flex justify-end gap-2">
              <button type="button" onClick={onClose} className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100">Cancelar</button>
              <button type="submit" disabled={saving} className="px-5 py-2.5 rounded-xl bg-[#4880FF] hover:bg-blue-600 text-white text-xs font-bold">
                {saving ? 'Guardando...' : 'Guardar Validación'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
