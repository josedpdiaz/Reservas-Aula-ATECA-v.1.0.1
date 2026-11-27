/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import {
  Star,
  Check,
  AlertTriangle,
  Sparkles,
  ArrowLeft,
  Clock,
  UserCheck,
  FileText,
  Plus,
  Minus,
  RotateCcw,
} from 'lucide-react';
import { Reserva, Valoracion, detectConsecutiveSessionsCount } from '../types';
import { saveValoracion, getAtecaCoordinators } from '../lib/storage';
import { isRichTextEmpty } from '../lib/richText';
import RichTextEditor from './RichTextEditor';

interface ValuationFormProps {
  reserva: Reserva;
  existingValuation?: Valoracion;
  onSuccess: (msg: string) => void;
  onCancel: () => void;
}

const formatHoursMinutes = (mins: number): string => {
  const safeMins = Math.max(0, Math.round(mins));
  if (safeMins < 60) return `${safeMins} min`;
  const h = Math.floor(safeMins / 60);
  const m = safeMins % 60;
  return m > 0 ? `${h} h ${m} min` : `${h} h`;
};

export default function ValuationForm({
  reserva,
  existingValuation,
  onSuccess,
  onCancel,
}: ValuationFormProps) {
  // Sesiones detectadas de la reserva inicial (1, 2, 3...)
  const detectedSessions = detectConsecutiveSessionsCount(reserva.hora_inicio, reserva.hora_fin);
  const initialPeriodos = existingValuation?.num_periodos ?? detectedSessions;
  const initialDefaultMins = Math.round(initialPeriodos * 55);
  const initialMins = existingValuation?.duracion_minutos_reales ?? initialDefaultMins;

  const [numPeriodos, setNumPeriodos] = useState<number>(initialPeriodos);
  const [duracionMinutos, setDuracionMinutos] = useState<number>(initialMins);
  const [isCustomMinutes, setIsCustomMinutes] = useState<boolean>(
    existingValuation?.duracion_minutos_reales !== undefined &&
      existingValuation.duracion_minutos_reales !== initialDefaultMins
  );

  // Available coordinators for signing the report
  const availableCoordinators = useMemo(() => getAtecaCoordinators(), []);
  const defaultCoordId =
    existingValuation?.coordinador_firmante_id || availableCoordinators[0]?.id_usuario || 'u-1';
  const [selectedCoordinadorId, setSelectedCoordinadorId] = useState<string>(defaultCoordId);

  // Form fields
  const [realizadaComoPrevista, setRealizadaComoPrevista] = useState(
    existingValuation ? existingValuation.realizada_como_prevista : true
  );
  const [aspectosPositivos, setAspectosPositivos] = useState(
    existingValuation ? existingValuation.aspectos_positivos : ''
  );
  const [dificultades, setDificultades] = useState(
    existingValuation ? existingValuation.dificultades : ''
  );
  const [evidenciasGeneradas, setEvidenciasGeneradas] = useState(
    existingValuation ? existingValuation.evidencias_generadas : ''
  );
  const [mejorasFuturas, setMejorasFuturas] = useState(
    existingValuation ? existingValuation.mejoras_futuras : ''
  );
  const [valoracionGeneral, setValoracionGeneral] = useState(
    existingValuation ? existingValuation.valoracion_general : 5
  );
  const [actividadInnovacion, setActividadInnovacion] = useState(
    existingValuation ? existingValuation.actividad_innovacion : true
  );
  const [observacionesFinales, setObservacionesFinales] = useState(
    existingValuation ? existingValuation.observaciones_finales : ''
  );

  const [hoveredStar, setHoveredStar] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSetPeriodos = (nextVal: number) => {
    const safeRaw = Number.isFinite(nextVal) ? nextVal : 1;
    const clamped = Math.min(12, Math.max(0.5, Math.round(safeRaw * 2) / 2));
    setNumPeriodos(clamped);
    if (!isCustomMinutes) {
      setDuracionMinutos(Math.round(clamped * 55));
    }
  };

  const handleQuickPeriodo = (n: number) => {
    setNumPeriodos(n);
    setIsCustomMinutes(false);
    setDuracionMinutos(Math.round(n * 55));
  };

  const handleMinutesChange = (mins: number) => {
    const safeRaw = Number.isFinite(mins) ? mins : Math.round(numPeriodos * 55);
    const clamped = Math.min(660, Math.max(5, Math.round(safeRaw)));
    setDuracionMinutos(clamped);
    setIsCustomMinutes(clamped !== Math.round(numPeriodos * 55));
  };

  const handleResetMinutes = () => {
    setDuracionMinutos(Math.round(numPeriodos * 55));
    setIsCustomMinutes(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (isRichTextEmpty(aspectosPositivos) || isRichTextEmpty(evidenciasGeneradas)) {
      setErrorMsg(
        'Por favor, completa los «Aspectos Positivos Destacados» y las «Evidencias Generadas» antes de guardar la valoración.'
      );
      return;
    }

    const chosenCoord =
      availableCoordinators.find((c) => c.id_usuario === selectedCoordinadorId) ||
      availableCoordinators[0];

    saveValoracion({
      id_reserva: reserva.id_reserva,
      realizada_como_prevista: realizadaComoPrevista,
      aspectos_positivos: aspectosPositivos,
      dificultades: dificultades,
      evidencias_generadas: evidenciasGeneradas,
      mejoras_futuras: mejorasFuturas,
      valoracion_general: valoracionGeneral,
      actividad_innovacion: actividadInnovacion,
      observaciones_finales: observacionesFinales,
      num_periodos: numPeriodos,
      duracion_minutos_reales: duracionMinutos,
      coordinador_firmante_id: chosenCoord?.id_usuario,
      coordinador_firmante_nombre: chosenCoord?.nombre,
      coordinador_firmante_email: chosenCoord?.email,
    });

    onSuccess(
      existingValuation
        ? '¡Valoración didáctica actualizada correctamente! Los cambios ya figuran en el informe oficial.'
        : '¡Valoración didáctica registrada correctamente! El estado de la reserva ha cambiado a REALIZADA.'
    );
  };

  const durationDiffersFromBooking =
    numPeriodos !== detectedSessions || duracionMinutos !== detectedSessions * 55;

  return (
    <div className="bg-white rounded-2xl shadow-xs border border-slate-200/80 overflow-hidden max-w-4xl mx-auto">
      {/* Banner */}
      <div className="bg-slate-900 px-6 py-4 flex items-center justify-between text-white border-b border-slate-800 gap-3 flex-wrap">
        <div className="flex items-center space-x-3.5">
          <div className="p-2 bg-gradient-to-br from-amber-500/20 to-emerald-500/20 rounded-xl border border-amber-500/30">
            <Sparkles className="h-5 w-5 text-amber-400" />
          </div>
          <div>
            <h2 className="text-lg font-black tracking-tight">
              {existingValuation
                ? 'Editar Valoración Posterior de la Actividad'
                : 'Valoración Posterior de la Actividad'}
            </h2>
            <p className="text-xs text-slate-300">
              Generación de Evidencias de Innovación Pedagógica
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onCancel}
          id="btn_back_val"
          className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 active:bg-slate-600 rounded-xl text-xs font-semibold cursor-pointer transition-all border border-slate-700 text-slate-200 hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Volver al Calendario
        </button>
      </div>

      <form onSubmit={handleSubmit} className="p-6 space-y-6">
        {/* Info of the activity */}
        <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-4 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div>
            <p className="text-slate-400 font-semibold uppercase tracking-wider mb-1">
              Docente y actividad
            </p>
            <p className="font-bold text-slate-800 text-sm">{reserva.profesor}</p>
            <p className="text-slate-500 mt-0.5">
              {reserva.modulo_materia_area} — {reserva.grupo} ({reserva.nivel})
            </p>
          </div>
          <div>
            <p className="text-slate-400 font-semibold uppercase tracking-wider mb-1">
              Zona ATECA y Horario reservado
            </p>
            <p className="font-bold text-slate-800 text-sm flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-slate-800" />
              {reserva.zona_principal}
            </p>
            <p className="text-slate-500 mt-0.5">
              Fecha: <strong>{reserva.fecha_actividad.split('-').reverse().join('/')}</strong> (De{' '}
              {reserva.hora_inicio} a {reserva.hora_fin})
            </p>
          </div>
        </div>

        {/* Parámetros del Informe: Periodos libres/flexibles + Minutos reales + Firma */}
        <div className="bg-gradient-to-br from-indigo-50/70 via-slate-50 to-amber-50/50 border border-indigo-200/70 rounded-xl p-4 space-y-4 text-xs shadow-2xs">
          <div className="flex items-center gap-2 text-indigo-950 font-bold border-b border-indigo-100 pb-2">
            <FileText className="w-4 h-4 text-indigo-600" />
            <span>
              Configuración de Periodos Definitivos e Identificación de Firmas para el Informe
              Oficial
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Selector Libre de Periodos Lectivos Definitivos y Minutos Reales */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <label className="font-bold text-slate-700 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-indigo-600" />
                  Periodos Lectivos Definitivos *
                </label>
                <span className="text-[10px] text-indigo-700 font-bold bg-indigo-100/80 px-2 py-0.5 rounded-md font-mono">
                  {numPeriodos} {numPeriodos === 1 ? 'periodo' : 'periodos'} ·{' '}
                  {formatHoursMinutes(duracionMinutos)}
                </span>
              </div>

              <p className="text-[11px] text-slate-500 leading-relaxed">
                Ajusta libremente el tiempo final real de la sesión si se realizaron más o menos
                periodos de los reservados inicialmente:
              </p>

              {/* Presets rápidos 1, 2, 3, 4 */}
              <div className="grid grid-cols-4 gap-1.5">
                {[1, 2, 3, 4].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => handleQuickPeriodo(n)}
                    className={`py-1.5 px-2 text-center rounded-lg border font-bold text-xs transition-all cursor-pointer ${
                      numPeriodos === n && !isCustomMinutes
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <span>{n} {n === 1 ? 'Per.' : 'Per.'}</span>
                    <span className="block text-[10px] font-normal opacity-80">{n * 55}m</span>
                  </button>
                ))}
              </div>

              {/* Control libre +/- periodos + minutos reales */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                <div className="bg-white border border-slate-200 rounded-xl p-2.5 space-y-1.5">
                  <span className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                    Nº Periodos (libre)
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleSetPeriodos(numPeriodos - 1)}
                      disabled={numPeriodos <= 0.5}
                      title="Disminuir periodos"
                      className="p-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed text-slate-700"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <input
                      type="number"
                      min={0.5}
                      max={12}
                      step={0.5}
                      value={numPeriodos}
                      onChange={(e) => handleSetPeriodos(parseFloat(e.target.value))}
                      className="w-full text-center py-1 px-2 border border-slate-200 rounded-lg text-xs font-black font-mono text-slate-800 outline-none focus:border-indigo-500"
                    />
                    <button
                      type="button"
                      onClick={() => handleSetPeriodos(numPeriodos + 1)}
                      disabled={numPeriodos >= 12}
                      title="Aumentar periodos"
                      className="p-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed text-slate-700"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-2.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                      Minutos reales
                    </span>
                    {isCustomMinutes && (
                      <button
                        type="button"
                        onClick={handleResetMinutes}
                        title={`Restablecer a ${Math.round(numPeriodos * 55)} min`}
                        className="text-[10px] font-bold text-indigo-600 hover:underline flex items-center gap-0.5 cursor-pointer"
                      >
                        <RotateCcw className="w-2.5 h-2.5" /> {Math.round(numPeriodos * 55)}m
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={5}
                      max={660}
                      step={5}
                      value={duracionMinutos}
                      onChange={(e) => handleMinutesChange(parseInt(e.target.value, 10))}
                      className="w-full text-center py-1 px-2 border border-slate-200 rounded-lg text-xs font-black font-mono text-slate-800 outline-none focus:border-indigo-500"
                    />
                    <span className="text-[11px] font-bold text-slate-500 shrink-0">min</span>
                  </div>
                </div>
              </div>

              {durationDiffersFromBooking && (
                <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1.5 rounded-lg font-medium">
                  Reserva inicial: {detectedSessions}{' '}
                  {detectedSessions === 1 ? 'periodo' : 'periodos'} ({detectedSessions * 55} min) →{' '}
                  <strong>
                    Definitivo: {numPeriodos} {numPeriodos === 1 ? 'periodo' : 'periodos'} (
                    {duracionMinutos} min)
                  </strong>
                </p>
              )}
            </div>

            {/* Selector de Coordinador Firmante */}
            <div className="space-y-1.5">
              <label className="block font-bold text-slate-700 flex items-center gap-1.5">
                <UserCheck className="w-3.5 h-3.5 text-indigo-600" />
                Coordinador/a ATECA que Firma el Informe *
              </label>
              <p className="text-[11px] text-slate-500">
                Selecciona al coordinador o administrador que suscribirá este informe oficial:
              </p>
              <select
                value={selectedCoordinadorId}
                onChange={(e) => setSelectedCoordinadorId(e.target.value)}
                className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:border-indigo-400 cursor-pointer shadow-2xs mt-1"
              >
                {availableCoordinators.map((c) => (
                  <option key={c.id_usuario} value={c.id_usuario}>
                    {c.nombre} (
                    {c.rol === 'ADMIN' ? 'Administrador / Coordinador' : 'Coordinador ATECA'})
                  </option>
                ))}
              </select>
              <p className="text-[10px] text-slate-500 italic pt-1 leading-relaxed">
                * En el informe siempre firmará el docente solicitante ({reserva.profesor}) como
                profesor usuario responsable y el coordinador seleccionado.
              </p>
            </div>
          </div>
        </div>

        {errorMsg && (
          <div className="p-3.5 bg-red-50 border border-red-200 text-red-600 text-xs rounded-xl font-medium flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* 1. ¿Realizada como prevista? */}
        <div className="space-y-3">
          <label className="block text-sm font-bold text-slate-700">
            1. ¿Se realizó la actividad tal y como estaba prevista? *
          </label>
          <div className="flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              onClick={() => setRealizadaComoPrevista(true)}
              className={`flex-1 py-2.5 px-4 rounded-xl text-xs font-bold border transition-all cursor-pointer flex items-center justify-center gap-2 ${
                realizadaComoPrevista
                  ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              Sí, se cumplieron todos los objetivos
            </button>
            <button
              type="button"
              onClick={() => setRealizadaComoPrevista(false)}
              className={`flex-1 py-2.5 px-4 rounded-xl text-xs font-bold border transition-all cursor-pointer flex items-center justify-center gap-2 ${
                !realizadaComoPrevista
                  ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              No, surgieron imprevistos / adaptaciones
            </button>
          </div>
        </div>

        {/* 2, 3, 4, 5: Cajas enriquecidas ampliables con listas y enlaces ordenados clicables */}
        <div className="space-y-5">
          <RichTextEditor
            id="val_aspectos_positivos"
            label="2. Aspectos Positivos Destacados"
            required
            value={aspectosPositivos}
            onChange={setAspectosPositivos}
            minHeight={110}
            placeholder="¿Qué ha funcionado mejor? Motivación, asimilación de conceptos, dinámicas grupales..."
          />

          <RichTextEditor
            id="val_dificultades"
            label="3. Dificultades / Retos Encontrados"
            value={dificultades}
            onChange={setDificultades}
            minHeight={96}
            placeholder="¿Hubo problemas de tiempo, técnicos, de espacio o de organización con los alumnos?..."
          />

          <RichTextEditor
            id="val_evidencias"
            label="4. Evidencias Generadas (Enlaces a carpetas, producciones, podcast, vídeos...)"
            required
            value={evidenciasGeneradas}
            onChange={setEvidenciasGeneradas}
            minHeight={110}
            placeholder="Especifica enlaces de Drive, blogs, podcasts grabados, piezas 3D o productos de innovación (los enlaces aparecerán ordenados y clicables aquí y en el PDF)..."
          />

          <RichTextEditor
            id="val_mejoras"
            label="5. Propuestas de Mejora para futuras sesiones"
            value={mejorasFuturas}
            onChange={setMejorasFuturas}
            minHeight={96}
            placeholder="Consejos, recursos o cambios de cara al próximo uso del Aula ATECA con este u otros grupos..."
          />
        </div>

        {/* 6 & 7. Valoración y de innovación */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center pt-3 border-t border-slate-100">
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-2">
              6. Valoración General del equipamiento ATECA *
            </label>
            <div className="flex items-center space-x-1">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setValoracionGeneral(star)}
                  onMouseEnter={() => setHoveredStar(star)}
                  onMouseLeave={() => setHoveredStar(null)}
                  className="p-1 hover:scale-110 active:scale-90 transition-all cursor-pointer"
                >
                  <Star
                    className={`h-7 w-7 ${
                      (hoveredStar !== null ? star <= hoveredStar : star <= valoracionGeneral)
                        ? 'fill-amber-400 text-amber-400'
                        : 'text-slate-300 fill-transparent'
                    }`}
                  />
                </button>
              ))}
              <span className="text-xs font-semibold text-slate-500 ml-2">
                ({valoracionGeneral} de 5 estrellas)
              </span>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600 mb-2">
              7. Grado de Innovación Pedagógica del Centro
            </label>
            <div className="flex items-center space-x-2">
              <input
                type="checkbox"
                id="act_innovacion_inp"
                checked={actividadInnovacion}
                onChange={(e) => setActividadInnovacion(e.target.checked)}
                className="h-4 w-4 rounded-sm text-slate-800 border-slate-300 focus:ring-slate-400 cursor-pointer"
              />
              <label
                htmlFor="act_innovacion_inp"
                className="text-xs font-medium text-slate-700 cursor-pointer select-none"
              >
                ¿Consideras esta actividad como Innovación Pedagógica?
              </label>
            </div>
            <p className="text-[11px] text-slate-400 mt-1">
              Conlleva metodologías activas, aprendizaje basado en retos o tecnologías disruptivas.
            </p>
          </div>
        </div>

        {/* 8. Observaciones finales */}
        <RichTextEditor
          id="val_observaciones_finales"
          label="8. Observaciones / Comentarios Finales (Opcional)"
          value={observacionesFinales}
          onChange={setObservacionesFinales}
          minHeight={88}
          placeholder="Comentarios adicionales que quieras registrar para la memoria del Aula ATECA..."
        />

        {/* Action Buttons */}
        <div className="flex justify-end items-center gap-3 border-t border-slate-100 pt-5">
          <button
            type="button"
            onClick={onCancel}
            id="btn_cancel_valuation"
            className="px-4 py-2 hover:bg-slate-100 active:bg-slate-200 text-slate-600 rounded-xl text-xs font-semibold transition-all cursor-pointer"
          >
            Atrás
          </button>
          <button
            type="submit"
            id="btn_submit_valuation"
            className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 active:bg-slate-700 text-white rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 shadow-sm"
          >
            <Check className="h-4 w-4" />{' '}
            {existingValuation
              ? 'Actualizar valoración didáctica'
              : 'Guardar valoración didáctica'}
          </button>
        </div>
      </form>
    </div>
  );
}
