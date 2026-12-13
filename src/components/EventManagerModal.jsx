import React, { useState, useEffect } from 'react';
import {
  collection,
  doc,
  addDoc,
  updateDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { db, storage, isStorageEnabled } from '../config/firebase';
import { X, Loader2, Upload, Image as ImageIcon, AlertCircle } from 'lucide-react';

export default function EventManagerModal({ eventToEdit, onClose }) {
  const isEditing = Boolean(eventToEdit?.id);

  const [organizacionAnfitriona, setOrganizacionAnfitriona] = useState('');
  const [nombreEvento, setNombreEvento] = useState('');
  const [fechaInicio, setFechaInicio] = useState('');
  const [fechaFin, setFechaFin] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [posicionFocal, setPosicionFocal] = useState('center center');
  const [imageFile, setImageFile] = useState(null);
  const [removeCurrentImage, setRemoveCurrentImage] = useState(false);

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (eventToEdit) {
      setOrganizacionAnfitriona(eventToEdit.organizacionAnfitriona || '');
      setNombreEvento(eventToEdit.nombreEvento || '');
      setFechaInicio(eventToEdit.fechaInicio || '');
      setFechaFin(eventToEdit.fechaFin || '');
      setDescripcion(eventToEdit.descripcion || '');
      setPosicionFocal(eventToEdit.posicionFocal || 'center center');
    }
  }, [eventToEdit]);

  const handleImageSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) {
      setImageFile(null);
      return;
    }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setErrorMsg('La imagen de portada debe ser JPG, PNG o WEBP.');
      e.target.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setErrorMsg('La imagen de portada no debe superar los 5 MB.');
      e.target.value = '';
      return;
    }
    setErrorMsg('');
    setRemoveCurrentImage(false);
    setImageFile(file);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    const orgClean = organizacionAnfitriona.trim();
    const nameClean = nombreEvento.trim();
    const descClean = descripcion.trim();

    if (orgClean.length < 2 || orgClean.length > 120) {
      setErrorMsg('Ingresa la organización anfitriona (2 a 120 caracteres).');
      return;
    }
    if (/^[=+\-@]/.test(orgClean)) {
      setErrorMsg('La organización anfitriona no puede iniciar con los símbolos =, +, - o @.');
      return;
    }
    if (nameClean.length < 2 || nameClean.length > 150) {
      setErrorMsg('Ingresa el nombre del evento (2 a 150 caracteres).');
      return;
    }
    if (/^[=+\-@]/.test(nameClean)) {
      setErrorMsg('El nombre del evento no puede iniciar con los símbolos =, +, - o @.');
      return;
    }
    if (!fechaInicio || !fechaFin) {
      setErrorMsg('Selecciona la fecha de inicio y la fecha de finalización.');
      return;
    }
    if (fechaFin < fechaInicio) {
      setErrorMsg('La fecha de finalización no puede ser anterior a la fecha de inicio.');
      return;
    }
    if (descClean.length < 2 || descClean.length > 2000) {
      setErrorMsg('Ingresa una descripción o detalle del evento (2 a 2000 caracteres).');
      return;
    }

    setSaving(true);
    try {
      let imagenFondoUrl = removeCurrentImage
        ? ''
        : eventToEdit?.imagenFondo || '';

      if (isEditing) {
        if (isStorageEnabled && storage && imageFile) {
          const cleanName = imageFile.name
            .replace(/[^a-zA-Z0-9._-]/g, '_')
            .slice(-80);
          const storageRef = ref(
            storage,
            `eventos/${eventToEdit.id}/${Date.now()}_${cleanName}`
          );
          await uploadBytes(storageRef, imageFile);
          imagenFondoUrl = await getDownloadURL(storageRef);
        }

        await updateDoc(doc(db, 'eventos', eventToEdit.id), {
          organizacionAnfitriona: orgClean,
          nombreEvento: nameClean,
          fechaInicio,
          fechaFin,
          descripcion: descClean,
          imagenFondo: imagenFondoUrl,
          posicionFocal,
          updatedAt: serverTimestamp(),
        });
      } else {
        const docRef = await addDoc(collection(db, 'eventos'), {
          organizacionAnfitriona: orgClean,
          nombreEvento: nameClean,
          fechaInicio,
          fechaFin,
          descripcion: descClean,
          imagenFondo: '',
          posicionFocal,
          estado: 'cerrado',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        if (isStorageEnabled && storage && imageFile) {
          const cleanName = imageFile.name
            .replace(/[^a-zA-Z0-9._-]/g, '_')
            .slice(-80);
          const storageRef = ref(
            storage,
            `eventos/${docRef.id}/${Date.now()}_${cleanName}`
          );
          await uploadBytes(storageRef, imageFile);
          const url = await getDownloadURL(storageRef);
          await updateDoc(docRef, {
            imagenFondo: url,
            updatedAt: serverTimestamp(),
          });
        }
      }

      onClose();
    } catch (err) {
      console.error('Error guardando evento:', err);
      if (err?.code === 'permission-denied') {
        setErrorMsg(
          'Permiso denegado por Firestore. Asegúrate de haber desplegado las reglas actualizadas (firebase deploy --only firestore:rules).'
        );
      } else {
        setErrorMsg(
          `No se pudo guardar el evento (${err?.code || 'error de red'}). Inténtalo de nuevo.`
        );
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl border border-slate-200 max-w-xl w-full shadow-xl overflow-hidden my-8">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">
              {isEditing ? 'Editar Evento Programado' : 'Programar Nuevo Evento'}
            </h2>
            <p className="text-xs text-slate-500">
              Configura la portada y fechas del formulario de inscripción.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {errorMsg && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Organización anfitriona *
            </label>
            <input
              type="text"
              required
              maxLength={120}
              value={organizacionAnfitriona}
              onChange={(e) => setOrganizacionAnfitriona(e.target.value)}
              placeholder="Ej. Asambleas de Dios — Distrito Central"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-[#4880FF]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Nombre del evento *
            </label>
            <input
              type="text"
              required
              maxLength={150}
              value={nombreEvento}
              onChange={(e) => setNombreEvento(e.target.value)}
              placeholder="Ej. Convención Nacional 2026"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-[#4880FF]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Fecha de inicio *
              </label>
              <input
                type="date"
                required
                value={fechaInicio}
                onChange={(e) => {
                  setFechaInicio(e.target.value);
                  if (!fechaFin || fechaFin < e.target.value) {
                    setFechaFin(e.target.value);
                  }
                }}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-[#4880FF]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Fecha de finalización *
              </label>
              <input
                type="date"
                required
                min={fechaInicio || undefined}
                value={fechaFin}
                onChange={(e) => setFechaFin(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-[#4880FF]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Descripción / detalle *
            </label>
            <textarea
              required
              rows={3}
              maxLength={2000}
              value={descripcion}
              onChange={(e) => setDescripcion(e.target.value)}
              placeholder="Describe el propósito, lugar o indicaciones clave del evento..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-[#4880FF]"
            />
          </div>

          {isStorageEnabled ? (
            <div className="space-y-3 pt-1 border-t border-slate-100">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Imagen de fondo (opcional)
                  </label>
                  <label className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border border-dashed border-slate-300 hover:border-[#4880FF] text-xs text-slate-600 cursor-pointer">
                    <Upload className="w-4 h-4 text-[#4880FF]" />
                    <span className="truncate">
                      {imageFile ? imageFile.name : 'Subir JPG / PNG / WEBP'}
                    </span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleImageSelect}
                      className="hidden"
                    />
                  </label>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Posición focal de fotografía
                  </label>
                  <select
                    value={posicionFocal}
                    onChange={(e) => setPosicionFocal(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs bg-white focus:outline-none focus:border-[#4880FF]"
                  >
                    <option value="center center">Centro (predeterminado)</option>
                    <option value="center top">Arriba</option>
                    <option value="center bottom">Abajo</option>
                  </select>
                </div>
              </div>

              {eventToEdit?.imagenFondo && !removeCurrentImage && (
                <button
                  type="button"
                  onClick={() => {
                    setRemoveCurrentImage(true);
                    setImageFile(null);
                  }}
                  className="text-[11px] font-semibold text-rose-600 hover:underline"
                >
                  Quitar imagen actual y usar degradado institucional
                </button>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-[11px] text-slate-500">
              <ImageIcon className="w-4 h-4 text-[#203B50] shrink-0" />
              <span>
                La portada utilizará el degradado azul institucional predeterminado (almacenamiento de imágenes desactivado en plan gratuito).
              </span>
            </div>
          )}

          <div className="pt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#4880FF] hover:bg-blue-600 disabled:opacity-60 text-white text-xs font-bold"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {isEditing ? 'Guardar Cambios' : 'Crear Evento'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}