import React, { useRef } from 'react';
import { QRCodeCanvas } from 'qrcode.react';
import { Download, QrCode, CheckCircle2 } from 'lucide-react';

export default function QrTicketCard({ attendee }) {
  const qrWrapperRef = useRef(null);

  const handleDownloadPng = () => {
    const sourceCanvas = qrWrapperRef.current?.querySelector('canvas');
    if (!sourceCanvas) return;

    const padding = 28;
    const footerHeight = 46;
    const exportCanvas = document.createElement('canvas');
    exportCanvas.width = sourceCanvas.width + padding * 2;
    exportCanvas.height = sourceCanvas.height + padding * 2 + footerHeight;

    const ctx = exportCanvas.getContext('2d');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, exportCanvas.width, exportCanvas.height);
    ctx.drawImage(sourceCanvas, padding, padding);

    ctx.fillStyle = '#1E293B';
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      `${attendee.nombre} ${attendee.apellido}`.slice(0, 32),
      exportCanvas.width / 2,
      sourceCanvas.height + padding + 22
    );

    ctx.fillStyle = '#4880FF';
    ctx.font = 'bold 12px monospace';
    ctx.fillText(
      attendee.id,
      exportCanvas.width / 2,
      sourceCanvas.height + padding + 42
    );

    const link = document.createElement('a');
    link.download = `Pase-QR-${attendee.id}.png`;
    link.href = exportCanvas.toDataURL('image/png');
    link.click();
  };

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-slate-200/80 overflow-hidden max-w-md mx-auto">
      <div className="bg-[#4880FF] px-6 py-5 text-white text-center">
        <div className="inline-flex items-center gap-1.5 bg-white/15 px-3 py-1 rounded-full text-xs font-semibold mb-2">
          <CheckCircle2 className="w-3.5 h-3.5" />
          Pase Digital Oficial
        </div>
        <h3 className="text-xl font-extrabold">
          {attendee.nombre} {attendee.apellido}
        </h3>
        <p className="text-blue-100 text-xs mt-1">
          {attendee.iglesiaNombre} • {attendee.paisOrigen}
        </p>
      </div>

      <div className="p-6 flex flex-col items-center">
        <div
          ref={qrWrapperRef}
          className="p-4 bg-white rounded-2xl border-2 border-dashed border-slate-200 shadow-inner"
        >
          <QRCodeCanvas
            value={attendee.id}
            size={210}
            level="H"
            includeMargin={false}
          />
        </div>

        <span className="mt-3 px-3 py-1 rounded-lg bg-slate-100 font-mono text-xs font-bold text-slate-700">
          {attendee.id}
        </span>

        <div className="flex flex-wrap items-center justify-center gap-2 mt-4">
          {attendee.esPastor && (
            <span className="px-3 py-1 rounded-full text-xs font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
              ES PASTOR
            </span>
          )}
          {attendee.requiereHospedaje && (
            <span className="px-3 py-1 rounded-full text-xs font-bold bg-cyan-50 text-cyan-700 border border-cyan-200">
              REQUIERE HOSPEDAJE
            </span>
          )}
          <span className="px-3 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200">
            Pago: Pendiente de verificación
          </span>
        </div>

        <p className="text-xs text-slate-500 text-center mt-4 leading-relaxed">
          Presenta este código QR en la puerta el día del evento. Si adjuntaste comprobante, el equipo de facturación validará tu pago.
        </p>

        <button
          type="button"
          onClick={handleDownloadPng}
          className="mt-5 w-full flex items-center justify-center gap-2 bg-[#4880FF] hover:bg-blue-600 text-white font-bold py-3 px-4 rounded-xl shadow-sm transition-colors"
        >
          <Download className="w-4 h-4" />
          Descargar Pase QR (PNG)
        </button>
      </div>
    </div>
  );
}

