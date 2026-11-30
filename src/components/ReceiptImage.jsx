import React, { useEffect, useState } from 'react';
import { ref, getDownloadURL } from 'firebase/storage';
import { Image as ImageIcon } from 'lucide-react';
import { storage } from '../config/firebase';

export default function ReceiptImage({ path, className = 'max-h-72 w-full object-contain rounded-xl' }) {
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(Boolean(path));
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    if (!path) {
      setUrl('');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');
    getDownloadURL(ref(storage, path))
      .then((downloadUrl) => {
        if (active) setUrl(downloadUrl);
      })
      .catch((err) => {
        console.error('Error cargando comprobante:', err);
        if (active) setError('No se pudo cargar el comprobante desde Storage.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [path]);

  if (!path) {
    return (
      <div className="rounded-xl border-2 border-dashed border-slate-200 bg-slate-50 p-6 flex flex-col items-center justify-center text-center">
        <ImageIcon className="w-8 h-8 text-slate-300 mb-2" />
        <p className="text-xs font-semibold text-slate-500">Sin comprobante adjunto</p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-8 text-center text-xs font-semibold text-slate-500">
        Cargando comprobante seguro...
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-center text-xs font-semibold text-rose-700">
        {error}
      </div>
    );
  }

  return <img src={url} alt="Comprobante de pago" className={className} />;
}

