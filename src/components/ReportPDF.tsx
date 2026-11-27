/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import {
  Printer,
  ArrowLeft,
  ShieldAlert,
  FileText,
  Trash2,
  UserCheck,
  Edit3,
  ExternalLink,
  CheckCircle2,
  Star,
  Link2,
} from 'lucide-react';
import { Reserva, detectConsecutiveSessionsCount } from '../types';
import {
  getValoraciones,
  getConfig,
  getAtecaCoordinators,
  deleteValoracionByReserva,
} from '../lib/storage';
import {
  extractLinksFromRichText,
  ExtractedLink,
  extractVideosFromRichText,
  EmbeddedVideo,
} from '../lib/richText';
import RichTextDisplay from './RichTextDisplay';
import VideoEmbedList from './VideoEmbedList';

interface ReportPDFProps {
  booking: Reserva;
  onCancel: () => void;
  onRefresh?: () => void;
  onEditValuation?: () => void;
}

const formatDurationBadge = (periodos: number, mins: number): string => {
  const perLabel = periodos === 1 ? '1 periodo lectivo' : `${periodos} periodos lectivos`;
  if (mins >= 60) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    const hm = m > 0 ? `${h} h ${m} min` : `${h} h`;
    return `${perLabel} (${mins} min · ${hm})`;
  }
  return `${perLabel} (${mins} min)`;
};

