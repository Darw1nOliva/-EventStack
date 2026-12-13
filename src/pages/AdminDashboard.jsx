import React, { useState, useEffect, useMemo } from 'react';
import {
  collection,
  query,
  orderBy,
  onSnapshot,
  doc,
  updateDoc,
  writeBatch,
  serverTimestamp,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import AppShell from '../components/AppShell';
import EventManagerModal from '../components/EventManagerModal';
import { exportToCsv } from '../utils/csvExport';
import {
  Users,
  Award,
  Home,
  UserCheck,
  Calendar,
  Plus,
  Edit3,
  Archive,
  RotateCcw,
  Globe,
  Lock,
  Download,
  Search,
  Filter,
  BarChart3,
  AlertCircle,
} from 'lucide-react';

function formatShortDate(iso) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
}

function formatEventDateRange(inicio, fin) {
  if (!inicio && !fin) return 'Sin fecha';
  if (!fin || inicio === fin) return formatShortDate(inicio);
  return `${formatShortDate(inicio)} — ${formatShortDate(fin)}`;
}

export default function AdminDashboard() {
  const [events, setEvents] = useState([]);
  const [registrations, setRegistrations] = useState([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState(null);
  const [showArchivedEvents, setShowArchivedEvents] = useState(false);
  const [actionLoadingId, setActionLoadingId] = useState('');
  const [eventBannerError, setEventBannerError] = useState('');

  // Filtros de eventos, búsqueda, género y estado de ingreso (Check-in)
  const [filterMode, setFilterMode] = useState('latest');
  const [selectedEventIds, setSelectedEventIds] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [genderFilter, setGenderFilter] = useState('all'); // 'all' | 'femenino' | 'masculino'
  const [checkinFilter, setCheckinFilter] = useState('all'); // 'all' | 'confirmed' | 'pending'

  useEffect(() => {
    const qEvents = query(
      collection(db, 'eventos'),
      orderBy('fechaInicio', 'desc')
    );
    const unsubEvents = onSnapshot(qEvents, (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      setEvents(list);
    });

    const qReg = query(
      collection(db, 'inscripciones'),
      orderBy('fechaRegistro', 'desc')
    );
    const unsubReg = onSnapshot(qReg, (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      setRegistrations(list);
      setLoading(false);
    });

    return () => {
      unsubEvents();
      unsubReg();
    };
  }, []);

  const defaultLatestEvent = useMemo(() => {
    if (events.length === 0) return null;
    return events.find((ev) => ev.estado === 'activo') || events[0];
  }, [events]);

  const handlePublishEvent = async (targetEvent) => {
    setEventBannerError('');
    setActionLoadingId(targetEvent.id);
    try {
      const batch = writeBatch(db);
      events.forEach((ev) => {
        if (ev.id !== targetEvent.id && ev.estado === 'activo') {
          batch.update(doc(db, 'eventos', ev.id), {
            estado: 'cerrado',
            updatedAt: serverTimestamp(),
          });
        }
      });
      batch.update(doc(db, 'eventos', targetEvent.id), {
        estado: 'activo',
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } catch (err) {
      console.error('Error al publicar evento:', err);
      setEventBannerError('No se pudo publicar el evento. Verifica tus permisos.');
    } finally {
      setActionLoadingId('');
    }
  };

  const handleCloseEvent = async (targetEvent) => {
    setEventBannerError('');
    setActionLoadingId(targetEvent.id);
    try {
      await updateDoc(doc(db, 'eventos', targetEvent.id), {
        estado: 'cerrado',
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      console.error('Error al cerrar evento:', err);
      setEventBannerError('No se pudo cerrar el evento.');
    } finally {
      setActionLoadingId('');
    }
  };

  const handleToggleArchive = async (targetEvent) => {
    setEventBannerError('');
    if (targetEvent.estado === 'activo') {
      setEventBannerError(
        'Primero pulsa "Cerrar Evento" antes de archivarlo para no dejar un formulario público activo.'
      );
      return;
    }

    setActionLoadingId(targetEvent.id);
    try {
      const nextState =
        targetEvent.estado === 'archivado' ? 'cerrado' : 'archivado';
      await updateDoc(doc(db, 'eventos', targetEvent.id), {
        estado: nextState,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      console.error('Error al archivar/restaurar evento:', err);
      if (err?.code === 'permission-denied') {
        setEventBannerError(
          'Permiso denegado al archivar. Despliega las reglas actualizadas con: firebase deploy --only firestore:rules'
        );
      } else {
        setEventBannerError('No se pudo archivar/restaurar el evento.');
      }
    } finally {
      setActionLoadingId('');
    }
  };

  const toggleEventSelection = (eventId) => {
    setFilterMode('selected');
    setSelectedEventIds((prev) =>
      prev.includes(eventId)
        ? prev.filter((id) => id !== eventId)
        : [...prev, eventId]
    );
  };

  // Resumen comparativo por cada evento: inscritos y asistentes (Mujeres / Hombres)
  const perEventAttendanceReport = useMemo(() => {
    const byEventId = new Map();

    events.forEach((ev) => {
      byEventId.set(ev.id, {
        eventoId: ev.id,
        nombreEvento: ev.nombreEvento || 'Evento sin nombre',
        organizacionAnfitriona: ev.organizacionAnfitriona || '',
        fechaInicio: ev.fechaInicio || '',
        fechaFin: ev.fechaFin || '',
        estado: ev.estado || 'cerrado',
        inscritosTotal: 0,
        inscritosMujeres: 0,
        inscritosHombres: 0,
        asistieronTotal: 0,
        asistieronMujeres: 0,
        asistieronHombres: 0,
      });
    });

    registrations.forEach((r) => {
      const evId = r.eventoId || 'sin-evento';
      if (!byEventId.has(evId)) {
        byEventId.set(evId, {
          eventoId: evId,
          nombreEvento: r.eventoNombre || 'Registro histórico',
          organizacionAnfitriona: '',
          fechaInicio: r.eventoFechaInicio || '',
          fechaFin: r.eventoFechaFin || '',
          estado: 'historico',
          inscritosTotal: 0,
          inscritosMujeres: 0,
          inscritosHombres: 0,
          asistieronTotal: 0,
          asistieronMujeres: 0,
          asistieronHombres: 0,
        });
      }

      const item = byEventId.get(evId);
      item.inscritosTotal += 1;
      if (r.genero === 'femenino') item.inscritosMujeres += 1;
      if (r.genero === 'masculino') item.inscritosHombres += 1;

      if (r.asistio) {
        item.asistieronTotal += 1;
        if (r.genero === 'femenino') item.asistieronMujeres += 1;
        if (r.genero === 'masculino') item.asistieronHombres += 1;
      }
    });

    return Array.from(byEventId.values());
  }, [events, registrations]);

  const handleExportPerEventCsv = () => {
    if (perEventAttendanceReport.length === 0) return;
    const rows = perEventAttendanceReport.map((ev) => ({
      Evento: ev.nombreEvento,
      Organizacion: ev.organizacionAnfitriona,
      Fecha_Programada: formatEventDateRange(ev.fechaInicio, ev.fechaFin),
      Estado: ev.estado,
      Inscritos_Total: ev.inscritosTotal,
      Inscritos_Mujeres: ev.inscritosMujeres,
      Inscritos_Hombres: ev.inscritosHombres,
      Asistieron_Mujeres: ev.asistieronMujeres,
      Asistieron_Hombres: ev.asistieronHombres,
      Asistieron_Total: ev.asistieronTotal,
      Porcentaje_Asistencia:
        ev.inscritosTotal > 0
          ? `${Math.round((ev.asistieronTotal / ev.inscritosTotal) * 100)}%`
          : '0%',
    }));

    exportToCsv(
      `resumen_asistencia_por_evento_${new Date().toISOString().slice(0, 10)}.csv`,
      rows
    );
  };

  const dateFilteredRegistrations = useMemo(() => {
    if (filterMode === 'all') return registrations;
    if (filterMode === 'selected') {
      if (selectedEventIds.length === 0) return [];
      return registrations.filter((r) => selectedEventIds.includes(r.eventoId));
    }
    if (!defaultLatestEvent) return registrations;
    return registrations.filter((r) => r.eventoId === defaultLatestEvent.id);
  }, [registrations, filterMode, selectedEventIds, defaultLatestEvent]);

  const kpis = useMemo(() => {
    const total = dateFilteredRegistrations.length;
    const pastores = dateFilteredRegistrations.filter((r) => r.esPastor).length;
    const hospedaje = dateFilteredRegistrations.filter(
      (r) => r.requiereHospedaje
    ).length;

    const femenino = dateFilteredRegistrations.filter(
      (r) => r.genero === 'femenino'
    ).length;
    const masculino = dateFilteredRegistrations.filter(
      (r) => r.genero === 'masculino'
    ).length;

    const asistieronList = dateFilteredRegistrations.filter((r) => r.asistio);
    const asistieron = asistieronList.length;
    const asistieronFemenino = asistieronList.filter(
      (r) => r.genero === 'femenino'
    ).length;
    const asistieronMasculino = asistieronList.filter(
      (r) => r.genero === 'masculino'
    ).length;

    return {
      total,
      pastores,
      hospedaje,
      femenino,
      masculino,
      asistieron,
      asistieronFemenino,
      asistieronMasculino,
    };
  }, [dateFilteredRegistrations]);

  const tableRows = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return dateFilteredRegistrations.filter((r) => {
      if (genderFilter !== 'all' && r.genero !== genderFilter) {
        return false;
      }
      if (checkinFilter === 'confirmed' && !r.asistio) {
        return false;
      }
      if (checkinFilter === 'pending' && r.asistio) {
        return false;
      }
      if (!term) return true;

      const fullName = `${r.nombre || ''} ${r.apellido || ''}`.toLowerCase();
      return (
        fullName.includes(term) ||
        (r.correo || '').toLowerCase().includes(term) ||
        (r.telefono || '').includes(term) ||
        (r.iglesiaNombre || '').toLowerCase().includes(term) ||
        (r.iglesiaCiudad || '').toLowerCase().includes(term) ||
        (r.genero || '').toLowerCase().includes(term)
      );
    });
  }, [dateFilteredRegistrations, searchTerm, genderFilter, checkinFilter]);

  const handleExportCsv = () => {
    if (tableRows.length === 0) return;
    const rows = tableRows.map((r) => ({
      Evento: r.eventoNombre || 'Registro histórico',
      Fecha_Evento: formatEventDateRange(r.eventoFechaInicio, r.eventoFechaFin),
      Nombre: `${r.nombre || ''} ${r.apellido || ''}`.trim(),
      Genero:
        r.genero === 'femenino'
          ? 'Femenino'
          : r.genero === 'masculino'
          ? 'Masculino'
          : 'No especificado',
      Edad: r.edad ?? '',
      Correo: r.correo || '',
      Telefono: `${r.codigoPais || ''} ${r.telefono || ''}`.trim(),
      Iglesia: r.iglesiaNombre || '',
      Ciudad: r.iglesiaCiudad || '',
      Pais: r.paisOrigen || '',
      Es_Pastor: r.esPastor ? 'Sí' : 'No',
      Requiere_Hospedaje: r.requiereHospedaje ? 'Sí' : 'No',
      Estado_Pago: r.estadoPago || 'pendiente',
      Ingreso_Confirmado_CheckIn: r.asistio ? 'Sí' : 'No',
    }));

    exportToCsv(
      `reporte_inscritos_eventosAD_${new Date().toISOString().slice(0, 10)}.csv`,
      rows
    );
  };

  const visibleEvents = useMemo(
    () =>
      events.filter((ev) =>
        showArchivedEvents ? true : ev.estado !== 'archivado'
      ),
    [events, showArchivedEvents]
  );

  return (
    <AppShell>
      <div className="space-y-6">
        {/* 1. Control de Eventos Programados */}
        <section className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h1 className="text-lg font-extrabold text-slate-900">
                Eventos Programados y Control de Formulario
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Solo puede haber <strong>1 formulario publicado</strong> a la vez. Al publicar un evento, cualquier otro abierto se cierra automáticamente.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowArchivedEvents((v) => !v)}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                {showArchivedEvents ? 'Ocultar archivados' : 'Ver archivados'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setEventBannerError('');
                  setEditingEvent(null);
                  setModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#4880FF] hover:bg-blue-600 text-white text-xs font-bold shadow-xs transition-colors"
              >
                <Plus className="w-4 h-4" />
                Nuevo Evento
              </button>
            </div>
          </div>

          {eventBannerError && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{eventBannerError}</span>
            </div>
          )}

          {visibleEvents.length === 0 ? (
            <div className="p-6 rounded-xl border border-dashed border-slate-200 text-center text-xs text-slate-500">
              Aún no hay eventos creados. Haz clic en <strong>Nuevo Evento</strong> para programar el próximo formulario.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
              {visibleEvents.map((ev) => {
                const isActive = ev.estado === 'activo';
                const isArchived = ev.estado === 'archivado';
                const busy = actionLoadingId === ev.id;

                return (
                  <div
                    key={ev.id}
                    className={`rounded-xl border p-4 flex flex-col justify-between gap-3 transition-all ${
                      isActive
                        ? 'border-emerald-300 bg-emerald-50/30'
                        : isArchived
                        ? 'border-slate-200 bg-slate-50 opacity-75'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 truncate">
                          {ev.organizacionAnfitriona}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                            isActive
                              ? 'bg-emerald-100 text-emerald-700'
                              : isArchived
                              ? 'bg-slate-200 text-slate-600'
                              : 'bg-amber-100 text-amber-700'
                          }`}
                        >
                          {isActive
                            ? 'Publicado'
                            : isArchived
                            ? 'Archivado'
                            : 'Cerrado'}
                        </span>
                      </div>

                      <h3 className="font-extrabold text-sm text-slate-900 line-clamp-1">
                        {ev.nombreEvento}
                      </h3>

                      <div className="flex items-center gap-1.5 text-xs text-slate-500">
                        <Calendar className="w-3.5 h-3.5 text-[#4880FF]" />
                        <span>
                          {formatEventDateRange(ev.fechaInicio, ev.fechaFin)}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
                      {!isArchived && !isActive && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handlePublishEvent(ev)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold"
                        >
                          <Globe className="w-3 h-3" />
                          Publicar Formulario
                        </button>
                      )}

                      {isActive && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleCloseEvent(ev)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-[11px] font-bold"
                        >
                          <Lock className="w-3 h-3" />
                          Cerrar Evento
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setEventBannerError('');
                          setEditingEvent(ev);
                          setModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold"
                      >
                        <Edit3 className="w-3 h-3" />
                        Editar
                      </button>

                      <button
                        type="button"
                        disabled={busy}
                        title={
                          isActive
                            ? 'Cierra el evento antes de archivarlo'
                            : isArchived
                            ? 'Restaurar evento'
                            : 'Archivar evento'
                        }
                        onClick={() => handleToggleArchive(ev)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold ${
                          isActive
                            ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                            : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
                        }`}
                      >
                        {isArchived ? (
                          <>
                            <RotateCcw className="w-3 h-3" />
                            Restaurar
                          </>
                        ) : (
                          <>
                            <Archive className="w-3 h-3" />
                            Archivar
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* 2. Reporte Comparativo por Evento: Mujeres y Hombres que Asistieron */}
        {perEventAttendanceReport.length > 0 && (
          <section className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0 mt-0.5">
                  <BarChart3 className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-extrabold text-slate-900">
                    Reporte de Asistencia por Evento (Mujeres y Hombres)
                  </h2>
                  <p className="text-xs text-slate-500">
                    Desglose de personas inscritas y confirmadas en puerta (Check-in) por cada evento. Haz clic en un evento para ver su listado abajo.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleExportPerEventCsv}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#203B50] hover:bg-[#192f40] text-white text-xs font-bold transition-colors shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                Exportar Resumen por Evento (CSV)
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/90 border-b border-slate-200/80 text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">Evento</th>
                    <th className="py-3 px-4">Fecha Programada</th>
                    <th className="py-3 px-4 text-center">Inscritos (M / H)</th>
                    <th className="py-3 px-4 text-center text-pink-700 bg-pink-50/40">
                      Mujeres Asistieron
                    </th>
                    <th className="py-3 px-4 text-center text-sky-700 bg-sky-50/40">
                      Hombres Asistieron
                    </th>
                    <th className="py-3 px-4 text-center text-emerald-700 bg-emerald-50/40">
                      Total Asistieron
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {perEventAttendanceReport.map((ev) => {
                    const attendancePct =
                      ev.inscritosTotal > 0
                        ? Math.round(
                            (ev.asistieronTotal / ev.inscritosTotal) * 100
                          )
                        : 0;
                    const isSelectedRow =
                      (filterMode === 'selected' &&
                        selectedEventIds.length === 1 &&
                        selectedEventIds[0] === ev.eventoId) ||
                      (filterMode === 'latest' &&
                        defaultLatestEvent?.id === ev.eventoId);

                    return (
                      <tr
                        key={ev.eventoId}
                        onClick={() => {
                          setFilterMode('selected');
                          setSelectedEventIds([ev.eventoId]);
                        }}
                        className={`cursor-pointer transition-colors ${
                          isSelectedRow
                            ? 'bg-blue-50/60 hover:bg-blue-50'
                            : 'hover:bg-slate-50/80'
                        }`}
                        title="Haz clic para filtrar el listado detallado por este evento"
                      >
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-slate-900">
                              {ev.nombreEvento}
                            </span>
                            {ev.estado === 'activo' && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-emerald-100 text-emerald-700">
                                Publicado
                              </span>
                            )}
                          </div>
                          {ev.organizacionAnfitriona && (
                            <p className="text-[11px] text-slate-400">
                              {ev.organizacionAnfitriona}
                            </p>
                          )}
                        </td>

                        <td className="py-3 px-4 text-slate-600">
                          {formatEventDateRange(ev.fechaInicio, ev.fechaFin)}
                        </td>

                        <td className="py-3 px-4 text-center">
                          <span className="font-extrabold text-slate-800">
                            {ev.inscritosTotal}
                          </span>
                          <span className="block text-[11px] text-slate-400">
                            M: {ev.inscritosMujeres} · H: {ev.inscritosHombres}
                          </span>
                        </td>

                        <td className="py-3 px-4 text-center bg-pink-50/20">
                          <span className="inline-flex items-center justify-center min-w-[2rem] px-2.5 py-1 rounded-full text-xs font-extrabold bg-pink-100/80 text-pink-800">
                            {ev.asistieronMujeres}
                          </span>
                        </td>

                        <td className="py-3 px-4 text-center bg-sky-50/20">
                          <span className="inline-flex items-center justify-center min-w-[2rem] px-2.5 py-1 rounded-full text-xs font-extrabold bg-sky-100/80 text-sky-800">
                            {ev.asistieronHombres}
                          </span>
                        </td>

                        <td className="py-3 px-4 text-center bg-emerald-50/20">
                          <span className="font-extrabold text-emerald-700 text-sm">
                            {ev.asistieronTotal}
                          </span>
                          <span className="ml-1.5 text-[11px] font-semibold text-emerald-600">
                            ({attendancePct}%)
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* 3. Barra de Filtro por Fecha Programada */}
        <section className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 shadow-xs space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-extrabold text-slate-800">
              <Filter className="w-4 h-4 text-[#4880FF]" />
              <span>Filtro de Listado Detallado por Fecha Programada:</span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setFilterMode('latest')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                  filterMode === 'latest'
                    ? 'bg-[#4880FF] text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                Último Evento ({defaultLatestEvent?.nombreEvento || 'N/A'})
              </button>

              <button
                type="button"
                onClick={() => setFilterMode('all')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                  filterMode === 'all'
                    ? 'bg-[#4880FF] text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                Todos los Eventos ({events.length})
              </button>
            </div>
          </div>

          {events.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
              <span className="text-[11px] font-semibold text-slate-400">
                Selección individual o múltiple:
              </span>
              {events.map((ev) => {
                const checked =
                  filterMode === 'selected' && selectedEventIds.includes(ev.id);
                return (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => toggleEventSelection(ev.id)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors ${
                      checked
                        ? 'border-[#4880FF] bg-blue-50 text-[#4880FF]'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <span>{ev.nombreEvento}</span>
                    <span className="text-[10px] opacity-75">
                      ({formatShortDate(ev.fechaInicio)})
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* 4. Tarjetas KPI de la Selección Actual */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500">
                Total Inscritos
              </span>
              <div className="w-9 h-9 rounded-xl bg-blue-50 text-[#4880FF] flex items-center justify-center">
                <Users className="w-5 h-5" />
              </div>
            </div>
            <p className="text-2xl font-extrabold text-slate-900 mt-2">
              {kpis.total}
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              Mujeres: <strong>{kpis.femenino}</strong> · Hombres:{' '}
              <strong>{kpis.masculino}</strong>
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500">
                Asistieron (Check-in)
              </span>
              <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <UserCheck className="w-5 h-5" />
              </div>
            </div>
            <div className="flex items-baseline gap-2 mt-2">
              <p className="text-2xl font-extrabold text-slate-900">
                {kpis.asistieron}
              </p>
              <span className="text-[11px] font-semibold text-emerald-600">
                {kpis.total > 0
                  ? `(${Math.round((kpis.asistieron / kpis.total) * 100)}%)`
                  : ''}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 mt-1">
              Mujeres: <strong>{kpis.asistieronFemenino}</strong> · Hombres:{' '}
              <strong>{kpis.asistieronMasculino}</strong>
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500">
                Total Pastores
              </span>
              <div className="w-9 h-9 rounded-xl bg-violet-50 text-violet-600 flex items-center justify-center">
                <Award className="w-5 h-5" />
              </div>
            </div>
            <p className="text-2xl font-extrabold text-slate-900 mt-2">
              {kpis.pastores}
            </p>
            <p className="text-[11px] text-slate-400 mt-1">
              Ministros acreditados
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500">
                Requieren Hospedaje
              </span>
              <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                <Home className="w-5 h-5" />
              </div>
            </div>
            <p className="text-2xl font-extrabold text-slate-900 mt-2">
              {kpis.hospedaje}
            </p>
            <p className="text-[11px] text-slate-400 mt-1">
              Solicitudes de alojamiento
            </p>
          </div>
        </section>

        {/* 5. Tabla Detallada de Participantes */}
        <section className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-100 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Buscar por nombre, iglesia, género, correo o teléfono..."
                  className="w-full pl-9 pr-3.5 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-[#4880FF]"
                />
              </div>

              <button
                type="button"
                onClick={handleExportCsv}
                disabled={tableRows.length === 0}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white text-xs font-bold transition-colors"
              >
                <Download className="w-4 h-4" />
                Exportar Listado CSV ({tableRows.length})
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="text-[11px] font-semibold text-slate-400">
                Género:
              </span>
              {[
                { id: 'all', label: 'Todos' },
                { id: 'femenino', label: 'Femenino (Mujeres)' },
                { id: 'masculino', label: 'Masculino (Hombres)' },
              ].map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setGenderFilter(g.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                    genderFilter === g.id
                      ? 'bg-[#203B50] text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {g.label}
                </button>
              ))}

              <span className="text-[11px] font-semibold text-slate-400 ml-2">
                Ingreso (Check-in):
              </span>
              {[
                { id: 'all', label: 'Todos' },
                { id: 'confirmed', label: 'Confirmados (Asistieron)' },
                { id: 'pending', label: 'Pendientes' },
              ].map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCheckinFilter(c.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                    checkinFilter === c.id
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200/80 text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Participante</th>
                  <th className="py-3 px-4">Género</th>
                  <th className="py-3 px-4">Iglesia / Ciudad</th>
                  <th className="py-3 px-4">Evento</th>
                  <th className="py-3 px-4">Perfil</th>
                  <th className="py-3 px-4">Pago</th>
                  <th className="py-3 px-4">Asistencia</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-400">
                      Cargando inscritos...
                    </td>
                  </tr>
                ) : tableRows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-400">
                      No hay inscripciones para el filtro seleccionado.
                    </td>
                  </tr>
                ) : (
                  tableRows.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <p className="font-bold text-slate-900">
                          {row.nombre} {row.apellido}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {row.correo} · {row.codigoPais} {row.telefono}
                        </p>
                      </td>

                      <td className="py-3 px-4">
                        {row.genero === 'femenino' ? (
                          <span className="inline-flex px-2 py-0.5 rounded-full text-[11px] font-bold bg-pink-50 text-pink-700">
                            Femenino
                          </span>
                        ) : row.genero === 'masculino' ? (
                          <span className="inline-flex px-2 py-0.5 rounded-full text-[11px] font-bold bg-sky-50 text-sky-700">
                            Masculino
                          </span>
                        ) : (
                          <span className="text-[11px] text-slate-400">—</span>
                        )}
                      </td>

                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-700">
                          {row.iglesiaNombre}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {row.iglesiaCiudad}, {row.paisOrigen}
                        </p>
                      </td>

                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-700">
                          {row.eventoNombre || 'Histórico'}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {formatShortDate(row.eventoFechaInicio)}
                        </p>
                      </td>

                      <td className="py-3 px-4">
                        <div className="flex flex-wrap gap-1">
                          {row.esPastor && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-violet-100 text-violet-700">
                              Pastor
                            </span>
                          )}
                          {row.requiereHospedaje && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-700">
                              Hospedaje
                            </span>
                          )}
                          {!row.esPastor && !row.requiereHospedaje && (
                            <span className="text-[11px] text-slate-400">
                              General
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            row.estadoPago === 'pagado'
                              ? 'bg-emerald-100 text-emerald-700'
                              : row.estadoPago === 'exonerado'
                              ? 'bg-blue-100 text-blue-700'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {row.estadoPago || 'pendiente'}
                        </span>
                      </td>

                      <td className="py-3 px-4">
                        {row.asistio ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700">
                            Asistió
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-500">
                            Pendiente
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {modalOpen && (
        <EventManagerModal
          eventToEdit={editingEvent}
          onClose={() => {
            setModalOpen(false);
            setEditingEvent(null);
          }}
        />
      )}
    </AppShell>
  );
}