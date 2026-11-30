import React, { useEffect, useState } from 'react';
import { createUserWithEmailAndPassword, signOut } from 'firebase/auth';
import { collection, deleteDoc, doc, onSnapshot, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { Plus, Archive, RotateCcw, Trash2, AlertTriangle, X } from 'lucide-react';
import { db, secondaryAuth } from '../config/firebase';
import { useAuth } from '../context/AuthContext';
import AppShell from '../components/AppShell';

export default function TeamManagement() {
  const { profile } = useAuth();
  const [team, setTeam] = useState([]);
  const [form, setForm] = useState({ nombre: '', correo: '', password: '', rol: 'staff' });
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const unsub = onSnapshot(collection(db, 'usuarios'), (snap) => {
      setTeam(snap.docs.map((d) => ({ uid: d.id, ...d.data() })));
    });
    return () => unsub();
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    setMessage('');
    setError('');
    setSubmitting(true);
    try {
      // Instancia secundaria: NO cierra la sesión del Super Admin
      const cred = await createUserWithEmailAndPassword(
        secondaryAuth,
        form.correo.trim().toLowerCase(),
        form.password
      );

      await setDoc(doc(db, 'usuarios', cred.user.uid), {
        nombre: form.nombre.trim(),
        correo: form.correo.trim().toLowerCase(),
        rol: form.rol,
        estado: 'activo',
        fechaCreacion: serverTimestamp(),
      });

      await signOut(secondaryAuth);
      setForm({ nombre: '', correo: '', password: '', rol: 'staff' });
      setMessage('Colaborador creado correctamente sin cerrar tu sesión.');
    } catch (err) {
      console.error(err);
      setError(err?.code === 'auth/email-already-in-use'
        ? 'Ese correo ya está registrado en Firebase Authentication.'
        : 'No se pudo crear el colaborador. Verifica que la contraseña tenga al menos 6 caracteres.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (member) => {
    const ok = window.confirm(
      `¿Eliminar el perfil de ${member.nombre} en Firestore?\n\nNota de seguridad (F-10): Esto revoca su acceso al instante, pero su correo seguirá ocupado en Firebase Authentication hasta que lo elimines desde la Consola de Firebase. Si solo deseas bloquearlo temporalmente, usa "Archivar".`
    );
    if (!ok) return;
    await deleteDoc(doc(db, 'usuarios', member.uid));
    setMessage(`Perfil de ${member.nombre} eliminado de Firestore.`);
  };

  return (
    <AppShell>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Gestión de Equipo (RBAC)</h1>
          <p className="text-sm text-slate-500">
            Crea colaboradores con instancia secundaria y gestiona roles o bloqueos en tiempo real.
          </p>
        </div>

        {message && (
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-800 flex justify-between">
            <span>{message}</span>
            <button onClick={() => setMessage('')}><X className="w-4 h-4" /></button>
          </div>
        )}
        {error && (
          <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="bg-white rounded-2xl border border-slate-200/80 p-6 h-fit">
            <h3 className="font-extrabold text-slate-900 text-base mb-4">Nuevo Colaborador</h3>
            <form onSubmit={handleCreate} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nombre Completo *</label>
                <input
                  type="text"
                  required
                  value={form.nombre}
                  onChange={(e) => setForm({ ...form, nombre: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Correo Electrónico *</label>
                <input
                  type="email"
                  required
                  value={form.correo}
                  onChange={(e) => setForm({ ...form, correo: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Contraseña Temporal (mín. 6) *</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Rol Asignado</label>
                <select
                  value={form.rol}
                  onChange={(e) => setForm({ ...form, rol: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm"
                >
                  <option value="staff">Staff (Solo Escáner Puerta)</option>
                  <option value="facturacion">Facturación y Caja</option>
                  <option value="super_admin">Super Admin</option>
                </select>
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full bg-[#4880FF] hover:bg-blue-600 text-white font-bold py-2.5 rounded-xl text-xs flex items-center justify-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                {submitting ? 'Creando...' : 'Crear Colaborador'}
              </button>
            </form>
          </div>

          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/80 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-100">
                    <th className="py-3.5 px-4">Colaborador</th>
                    <th className="py-3.5 px-4">Rol</th>
                    <th className="py-3.5 px-4">Estado</th>
                    <th className="py-3.5 px-4 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {team.map((m) => {
                    const isSelf = m.uid === profile?.uid;
                    return (
                      <tr key={m.uid} className={m.estado !== 'activo' ? 'bg-slate-50 opacity-75' : ''}>
                        <td className="py-3.5 px-4">
                          <div className="font-bold text-slate-900">
                            {m.nombre} {isSelf && <span className="ml-1 text-[10px] px-2 py-0.5 rounded bg-blue-50 text-[#4880FF]">TÚ</span>}
                          </div>
                          <div className="text-xs text-slate-500">{m.correo}</div>
                        </td>
                        <td className="py-3.5 px-4">
                          <select
                            disabled={isSelf}
                            value={m.rol}
                            onChange={(e) => updateDoc(doc(db, 'usuarios', m.uid), { rol: e.target.value })}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-bold disabled:opacity-50"
                          >
                            <option value="super_admin">Super Admin</option>
                            <option value="facturacion">Facturación</option>
                            <option value="staff">Staff</option>
                          </select>
                        </td>
                        <td className="py-3.5 px-4">
                          <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                            m.estado === 'activo' ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                          }`}>
                            {m.estado === 'activo' ? 'Activo' : 'Archivado'}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          {!isSelf && (
                            <div className="inline-flex items-center gap-1">
                              <button
                                onClick={() => updateDoc(doc(db, 'usuarios', m.uid), {
                                  estado: m.estado === 'activo' ? 'archivado' : 'activo',
                                })}
                                title={m.estado === 'activo' ? 'Archivar acceso' : 'Reactivar acceso'}
                                className="p-2 rounded-lg text-slate-500 hover:bg-amber-50 hover:text-amber-600"
                              >
                                {m.estado === 'activo' ? <Archive className="w-4 h-4" /> : <RotateCcw className="w-4 h-4" />}
                              </button>
                              <button
                                onClick={() => handleDelete(m)}
                                title="Eliminar perfil"
                                className="p-2 rounded-lg text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
