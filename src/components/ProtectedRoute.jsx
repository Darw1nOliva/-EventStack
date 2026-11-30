import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function ProtectedRoute({ children, allowedRoles = [] }) {
  const { user, profile, loading, getDefaultRouteForRole } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F5F6FA] flex items-center justify-center">
        <div className="bg-white px-6 py-4 rounded-2xl shadow-sm border border-slate-200 text-sm font-semibold text-slate-600">
          Verificando sesión segura...
        </div>
      </div>
    );
  }

  if (!user || !profile || profile.estado !== 'activo') {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles.length > 0 && !allowedRoles.includes(profile.rol)) {
    return <Navigate to={getDefaultRouteForRole(profile.rol)} replace />;
  }

  return children;
}
