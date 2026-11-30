import React, { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { auth, db } from '../config/firebase';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authMessage, setAuthMessage] = useState('');

  useEffect(() => {
    let unsubscribeProfile = null;

    const unsubscribeAuth = onAuthStateChanged(auth, (firebaseUser) => {
      if (unsubscribeProfile) {
        unsubscribeProfile();
        unsubscribeProfile = null;
      }

      if (!firebaseUser) {
        setUser(null);
        setProfile(null);
        setLoading(false);
        return;
      }

      setUser(firebaseUser);
      setLoading(true);

      const userDocRef = doc(db, 'usuarios', firebaseUser.uid);
      unsubscribeProfile = onSnapshot(
        userDocRef,
        async (snap) => {
          if (!snap.exists()) {
            setAuthMessage('Tu cuenta no tiene un perfil de colaborador asignado.');
            await signOut(auth);
            setUser(null);
            setProfile(null);
            setLoading(false);
            return;
          }

          const data = { uid: snap.id, ...snap.data() };

          // Bloqueo inmediato en tiempo real para cuentas archivadas
          if (data.estado !== 'activo') {
            setAuthMessage('Tu cuenta se encuentra ARCHIVADA. Contacta a un Super Admin.');
            await signOut(auth);
            setUser(null);
            setProfile(null);
            setLoading(false);
            return;
          }

          setAuthMessage('');
          setProfile(data);
          setLoading(false);
        },
        async (err) => {
          console.error('Error escuchando perfil de usuario:', err);
          setAuthMessage('No se pudo verificar tu perfil. Intenta iniciar sesión de nuevo.');
          await signOut(auth);
          setLoading(false);
        }
      );
    });

    return () => {
      unsubscribeAuth();
      if (unsubscribeProfile) unsubscribeProfile();
    };
  }, []);

  const login = async (email, password) => {
    setAuthMessage('');
    return signInWithEmailAndPassword(auth, email.trim(), password);
  };

  const logout = async () => {
    setAuthMessage('');
    await signOut(auth);
  };

  const getDefaultRouteForRole = (rol) => {
    if (rol === 'super_admin') return '/admin';
    if (rol === 'facturacion') return '/facturacion';
    return '/scanner';
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        loading,
        authMessage,
        setAuthMessage,
        login,
        logout,
        getDefaultRouteForRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth debe usarse dentro de AuthProvider');
  return ctx;
}
