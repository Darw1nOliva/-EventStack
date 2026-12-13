import React from 'react';
import { Calendar } from 'lucide-react';
import { formatEventDateRange } from '../utils/eventDateHelper';

const SAFE_FOCAL_POSITIONS = ['center center', 'center top', 'center bottom'];
const FIREBASE_STORAGE_URL_REGEX =
  /^https:\/\/firebasestorage\.googleapis\.com\/[a-zA-Z0-9_./%?=&-]+$/;
const BLOB_PREVIEW_REGEX = /^blob:https?:\/\/[^"')\s]+$/;

export default function EventHeroCover({ evento, compactPreview = false }) {
  if (!evento) return null;

  const rawUrl = typeof evento.imagenFondo === 'string' ? evento.imagenFondo.trim() : '';
  const isSafeUrl =
    FIREBASE_STORAGE_URL_REGEX.test(rawUrl) ||
    (compactPreview && BLOB_PREVIEW_REGEX.test(rawUrl));

  const safeFocal = SAFE_FOCAL_POSITIONS.includes(evento.posicionFocal)
    ? evento.posicionFocal
    : 'center center';

  const dateRangeText = formatEventDateRange(evento.fechaInicio, evento.fechaFin);

  const backgroundStyle = isSafeUrl
    ? {
        backgroundImage: `linear-gradient(90deg, rgba(16, 29, 42, 0.90) 0%, rgba(25, 45, 64, 0.78) 55%, rgba(32, 59, 80, 0.58) 100%), url("${rawUrl}")`,
        backgroundSize: 'cover',
        backgroundPosition: safeFocal,
      }
    : {
        background: 'linear-gradient(135deg, #162938 0%, #203B50 55%, #2B4C66 100%)',
      };

  return (
    <header
      style={backgroundStyle}
      className={`w-full rounded-none relative overflow-hidden flex items-center ${
        compactPreview
          ? 'min-h-[220px] py-8 px-6'
          : 'min-h-[320px] md:min-h-[390px] py-12 md:py-16 px-5 sm:px-8'
      }`}
    >
      <div className="w-full max-w-[850px] mx-auto">
        {/* 1. Organización anfitriona */}
        {evento.organizacionAnfitriona && (
          <p
            className="font-dmsans font-semibold text-[13px] uppercase text-white/85"
            style={{ letterSpacing: '1.8px' }}
          >
            {evento.organizacionAnfitriona}
          </p>
        )}

        {/* 2. Nombre del evento */}
        <h1
          className={`font-manrope font-extrabold text-white mt-3 max-w-[850px] ${
            compactPreview
              ? 'text-[24px] md:text-[32px]'
              : 'text-[30px] md:text-[44px]'
          }`}
          style={{
            lineHeight: 1.15,
            letterSpacing: '-1px',
          }}
        >
          {evento.nombreEvento}
        </h1>

        {/* 3. Rango de fechas */}
        {dateRangeText && (
          <div className="mt-4 inline-flex items-center gap-2 font-dmsans font-medium text-[15px] text-white/90">
            <Calendar className="w-4 h-4 text-white/80 shrink-0" />
            <span>{dateRangeText}</span>
          </div>
        )}

        {/* 4. Descripción / detalle */}
        {evento.descripcion && (
          <p
            className="font-dmsans font-normal text-[15px] text-[#E2E8F0] max-w-[700px] whitespace-pre-line"
            style={{
              lineHeight: 1.7,
              marginTop: compactPreview ? '16px' : '24px',
            }}
          >
            {evento.descripcion}
          </p>
        )}
      </div>
    </header>
  );
}
