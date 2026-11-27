/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  Video,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  Youtube,
  HardDrive,
  PlayCircle,
} from 'lucide-react';
import { EmbeddedVideo } from '../lib/richText';

interface VideoEmbedListProps {
  videos: EmbeddedVideo[];
  title?: string;
  compact?: boolean;
  forPdf?: boolean;
  defaultExpanded?: boolean;
}

function PrintableVideoCard({
  video,
  index,
}: {
  video: EmbeddedVideo;
  index: number;
}) {
  const [imgError, setImgError] = useState(false);

  return (
    <div className="border border-slate-200 rounded-xl p-3 bg-slate-50 flex items-center gap-3.5 pdf-keep-together">
      <div className="w-28 h-16 rounded-lg overflow-hidden border border-slate-200 bg-slate-200 shrink-0 flex items-center justify-center relative">
        {!imgError ? (
          <img
            src={video.thumbnailUrl}
            alt={video.label}
            onError={() => setImgError(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <PlayCircle className="w-7 h-7 text-slate-500" />
        )}
      </div>

      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="font-mono font-bold text-slate-700 text-[11px]">
            {index + 1}.
          </span>
          <span
            className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider ${
              video.provider === 'youtube'
                ? 'bg-red-100 text-red-700 border border-red-200'
                : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
            }`}
          >
            {video.provider === 'youtube' ? 'VÍDEO YOUTUBE' : 'VÍDEO GOOGLE DRIVE'}
          </span>
          <span className="font-bold text-slate-900 text-xs truncate">
            {video.label}
          </span>
        </div>

        <a
          href={video.url}
          target="_blank"
          rel="noopener noreferrer"
          className="ateca-pdf-link text-[11px] text-blue-700 underline break-all block font-medium"
        >
          {video.url}
        </a>
      </div>
    </div>
  );
}

/**
 * Renderiza reproductores embebidos seguros de YouTube y Google Drive en pantalla,
 * y tarjetas imprimibles con miniatura + enlace directo clicable al exportar a PDF.
 */
export default function VideoEmbedList({
  videos,
  title,
  compact = false,
  forPdf = false,
  defaultExpanded = true,
}: VideoEmbedListProps) {
  const [collapsedMap, setCollapsedMap] = useState<Record<string, boolean>>({});

  if (videos.length === 0) return null;

  const isMultiColumn = videos.length > 1 && !compact;

  const toggleVideo = (key: string) => {
    setCollapsedMap((prev) => ({
      ...prev,
      [key]: prev[key] !== undefined ? !prev[key] : defaultExpanded,
    }));
  };

  return (
    <div className="space-y-3">
      {/* Interactive screen player list */}
      <div
        className={`${forPdf ? 'no-print' : ''} rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-3`}
      >
        <div className="flex items-center justify-between gap-2">
          <p className="font-bold text-slate-800 flex items-center gap-1.5 text-[11px] uppercase tracking-wider">
            <Video className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
            <span>{title || `Vídeos insertados (${videos.length})`}</span>
          </p>
          <span className="text-[10px] text-slate-500 font-medium hidden sm:inline">
            Reproducción directa o apertura externa
          </span>
        </div>

        <div className={`grid gap-3 ${isMultiColumn ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'}`}>
          {videos.map((v, idx) => {
            const key = `${v.provider}:${v.id}`;
            const isCollapsed =
              collapsedMap[key] !== undefined ? collapsedMap[key] : !defaultExpanded;

            return (
              <div
                key={key}
                className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-2xs"
              >
                {/* Video Header */}
                <div className="px-3 py-2 bg-slate-50 border-b border-slate-200/80 flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-mono font-bold text-slate-500 text-[11px] shrink-0">
                      {idx + 1}.
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 border ${
                        v.provider === 'youtube'
                          ? 'bg-red-50 text-red-700 border-red-200'
                          : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      }`}
                    >
                      {v.provider === 'youtube' ? (
                        <Youtube className="w-3 h-3" />
                      ) : (
                        <HardDrive className="w-3 h-3" />
                      )}
                      {v.provider === 'youtube' ? 'YouTube' : 'Google Drive'}
                    </span>
                    <span className="font-bold text-slate-800 truncate text-[11px]">
                      {v.label}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <a
                      href={v.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2 py-1 rounded-md bg-white border border-slate-200 hover:bg-indigo-50 text-blue-600 hover:text-blue-800 text-[10px] font-bold inline-flex items-center gap-1 transition-colors"
                      title="Abrir vídeo en una ventana nueva"
                    >
                      <span>Abrir</span>
                      <ExternalLink className="w-2.5 h-2.5" />
                    </a>
                    <button
                      type="button"
                      onClick={() => toggleVideo(key)}
                      className="p-1 rounded-md bg-white border border-slate-200 hover:bg-slate-100 text-slate-600 cursor-pointer"
                      title={isCollapsed ? 'Mostrar reproductor' : 'Ocultar reproductor'}
                    >
                      {isCollapsed ? (
                        <ChevronDown className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronUp className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Responsive 16:9 iframe player */}
                {!isCollapsed && (
                  <div>
                    <div className="w-full aspect-video bg-slate-900">
                      <iframe
                        src={v.embedUrl}
                        title={v.label}
                        loading="lazy"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                        allowFullScreen
                        referrerPolicy="strict-origin-when-cross-origin"
                        className="w-full h-full border-0"
                      />
                    </div>
                    {v.provider === 'gdrive' && (
                      <p className="px-3 py-1.5 bg-emerald-50/50 border-t border-emerald-100 text-[10px] text-emerald-800">
                        Nota: En Google Drive, asegúrate de compartir el vídeo como{' '}
                        <strong>«Cualquier persona con el enlace puede ver»</strong> para su
                        reproducción directa.
                      </p>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Print-ready clickable video cards for PDF export */}
      {forPdf && (
        <div className="print-only space-y-2.5">
          <h4 className="font-extrabold text-[11px] text-slate-800 uppercase tracking-wider flex items-center gap-1.5 border-b border-slate-200 pb-1.5">
            {title || `Vídeos Adjuntos (${videos.length})`}
          </h4>
          <div className="space-y-2">
            {videos.map((v, idx) => (
              <div key={`pdf-${v.provider}:${v.id}`}>
                <PrintableVideoCard video={v} index={idx} />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