export default function ReportPDF({
  booking,
  onCancel,
  onRefresh,
  onEditValuation,
}: ReportPDFProps) {
  const config = getConfig();
  const valoraciones = getValoraciones();

  // Find related valuation if any
  const valuation = useMemo(() => {
    return valoraciones.find((v) => v.id_reserva === booking.id_reserva);
  }, [booking, valoraciones]);

  // Initially booked vs definitive periods & real minutes
  const bookedPeriodos = detectConsecutiveSessionsCount(booking.hora_inicio, booking.hora_fin);
  const numPeriodos = valuation?.num_periodos || bookedPeriodos;
  const minutosReales = valuation?.duracion_minutos_reales || Math.round(numPeriodos * 55);
  const durationChanged =
    numPeriodos !== bookedPeriodos || minutosReales !== Math.round(bookedPeriodos * 55);

  // Available coordinators for signing the report
  const availableCoordinators = useMemo(() => getAtecaCoordinators(), []);
  const defaultCoord =
    availableCoordinators.find(
      (c) =>
        c.id_usuario === valuation?.coordinador_firmante_id ||
        c.email.toLowerCase() === (valuation?.coordinador_firmante_email || '').toLowerCase() ||
        c.nombre === valuation?.coordinador_firmante_nombre
    ) || availableCoordinators[0];

  const [selectedCoordId, setSelectedCoordId] = useState<string>(defaultCoord?.id_usuario || 'u-1');
  const activeCoord =
    availableCoordinators.find((c) => c.id_usuario === selectedCoordId) || defaultCoord;

  // Ordered, deduplicated index of all clickable links across the report
  const orderedReportLinks = useMemo(() => {
    const sources = [
      valuation?.evidencias_generadas,
      valuation?.mejoras_futuras,
      valuation?.aspectos_positivos,
      valuation?.dificultades,
      valuation?.observaciones_finales,
      booking.objetivo_didactico,
      booking.descripcion_actividad,
      booking.recursos_necesarios,
    ];
    const seen = new Set<string>();
    const list: ExtractedLink[] = [];
    for (const src of sources) {
      for (const item of extractLinksFromRichText(src)) {
        if (!seen.has(item.url)) {
          seen.add(item.url);
          list.push(item);
        }
      }
    }
    return list;
  }, [booking, valuation]);

  // Ordered, deduplicated YouTube / Google Drive videos across the report
  const orderedReportVideos = useMemo(() => {
    const sources = [
      valuation?.evidencias_generadas,
      valuation?.mejoras_futuras,
      valuation?.aspectos_positivos,
      valuation?.dificultades,
      valuation?.observaciones_finales,
      booking.objetivo_didactico,
      booking.descripcion_actividad,
      booking.recursos_necesarios,
    ];
    const seen = new Set<string>();
    const list: EmbeddedVideo[] = [];
    for (const src of sources) {
      for (const item of extractVideosFromRichText(src)) {
        const key = `${item.provider}:${item.id}`;
        if (!seen.has(key)) {
          seen.add(key);
          list.push(item);
        }
      }
    }
    return list;
  }, [booking, valuation]);

  const handlePrint = () => {
    window.print();
  };

  const handleDeleteReport = () => {
    if (!valuation) return;
    if (
      window.confirm(
        `¿Deseas eliminar definitivamente este informe y su valoración didáctica de ${booking.profesor}? La reserva se conservará en el calendario pero el informe quedará limpio y borrado.`
      )
    ) {
      deleteValoracionByReserva(booking.id_reserva);
      if (onRefresh) onRefresh();
      onCancel();
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Top action bar buttons (hidden when printing) */}
      <div className="bg-slate-900 text-white rounded-2xl p-4 flex flex-col md:flex-row justify-between items-stretch md:items-center gap-4 no-print shadow-sm border border-slate-800">
        <div className="flex items-center space-x-3 text-xs md:text-sm">
          <FileText className="w-5 h-5 text-emerald-400 shrink-0" />
          <div>
            <p className="font-bold">Generador de Informes de Evidencia</p>
            <p className="text-[11px] text-slate-300">
              Formatos oficiales de innovación Aula ATECA Canarias
            </p>
          </div>
        </div>

        {/* Dynamic Coordinator Selector on the fly & Actions */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 bg-slate-800/90 border border-slate-700 px-2.5 py-1.5 rounded-lg text-xs">
            <UserCheck className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
            <span className="text-[10px] text-slate-400 font-bold uppercase hidden sm:inline">
              Firmante:
            </span>
            <select
              value={selectedCoordId}
              onChange={(e) => setSelectedCoordId(e.target.value)}
              className="bg-transparent text-white font-bold text-xs outline-none cursor-pointer"
              title="Cambiar el coordinador firmante en este informe"
            >
              {availableCoordinators.map((c) => (
                <option key={c.id_usuario} value={c.id_usuario} className="bg-slate-900 text-white">
                  {c.nombre} ({c.rol === 'ADMIN' ? 'Admin' : 'Coord.'})
                </option>
              ))}
            </select>
          </div>

          {onEditValuation && (
            <button
              type="button"
              onClick={onEditValuation}
              id="btn_edit_report_valuation"
              className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600/90 hover:bg-indigo-500 text-white rounded-lg text-xs font-semibold cursor-pointer transition-colors"
              title="Editar la ficha de valoración posterior, periodos reales o enlaces"
            >
              <Edit3 className="h-3.5 w-3.5" />{' '}
              {valuation ? 'Editar Valoración' : 'Completar Valoración'}
            </button>
          )}

          {valuation && (
            <button
              type="button"
              onClick={handleDeleteReport}
              id="btn_delete_report"
              className="flex items-center gap-1.5 px-3 py-1.5 bg-rose-950/60 hover:bg-rose-900/80 text-rose-300 border border-rose-800/60 rounded-lg text-xs font-semibold cursor-pointer transition-colors"
              title="Eliminar esta memoria y dejar limpio el informe de la reserva"
            >
              <Trash2 className="h-3.5 w-3.5 text-rose-400" /> Eliminar Informe
            </button>
          )}

          <button
            type="button"
            onClick={onCancel}
            id="btn_back_report"
            className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 active:bg-slate-600 rounded-lg text-xs font-semibold cursor-pointer text-white transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Volver al Calendario
          </button>
          <button
            type="button"
            onClick={handlePrint}
            id="btn_do_print"
            className="flex items-center gap-1.5 px-4 py-1.5 bg-emerald-600 hover:bg-emerald-500 font-bold rounded-lg text-xs cursor-pointer text-white shadow-xs transition-colors"
          >
            <Printer className="h-3.5 w-3.5" /> Imprimir / Guardar PDF
          </button>
        </div>
      </div>

      {/* Main Print Container Sheet */}
      <div className="print-area bg-white border border-slate-300 p-8 md:p-12 shadow-md rounded-xl max-w-4xl mx-auto text-slate-800 font-sans leading-relaxed relative">
        {/* Header - Layout Oficial Consejería de Educación / Gobierno de Canarias */}
        <div className="border-b-4 border-slate-900 pb-5 pl-1 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div className="flex items-center gap-4">
            {config.logo_centro && (
              <div className="h-16 w-auto max-w-[110px] flex items-center justify-center shrink-0">
                <img
                  src={config.logo_centro}
                  alt="Logo del Centro"
                  className="max-h-16 w-auto object-contain"
                />
              </div>
            )}
            <div>
              <p className="text-[10px] font-black tracking-widest text-slate-400 uppercase font-mono">
                GOBIERNO DE CANARIAS • CONSEJERÍA DE EDUCACIÓN
              </p>
              <h1 className="text-xl font-black text-slate-900 uppercase mt-0.5 tracking-tight font-serif">
                {config.nombre_centro || 'IES AGUSTÍN DE BETANCOURT'}
              </h1>
              <p className="text-xs text-slate-600 font-bold mt-0.5">
                {config.nombre_aula || 'Aula ATECA de Innovación'}
              </p>
            </div>
          </div>
          <div className="bg-slate-50 border border-slate-200 px-4 py-2.5 rounded-lg text-center font-mono select-none self-end sm:self-auto shrink-0 shadow-2xs">
            <span className="text-[10px] text-slate-400 block font-bold leading-none">
              CÓDIGO INFORME
            </span>
            <span className="text-xs font-black text-slate-800 leading-none block mt-1.5">
              ATECA-{booking.id_reserva.toUpperCase()}
            </span>
          </div>
        </div>

        {/* Title */}
        <div className="my-8 text-center bg-slate-50 border-y border-slate-200 py-4 rounded-lg">
          <h2 className="text-base font-extrabold tracking-tight uppercase text-slate-900 font-mono">
            Informe de actividad • Evidencia de Innovación Pedagógica
          </h2>
          <p className="text-[11px] text-slate-400 text-center font-bold mt-1">
            Conforme a las directrices de Formación Profesional y Tecnologías Disruptivas
          </p>
        </div>

        {/* SECTION 1: DATOS GENERALES */}
        <div className="space-y-6">
          <div>
            <h3 className="font-extrabold text-xs uppercase tracking-wider text-slate-900 border-b-2 border-slate-800 pb-1 mb-3">
              1. Datos Generales de la Reserva
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-y-4 gap-x-6 text-xs">
              <div>
                <span className="text-slate-400 font-bold block mb-0.5 uppercase tracking-wide text-[9px]">
                  Nombre del Centro
                </span>
                <span className="font-bold text-slate-800">
                  {config.nombre_centro || 'IES Agustín de Betancourt'}
                </span>
              </div>
              <div>
                <span className="text-slate-400 font-bold block mb-0.5 uppercase tracking-wide text-[9px]">
                  Nombre del Aula
                </span>
                <span className="font-bold text-slate-800">
                  {config.nombre_aula || 'Aula ATECA'}
                </span>
              </div>
              <div>
                <span className="text-slate-400 font-bold block mb-0.5 uppercase tracking-wide text-[9px]">
                  Coordinador del Aula / Firmante
                </span>
                <span className="font-bold text-slate-800">
                  {activeCoord?.nombre || config.nombre_coordinador || 'José Domingo Pacheco Díaz'}
                </span>
                <span className="text-slate-500 block text-[10px]">
                  {activeCoord?.rol === 'ADMIN'
                    ? 'Administrador / Coordinador ATECA'
                    : 'Coordinador Aula ATECA'}
                </span>
              </div>
              <div>
                <span className="text-slate-400 font-bold block mb-0.5 uppercase tracking-wide text-[9px]">
                  Profesor Responsable
                </span>
                <span className="font-bold text-slate-800">{booking.profesor}</span>
                <span className="text-slate-500 block text-[10px]">{booking.email}</span>
              </div>
              <div>
                <span className="text-slate-400 font-bold block mb-0.5 uppercase tracking-wide text-[9px]">
                  Fecha y Periodos Lectivos Definitivos
                </span>
                <span className="font-bold text-slate-800">
                  {booking.fecha_actividad.split('-').reverse().join('/')} ({booking.hora_inicio} -{' '}
                  {booking.hora_fin})
                </span>
                <span className="text-emerald-700 font-bold block text-[10px] mt-0.5">
                  {formatDurationBadge(numPeriodos, minutosReales)}
                </span>
                {durationChanged && (
                  <span className="text-slate-400 block text-[9px] mt-0.5">
                    Reserva inicial: {bookedPeriodos}{' '}
                    {bookedPeriodos === 1 ? 'periodo' : 'periodos'} ({bookedPeriodos * 55} min)
                  </span>
                )}
              </div>
              <div>
                <span className="text-slate-400 font-bold block mb-0.5 uppercase tracking-wide text-[9px]">
                  Grupo de Alumnado
                </span>
                <span className="font-bold text-slate-800">{booking.grupo}</span>
              </div>
              <div>
                <span className="text-slate-400 font-bold block mb-0.5 uppercase tracking-wide text-[9px]">
                  Módulo o Materia
                </span>
                <span className="font-bold text-slate-800">{booking.modulo_materia_area}</span>
              </div>
              <div>
                <span className="text-slate-400 font-bold block mb-0.5 uppercase tracking-wide text-[9px]">
                  Zona ATECA utilizada
                </span>
                <span className="font-bold text-slate-800">{booking.zona_principal}</span>
              </div>
              <div>
                <span className="text-slate-400 font-bold block mb-0.5 uppercase tracking-wide text-[9px]">
                  Número de Alumnos
                </span>
                <span className="font-bold text-slate-800">{booking.numero_alumnos} asistentes</span>
              </div>
              <div>
                <span className="text-slate-400 font-bold block mb-0.5 uppercase tracking-wide text-[9px]">
                  Estado de la actividad
                </span>
                <span className="font-black text-slate-900 uppercase">{booking.estado}</span>
              </div>
            </div>
          </div>

          {/* SECTION 2: CONTEXTO CURRICULAR */}
          <div>
            <h3 className="font-extrabold text-xs uppercase tracking-wider text-slate-900 border-b-2 border-slate-800 pb-1 mb-2">
              2. Contexto Curricular
            </h3>
            <p className="text-xs text-slate-700 leading-relaxed">
              La actividad forma parte integrada del currículo de la etapa educativa{' '}
              <strong>{booking.nivel}</strong> del departamento de{' '}
              <strong>{booking.departamento}</strong>, cumpliendo con los criterios de evaluación
              del bloque temático asociado.
            </p>
          </div>

          {/* SECTION 3: ZONA ATECA UTILIZADA */}
          <div>
            <h3 className="font-extrabold text-xs uppercase tracking-wider text-slate-900 border-b-2 border-slate-800 pb-1 mb-2">
              3. Detalle de Zona Tecnológica
            </h3>
            <p className="text-xs text-slate-700 leading-relaxed">
              La actividad se ha coordinado en el aula completa focalizando en la zona técnica:{' '}
              <strong>{booking.zona_principal}</strong>. Esta zona incorpora recursos y hardware
              especializados idóneos para simular contextos de productividad real en la empresa
              educativa actual.
            </p>
          </div>

          {/* SECTION 4: OBJETIVO DIDÁCTICO */}
          <div>
            <h3 className="font-extrabold text-xs uppercase tracking-wider text-slate-900 border-b-2 border-slate-800 pb-1 mb-2">
              4. Objetivo Didáctico Principal
            </h3>
            <div className="text-xs text-slate-700 leading-relaxed bg-slate-50 p-3 rounded-lg border border-slate-200">
              <RichTextDisplay content={booking.objetivo_didactico} />
            </div>
          </div>

          {/* SECTION 5: DESCRIPCIÓN DE LA ACTIVIDAD */}
          <div>
            <h3 className="font-extrabold text-xs uppercase tracking-wider text-slate-900 border-b-2 border-slate-800 pb-1 mb-2">
              5. Descripción de la Actividad
            </h3>
            <div className="text-xs text-slate-700 leading-relaxed bg-slate-50/50 p-4 rounded-lg border border-slate-100">
              <RichTextDisplay content={booking.descripcion_actividad} />
            </div>
          </div>

          {/* SECTION 6: RECURSOS UTILIZADOS */}
          <div>
            <h3 className="font-extrabold text-xs uppercase tracking-wider text-slate-900 border-b-2 border-slate-800 pb-1 mb-2">
              6. Recursos Técnicos Utilizados
            </h3>
            <div className="text-xs text-slate-700 leading-relaxed bg-slate-50/50 p-3 rounded-lg border border-slate-100">
              <RichTextDisplay
                content={booking.recursos_necesarios}
                fallback="Uso del equipamiento estándar e instalaciones del aula completa."
              />
            </div>
            {booking.necesita_apoyo && (
              <p className="text-xs font-bold text-slate-700 mt-2">
                * Requirió el soporte presencial de personal del centro para coordinar la conexión
                o calibración del material tecnológico específico.
              </p>
            )}
          </div>

          {/* PAGE BREAK PREPARATION FOR PRINTING VALUATIONS IF COMPLETED */}
          <div className={`${valuation ? 'page-break mt-10 pt-8' : ''}`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b-2 border-slate-800 pb-1 mb-4 gap-2">
              <h3 className="font-extrabold text-xs uppercase tracking-wider text-slate-900">
                7. Desarrollo y Evidencias de Ejecución (Valoración posterior)
              </h3>
              <span className="text-[10px] font-bold text-slate-700 bg-slate-100 px-2.5 py-0.5 rounded border border-slate-200">
                Duración definitiva: {formatDurationBadge(numPeriodos, minutosReales)}
              </span>
            </div>

            {valuation ? (
              <div className="space-y-5">
                {/* 7.1 ASPECTOS POSITIVOS DESTACADOS (antes omitido en el PDF) */}
                <div>
                  <h4 className="font-bold text-[11px] text-slate-500 uppercase mb-1">
                    7.1. Aspectos Positivos Destacados
                  </h4>
                  <div className="text-xs text-slate-700 leading-relaxed bg-slate-50 p-3 rounded-lg border border-slate-200">
                    <RichTextDisplay
                      content={valuation.aspectos_positivos}
                      fallback="Sin anotaciones registradas."
                      italicFallback
                    />
                  </div>
                </div>

                {/* 7.2 EVIDENCIAS GENERADAS */}
                <div>
                  <h4 className="font-bold text-[11px] text-slate-500 uppercase mb-1">
                    7.2. Evidencias Tecnológicas y Educativas Generadas
                  </h4>
                  <div className="text-xs text-slate-700 leading-relaxed bg-slate-50 p-3 rounded-lg border border-slate-200">
                    <RichTextDisplay
                      content={valuation.evidencias_generadas}
                      fallback="Sin evidencias registradas."
                      italicFallback
                    />
                  </div>
                </div>

                {/* 8. VALORACIÓN DOCENTE, CUMPLIMIENTO E INNOVACIÓN */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pdf-keep-together">
                  <div>
                    <h4 className="font-bold text-[11px] text-slate-500 uppercase mb-1">
                      8. Valoración Didáctica del Docente y Ejecución
                    </h4>
                    <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 text-xs space-y-1.5">
                      <div className="flex items-center gap-1.5">
                        <div className="flex items-center gap-0.5">
                          {[1, 2, 3, 4, 5].map((s) => (
                            <Star
                              key={s}
                              className={`w-3.5 h-3.5 ${
                                s <= valuation.valoracion_general
                                  ? 'fill-amber-400 text-amber-500'
                                  : 'text-slate-300'
                              }`}
                            />
                          ))}
                        </div>
                        <span className="font-bold text-slate-800 ml-1">
                          {valuation.valoracion_general} de 5 estrellas
                        </span>
                      </div>
                      <p className="text-slate-600 flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>
                          {valuation.realizada_como_prevista
                            ? 'Realizada según la planificación prevista'
                            : 'Ejecutada con adaptaciones / imprevistos'}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div>
                    <h4 className="font-bold text-[11px] text-slate-500 uppercase mb-1">
                      Consideración como Actividad de Innovación
                    </h4>
                    <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 text-xs flex items-center justify-between gap-2 h-[68px]">
                      <span className="font-bold text-slate-800">¿Innovación Pedagógica?</span>
                      <span
                        className={`px-2.5 py-1 rounded-full font-black text-[10px] shrink-0 ${
                          valuation.actividad_innovacion
                            ? 'bg-slate-900 text-white'
                            : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {valuation.actividad_innovacion ? 'SÍ, INNOVACIÓN' : 'METODOLOGÍA ACTIVA'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  {/* 9. DIFICULTADES ENCONTRADAS */}
                  <div>
                    <h4 className="font-bold text-[11px] text-slate-500 uppercase mb-1">
                      9. Dificultades o Contingencias Encontradas
                    </h4>
                    <div className="text-slate-700 bg-slate-50/50 p-3 rounded-lg border border-slate-200 leading-relaxed min-h-16">
                      <RichTextDisplay
                        content={valuation.dificultades}
                        fallback="Ninguna reseñable por el docente responsable."
                        italicFallback
                      />
                    </div>
                  </div>

                  {/* 10. MEJORAS FUTURAS */}
                  <div>
                    <h4 className="font-bold text-[11px] text-slate-500 uppercase mb-1">
                      10. Propuestas de Mejora Sugeridas
                    </h4>
                    <div className="text-slate-700 bg-slate-50/50 p-3 rounded-lg border border-slate-200 leading-relaxed min-h-16">
                      <RichTextDisplay
                        content={valuation.mejoras_futuras}
                        fallback="Mantener la misma dinámica docente de cara al futuro."
                        italicFallback
                      />
                    </div>
                  </div>
                </div>

                {/* 11. OBSERVACIONES FINALES */}
                <div>
                  <h4 className="font-bold text-[11px] text-slate-500 uppercase mb-1">
                    11. Observaciones Generales Finales
                  </h4>
                  <div className="text-xs text-slate-700 bg-slate-50/50 p-3 rounded-lg border border-slate-200 leading-relaxed">
                    <RichTextDisplay
                      content={valuation.observaciones_finales}
                      fallback="Ficha didáctica y evidencia pedagógica completada conforme a la normativa de evaluación formativa de FP Canaria."
                      italicFallback
                    />
                  </div>
                </div>
              </div>
            ) : (
              <div className="bg-amber-50 border border-amber-200 text-amber-800 p-4 rounded-xl text-xs flex items-start gap-3">
                <ShieldAlert className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold uppercase tracking-wide text-[10px] mb-1">
                    MEMORIA DE VALORACIÓN DIDÁCTICA PENDIENTE
                  </p>
                  <p className="leading-relaxed">
                    El informe técnico se encuentra pre-elaborado, pero los datos referentes al
                    Desarrollo, Valoración Docente y Evidencias (puntos 7 a 11) aparecerán
                    impresos una vez que el profesor acceda a su Panel de Profesor y complete la
                    correspondiente <strong>Ficha de valoración posterior</strong>.
                  </p>
                </div>
              </div>
            )}

            {/* EMBEDDED YOUTUBE & GOOGLE DRIVE VIDEOS (Interactive on screen, clickable cards in PDF) */}
            {orderedReportVideos.length > 0 && (
              <div className="mt-6">
                <VideoEmbedList
                  videos={orderedReportVideos}
                  title={`Vídeos y Material Audiovisual Adjunto (${orderedReportVideos.length})`}
                  forPdf
                />
              </div>
            )}

            {/* ORDERED CLICKABLE LINKS INDEX (PDF & SCREEN) */}
            {orderedReportLinks.length > 0 && (
              <div className="mt-6 bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2 text-xs pdf-keep-together">
                <h4 className="font-extrabold text-[11px] text-slate-800 uppercase tracking-wider flex items-center gap-1.5 border-b border-slate-200 pb-1.5">
                  <Link2 className="w-3.5 h-3.5 text-indigo-600" />
                  Índice Ordenado de Enlaces y Evidencias Externas ({orderedReportLinks.length})
                </h4>
                <ol className="space-y-1.5 pt-1">
                  {orderedReportLinks.map((lnk, index) => (
                    <li key={lnk.url} className="flex items-start gap-2 text-xs">
                      <span className="font-mono font-bold text-slate-700 shrink-0">
                        {index + 1}.
                      </span>
                      <div className="min-w-0 break-all">
                        {lnk.label !== lnk.url && (
                          <span className="font-semibold text-slate-800 mr-1.5">{lnk.label}:</span>
                        )}
                        <a
                          href={lnk.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="ateca-pdf-link text-blue-700 hover:text-blue-900 underline font-medium inline-flex items-center gap-1"
                        >
                          <span>{lnk.url}</span>
                          <ExternalLink className="w-3 h-3 shrink-0 no-print" />
                        </a>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </div>
        </div>

        {/* Closing layout & signatures */}
        <div className="mt-14 pt-8 border-t border-slate-200 grid grid-cols-2 gap-8 text-center text-[10px] pdf-keep-together">
          <div>
            <p className="font-bold text-slate-400 uppercase tracking-widest text-[8px] mb-8">
              Firma del Coordinador del Aula / Administrador
            </p>
            <div className="w-32 mx-auto h-0.5 bg-slate-300 mb-2" />
            <p className="font-extrabold text-slate-900 text-xs">
              {activeCoord?.nombre || config.nombre_coordinador || 'José Domingo Pacheco Díaz'}
            </p>
            <p className="text-slate-600 font-semibold text-[10px] mt-0.5">
              {activeCoord?.rol === 'ADMIN'
                ? 'Administrador / Coordinador Aula ATECA'
                : 'Coordinador Aula ATECA'}
            </p>
            <p className="text-slate-400 text-[9px] mt-0.5">
              {activeCoord?.email || config.email_coordinador || 'jpacdia@gobiernodecanarias.org'}
            </p>
          </div>
          <div>
            <p className="font-bold text-slate-400 uppercase tracking-widest text-[8px] mb-8">
              Firma del Profesor/a Responsable
            </p>
            <div className="w-32 mx-auto h-0.5 bg-slate-300 mb-2" />
            <p className="font-extrabold text-slate-900 text-xs">{booking.profesor}</p>
            <p className="text-slate-600 font-semibold text-[10px] mt-0.5">{booking.email}</p>
            <p className="text-slate-500 text-[10px] mt-0.5">Profesor/a Responsable</p>
          </div>
        </div>

        <div className="mt-10 text-center text-[9px] text-slate-400 font-bold border-t border-slate-200 pt-3 select-none">
          Documento descriptivo elaborado y persistido mediante Gestor Web ATECA. Generado del
          estado oficial actual en {new Date().toLocaleDateString('es-ES')}.
        </div>
      </div>
    </div>
  );
}
