import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { QrCode, ArrowLeft, AlertCircle, Loader2, Lock } from 'lucide-react';

export default function Login() {
  const { user, profile, loading, login, logout } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!loading && user && profile) {
      if (profile.estado !== 'activo') {
        logout();
        setError('Tu cuenta se encuentra archivada o suspendida. Contacta al administrador.');
        return;
      }
      if (profile.rol === 'super_admin') navigate('/admin', { replace: true });
      else if (profile.rol === 'facturacion') navigate('/facturacion', { replace: true });
      else navigate('/scanner', { replace: true });
    }
  }, [user, profile, loading, navigate, logout]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(email.trim(), password);
    } catch (err) {
      console.error('Error de inicio de sesión:', err);
      setError('Credenciales incorrectas o cuenta sin permisos de acceso.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F6F8] flex flex-col justify-center px-4 py-12">
      <div className="max-w-md w-full mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#687786] hover:text-[#1D2935]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Volver al inicio
          </Link>

          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-[#203B50] flex items-center justify-center text-white">
              <QrCode className="w-4 h-4" />
            </div>
            <span
              style={{ fontFamily: "'Manrope', sans-serif" }}
              className="font-extrabold text-sm text-[#1D2935]"
            >
              eventosAD
            </span>
          </div>
        </div>

        <div className="bg-white rounded-[12px] border border-[#E5E9EE] p-7 sm:p-8 shadow-xs space-y-5">
          <div>
            <h1
              style={{ fontFamily: "'Manrope', sans-serif" }}
              className="text-xl font-extrabold text-[#1D2935]"
            >
              Acceso al Equipo
            </h1>
            <p className="text-xs text-[#687786] mt-1">
              Ingresa con tu cuenta institucional autorizada.
            </p>
          </div>

          {error && (
            <div className="flex items-start gap-2 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#1D2935] mb-1.5">
                Correo electrónico
              </label>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="usuario@eventosad.org"
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E9EE] text-sm focus:outline-none focus:border-[#203B50]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1D2935] mb-1.5">
                Contraseña
              </label>
              <input
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E9EE] text-sm focus:outline-none focus:border-[#203B50]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-lg bg-[#203B50] hover:bg-[#192f40] disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Verificando...
                </>
              ) : (
                <>
                  <Lock className="w-4 h-4" />
                  Iniciar Sesión
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
