/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { 
  BookOpen, Calendar as CalendarIcon, ShieldAlert, CheckCircle, 
  Settings, Award, FileText, LogIn, LogOut, 
  PlusCircle, Activity, BookmarkCheck, ShieldCheck, Mail, Bell, Inbox,
  Sun, Moon, Sparkles, Edit3, CalendarX, HeartHandshake, Trash2,
  RotateCcw, Clock, KeyRound, ArrowLeft, RefreshCw, GraduationCap
} from 'lucide-react';

import { Usuario, Reserva, APP_VERSION } from './types';
import { 
  initializeStorage, getReservas, getValoraciones, 
  getCurrentUser, setCurrentUser, loginByEmail, getConfig,
  getTheme, setTheme, deleteReserva, cancelReserva,
  getFontSize, setFontSize, updateReservaEstado, getUsuarios,
  syncWithServer, checkAndTriggerValuationReminders, hasBookingConcluded,
  checkAndTriggerWeeklyReminders, checkAndTriggerStandbyReservas,
  confirmReservaDocente, isAllowedLoginEmail, isTeacherAccredited
} from './lib/storage';
import { notifyAulaLiberada, notifyReservaAprobada } from './lib/emailService';
import { requestLoginCode, verifyLoginCode } from './lib/authService';

import CalendarView from './components/CalendarView';
import BookingForm from './components/BookingForm';
import ValuationForm from './components/ValuationForm';
import CoordinatorPanel from './components/CoordinatorPanel';
import AdminPanel from './components/AdminPanel';
import ReportPDF from './components/ReportPDF';
import PrivacyModal from './components/PrivacyModal';
import MyBookingsView from './components/MyBookingsView';
import NotificationSettingsModal from './components/NotificationSettingsModal';
import EmailLogsModal from './components/EmailLogsModal';
import { useDeviceDetection } from './lib/useDeviceDetection';
import RichTextDisplay from './components/RichTextDisplay';

export default function App() {
  const device = useDeviceDetection();
  const [tick, setTick] = useState(0);
  const forceUpdate = () => setTick(p => p + 1);

  // Initialize App Databases inside localStorage and hydrate from central Hostinger server
  useEffect(() => {
    initializeStorage();
    // IMPORTANTE: NO llamar checkAndTriggerValuationReminders() aquí de forma síncrona.
    // Los recordatorios se ejecutan SOLO después de sincronizar con el servidor (runSyncAndReminders),
    // para garantizar que las valoraciones ya guardadas en el servidor se reflejan en localStorage
    // antes de decidir si se envía un recordatorio. Evita falsos positivos.
    forceUpdate();

    const runSyncAndReminders = async () => {
      // 1. Sincronizar con servidor primero (actualiza localStorage con datos del servidor)
      const updated = await syncWithServer();
      // 2. Solo DESPUÉS de sincronizar, comprobar si faltan valoraciones
      const remindersTriggered = await checkAndTriggerValuationReminders();
      const weeklyTriggered = await checkAndTriggerWeeklyReminders();
      const standbyTriggered = await checkAndTriggerStandbyReservas();
      if (updated || remindersTriggered || weeklyTriggered || standbyTriggered) {
        forceUpdate();
        const cur = getCurrentUser();
        if (cur) setUser(cur);
      }
    };

    // Sincronización inmediata al cargar
    runSyncAndReminders();

    // Auto-sincronización periódica cada 20 segundos y al volver a enfocar la ventana
    const timer = setInterval(() => {
      runSyncAndReminders();
    }, 20000);

    const handleFocus = () => {
      runSyncAndReminders();
    };

    window.addEventListener('focus', handleFocus);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', handleFocus);
    };
  }, []);

  // App States
  const [user, setUser] = useState<Usuario | null>(() => getCurrentUser());
  const [loginEmail, setLoginEmail] = useState('');
  const [loginError, setLoginError] = useState('');

  // 2FA OTP Login States
  const [loginStep, setLoginStep] = useState<'email' | 'otp'>('email');
  const [loginCode, setLoginCode] = useState('');
  const [isRequestingCode, setIsRequestingCode] = useState(false);
  const [isVerifyingCode, setIsVerifyingCode] = useState(false);
  const [countdownSeconds, setCountdownSeconds] = useState(300);
  const [resendCooldown, setResendCooldown] = useState(0);

  // Countdown timer for 5 minutes (300 seconds)
  useEffect(() => {
    if (loginStep !== 'otp' || countdownSeconds <= 0) return;
    const interval = setInterval(() => {
      setCountdownSeconds(prev => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [loginStep, countdownSeconds]);

  // Resend cooldown timer (30 seconds)
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const interval = setInterval(() => {
      setResendCooldown(prev => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [resendCooldown]);

  const formatCountdown = (totalSecs: number) => {
    const mins = Math.floor(totalSecs / 60);
    const secs = totalSecs % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  // 2-Theme State (intermediate, dark) - Modo Claro Eliminado
  const [theme, setThemeState] = useState<'intermediate' | 'dark'>(() => getTheme());

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  const handleThemeChange = (newTheme: 'intermediate' | 'dark') => {
    setThemeState(newTheme);
    setTheme(newTheme);
    triggerToast(`Tema visual cambiado a: ${newTheme === 'dark' ? 'Modo Oscuro' : 'Modo Claro'}`);
  };

  // Font Size Zoom State (85% a 130%)
  const [fontSize, setFontSizeState] = useState<number>(() => getFontSize());

  useEffect(() => {
    document.documentElement.style.fontSize = `${fontSize}%`;
  }, [fontSize]);

  const handleIncreaseFont = () => {
    setFontSizeState(prev => {
      const next = Math.min(130, prev + 10);
      setFontSize(next);
      triggerToast(`Tamaño de fuente: ${next}%`);
      return next;
    });
  };

  const handleDecreaseFont = () => {
    setFontSizeState(prev => {
      const next = Math.max(85, prev - 10);
      setFontSize(next);
      triggerToast(`Tamaño de fuente: ${next}%`);
      return next;
    });
  };

  const handleResetFont = () => {
    setFontSizeState(100);
    setFontSize(100);
    triggerToast(`Tamaño de fuente restablecido al 100%`);
  };

  // Active Navigation Screen State
  const [activeTab, setActiveTab] = useState<'calendar' | 'my-bookings' | 'coordinator' | 'admin'>('calendar');

  // Secondary sub-screen States for CRUD Modals/Views
  const [currentAction, setCurrentAction] = useState<'view' | 'new-booking' | 'edit-booking' | 'new-valuation' | 'view-report' | 'view-booking-detail'>('view');
  const [selectedBooking, setSelectedBooking] = useState<Reserva | null>(null);
  const [bookingToEdit, setBookingToEdit] = useState<Reserva | null>(null);
  const [detailReleaseModal, setDetailReleaseModal] = useState(false);
  const [detailReleaseMode, setDetailReleaseMode] = useState<'cancel' | 'delete'>('cancel');
  const [detailReleaseMotivo, setDetailReleaseMotivo] = useState('');
  
  // Custom Date and hours pre-selected from visual calendar grid clicks
  const [initialBookingDate, setInitialBookingDate] = useState<string | undefined>(undefined);
  const [initialStartTime, setInitialStartTime] = useState<string | undefined>(undefined);
  const [initialEndTime, setInitialEndTime] = useState<string | undefined>(undefined);

  // Privacy & RGPD modal state
  const [showPrivacyModal, setShowPrivacyModal] = useState(false);

  // Dynamic browser tab title
  useEffect(() => {
    document.title = 'Gestor de Aula ATECA';
  }, []);

  // Email notifications & logs modals
  const [notificationModalOpen, setNotificationModalOpen] = useState(false);
  const [emailLogsModalOpen, setEmailLogsModalOpen] = useState(false);

  // Success notify toast state
  const [toastMsg, setToastMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Update list context when operations conclude
  const handleUpdate = () => {
    forceUpdate();
    setUser(getCurrentUser());
  };

  const triggerToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToastMsg({ text, type });
    setTimeout(() => setToastMsg(null), 5000);
  };

  // Procesar enlaces de confirmación de asistencia o liberación de reserva recibidos por correo electrónico
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const confirmId = params.get('confirm_booking');
      const releaseId = params.get('release_booking');

      if (confirmId) {
        const reservas = getReservas();
        const booking = reservas.find(r => r.id_reserva === confirmId);
        if (booking) {
          const res = confirmReservaDocente(confirmId);
          if (res.success) {
            triggerToast(res.message);
          } else {
            triggerToast(`⚠️ ${res.message}`);
          }
          forceUpdate();
        }
        window.history.replaceState({}, '', window.location.pathname);
      } else if (releaseId) {
        const reservas = getReservas();
        const booking = reservas.find(r => r.id_reserva === releaseId);
        if (booking) {
          if (hasBookingConcluded(booking.fecha_actividad, booking.hora_fin)) {
            triggerToast('⚠️ No es posible liberar: el tiempo de esta reserva ya ha transcurrido.');
          } else if (booking.estado === 'APROBADA' || booking.estado === 'PENDIENTE') {
            setSelectedBooking(booking);
            setDetailReleaseModal(true);
            triggerToast(`ℹ️ Has solicitado liberar la reserva de ${booking.modulo_materia_area}. Elige una opción y confirma.`);
          }
        }
        window.history.replaceState({}, '', window.location.pathname);
      }
    } catch (err) {
      console.warn('Error al procesar parámetros de URL:', err);
    }
  }, []);

  // Switch logins simulation with single click!
  const handleProfileSwitch = (emailAddr: string) => {
    const res = loginByEmail(emailAddr);
    if (res.success) {
      setUser(res.user || null);
      setLoginError('');
      triggerToast(`Sesión cambiada a: ${res.user?.nombre} (${res.user?.rol})`);
      
      // Auto adjust appropriate view tab for the switched role
      if (res.user?.rol === 'ADMIN') {
        setActiveTab('admin');
      } else if (res.user?.rol === 'COORDINADOR') {
        setActiveTab('coordinator');
      } else {
        setActiveTab('calendar');
      }
      setCurrentAction('view');
    } else {
      triggerToast(res.error || 'Error al cambiar de usuario.', 'error');
    }
  };

  const handleRequestCode = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setLoginError('');

    const emailClean = loginEmail.trim().toLowerCase();
    if (!emailClean) {
      setLoginError('Suministra una dirección de correo válida.');
      return;
    }

    if (!isAllowedLoginEmail(emailClean)) {
      setLoginError('Acceso restringido: Debes identificarte con tu cuenta oficial del Gobierno de Canarias (@gobiernodecanarias.org).');
      return;
    }

    setIsRequestingCode(true);
    try {
      const res = await requestLoginCode(emailClean);
      if (res.success) {
        setLoginStep('otp');
        setCountdownSeconds(res.expiresIn || 300);
        setResendCooldown(30);
        triggerToast('Código de seguridad (6 dígitos) enviado automáticamente a tu cuenta de correo.');
      } else {
        setLoginError(res.error || 'No se pudo enviar el código de seguridad.');
      }
    } catch {
      setLoginError('Error de comunicación con el servidor central.');
    } finally {
      setIsRequestingCode(false);
    }
  };

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');

    if (countdownSeconds <= 0) {
      setLoginError('El código de seguridad ha caducado (venció a los 5 minutos). Por favor, pulsa en "Reenviar código".');
      return;
    }

    const cleanCode = loginCode.trim();
    if (cleanCode.length < 6) {
      setLoginError('Introduce el código de 6 dígitos completo.');
      return;
    }

    setIsVerifyingCode(true);
    try {
      const res = await verifyLoginCode(loginEmail.trim().toLowerCase(), cleanCode);
      if (res.success && res.user) {
        setUser(res.user);
        setLoginStep('email');
        setLoginCode('');
        setLoginEmail('');
        triggerToast(`Identificación exitosa: ${res.user.nombre}`);
        if (res.user.rol === 'ADMIN') {
          setActiveTab('admin');
        } else if (res.user.rol === 'COORDINADOR') {
          setActiveTab('coordinator');
        } else {
          setActiveTab('calendar');
        }
        setCurrentAction('view');
      } else {
        setLoginError(res.error || 'Código incorrecto. Inténtalo de nuevo.');
      }
    } catch {
      setLoginError('Error al validar el código.');
    } finally {
      setIsVerifyingCode(false);
    }
  };

  const handleBackToEmail = () => {
    setLoginStep('email');
    setLoginError('');
    setLoginCode('');
  };

  const handleLogout = () => {
    setCurrentUser(null);
    setUser(null);
    setLoginEmail('');
    setLoginCode('');
    setLoginStep('email');
    triggerToast('Has cerrado la sesión de la plataforma.');
  };

  // Calculated categories counts
  const bookings = getReservas();
  const valoraciones = getValoraciones();
  const config = getConfig();

  const myBookingsCount = bookings.filter(b => b.email === user?.email).length;
  const myPendingValuationsCount = bookings.filter(b => 
    b.email === user?.email && 
    (b.estado === 'REALIZADA' || (b.estado === 'APROBADA' && hasBookingConcluded(b.fecha_actividad, b.hora_fin))) && 
    !valoraciones.some(v => v.id_reserva === b.id_reserva)
  ).length;

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 via-slate-50 to-indigo-50/20 text-slate-800 flex flex-col font-sans selection:bg-indigo-100 selection:text-indigo-900">
      
      {/* PRIMARY APPLICATION HEADER BRAND */}
      <header className="bg-white/95 backdrop-blur-md border-b border-slate-200/80 px-4 py-3 sticky top-0 z-30 flex flex-col md:flex-row justify-between items-center gap-3 shadow-xs no-print">
        <div 
          onClick={() => {
            if (user) {
              setActiveTab('calendar');
              setCurrentAction('view');
            }
          }}
          className={`flex items-center gap-3 ${user ? 'cursor-pointer hover:opacity-90 transition-opacity select-none' : ''}`}
          title={user ? "Ir al Calendario / Almanaque" : undefined}
        >
          {config.logo_centro ? (
            <div className="h-11 px-2.5 py-1 rounded-xl bg-white border border-slate-200/80 shadow-xs flex items-center justify-center overflow-hidden shrink-0">
              <img src={config.logo_centro} alt="Logo IES Agustín de Betancourt" className="h-full w-auto max-w-[75px] object-contain" />
            </div>
          ) : (
            <div className="bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 text-white p-2.5 rounded-xl flex items-center justify-center shadow-xs border border-indigo-500/20 shrink-0">
              <BookOpen className="w-5 h-5 text-emerald-400" />
            </div>
          )}
          <div>
            <h1 className="text-lg font-black tracking-tight text-slate-900 leading-none">Gestor Aula ATECA</h1>
            <p className="text-xs text-indigo-700 font-bold mt-1 tracking-tight">
              IES Agustín de Betancourt
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* FONT SIZE CONTROLS (A- / A+) */}
          <div className="flex items-center bg-slate-100/90 p-1 rounded-xl border border-slate-200/80 shadow-2xs">
            <button
              onClick={handleDecreaseFont}
              title="Reducir tamaño de fuente (A-)"
              disabled={fontSize <= 85}
              className={`p-1 px-2 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center ${
                fontSize <= 85 ? 'opacity-30 cursor-not-allowed text-slate-400' : 'text-slate-600 hover:text-slate-900 hover:bg-white'
              }`}
            >
              <span className="text-[10px] font-black">A-</span>
            </button>

            <button
              onClick={handleResetFont}
              title="Restablecer tamaño de fuente (100%)"
              className="px-1.5 py-0.5 text-[10px] font-mono font-bold text-slate-600 hover:text-indigo-600 hover:bg-white rounded-md cursor-pointer transition-all"
            >
              {fontSize}%
            </button>

            <button
              onClick={handleIncreaseFont}
              title="Ampliar tamaño de fuente (A+)"
              disabled={fontSize >= 130}
              className={`p-1 px-2 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center ${
                fontSize >= 130 ? 'opacity-30 cursor-not-allowed text-slate-400' : 'text-slate-600 hover:text-slate-900 hover:bg-white'
              }`}
            >
              <span className="text-[12px] font-black">A+</span>
            </button>
          </div>

          {/* 2-THEME SELECTOR: CLARO / OSCURO */}
          <div className="flex items-center bg-slate-100/90 p-1 rounded-xl border border-slate-200/80 shadow-2xs">
            <button
              onClick={() => handleThemeChange('intermediate')}
              title="Tema Claro (Descanso visual / Tono neutro suave)"
              className={`p-1.5 px-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                theme === 'intermediate' ? 'bg-white text-indigo-700 shadow-xs font-black' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Sun className="w-3.5 h-3.5" /> <span className="hidden sm:inline text-[11px]">Claro</span>
            </button>
            <button
              onClick={() => handleThemeChange('dark')}
              title="Tema Oscuro (Confort visual / Noche)"
              className={`p-1.5 px-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                theme === 'dark' ? 'bg-white text-slate-900 shadow-xs font-black' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Moon className="w-3.5 h-3.5" /> <span className="hidden sm:inline text-[11px]">Oscuro</span>
            </button>
          </div>

          {user && (
            <div className="flex items-center gap-2 bg-slate-50/80 hover:bg-slate-50 border border-slate-200/80 p-1.5 pl-3 rounded-2xl text-xs transition-colors shadow-2xs">
              <div className="text-right">
                <p className="font-bold text-slate-900 text-xs">{user.nombre}</p>
                <p className="text-[10px] text-slate-500 font-medium">
                  {user.email} • <span className="font-bold text-indigo-600 uppercase tracking-wider">{user.rol}</span>
                </p>
              </div>

              {/* Botón Preferencias Notificaciones Correo */}
              <button
                onClick={() => setNotificationModalOpen(true)}
                title="Configurar avisos y notificaciones por correo"
                className="p-1.5 px-2 bg-white border border-slate-200/80 hover:bg-indigo-50 text-slate-600 hover:text-indigo-600 rounded-xl cursor-pointer font-bold transition-all text-[10px] flex items-center gap-1 shadow-2xs"
              >
                <Bell className="w-3.5 h-3.5 text-indigo-600" />
                <span className="hidden lg:inline text-[11px]">Avisos</span>
              </button>

              {/* Botón Bandeja de Auditoría de Correos (Coordinador / Admin) */}
              {(user.rol === 'COORDINADOR' || user.rol === 'ADMIN') && (
                <button
                  onClick={() => setEmailLogsModalOpen(true)}
                  title="Ver bandeja y auditoría de correos emitidos"
                  className="p-1.5 px-2 bg-white border border-slate-200/80 hover:bg-slate-100 text-slate-600 hover:text-slate-900 rounded-xl cursor-pointer font-bold transition-all text-[10px] flex items-center gap-1 shadow-2xs"
                >
                  <Inbox className="w-3.5 h-3.5 text-slate-600" />
                  <span className="hidden xl:inline text-[11px]">Bandeja</span>
                </button>
              )}

              <div className="w-px h-7 bg-slate-200"></div>
              <button
                onClick={handleLogout}
                id="btn_brand_logout"
                title="Cerrar sesión"
                className="p-1.5 px-2.5 bg-white border border-slate-200/80 hover:bg-rose-50 text-slate-600 hover:text-rose-600 rounded-xl cursor-pointer font-bold transition-all text-[10px] flex items-center gap-1 shadow-2xs"
              >
                <LogOut className="w-3 h-3" /> Salir
              </button>
            </div>
          )}
        </div>
      </header>

      {/* MAIN VIEWPORT BODY CONTAINER */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 md:p-6 space-y-6">

        {/* NOTIFY TOASTS */}
        {toastMsg && (
          <div className={`p-4 border rounded-xl shadow-md flex items-center gap-2 max-w-xl mx-auto no-print text-xs font-bold leading-normal text-slate-700 animate-slide-up ${
            toastMsg.type === 'success' 
              ? 'bg-emerald-50 border-emerald-100 text-emerald-800' 
              : 'bg-rose-50 border-rose-100 text-rose-800'
          }`}>
            <CheckCircle className={`w-5 h-5 ${toastMsg.type === 'success' ? 'text-emerald-500' : 'text-rose-500'}`} />
            <span>{toastMsg.text}</span>
          </div>
        )}

        {/* NO LOGGED IN USER ACCESS GATE */}
        {!user ? (
          <div className="max-w-md mx-auto space-y-6 pt-10 no-print">
            <div className="bg-white border border-slate-200 p-8 rounded-2xl shadow-xl space-y-6 text-center">
              {config.logo_centro ? (
                <div className="h-20 max-w-[240px] bg-white border border-slate-200/80 rounded-2xl flex items-center justify-center mx-auto shadow-xs px-4 py-2 overflow-hidden">
                  <img src={config.logo_centro} alt="Logo IES Agustín de Betancourt" className="h-full w-auto object-contain" />
                </div>
              ) : (
                <div className="w-16 h-16 bg-slate-900 text-white rounded-2xl flex items-center justify-center mx-auto shadow-md">
                  <BookOpen className="w-8 h-8 text-emerald-400" />
                </div>
              )}
              
              <div>
                <h2 className="text-2xl font-black text-slate-900 tracking-tight">Acceso Gestor ATECA</h2>
                <p className="text-xs text-indigo-700 font-bold mt-1">IES Agustín de Betancourt</p>
                <p className="text-xs text-slate-500 mt-1">Plataforma oficial de reservas y memorias didácticas</p>
              </div>

              {/* AVISO OFICIAL DE AUTENTICACIÓN GOBIERNO DE CANARIAS */}
              <div className="bg-indigo-50/90 border border-indigo-200/80 p-3.5 rounded-xl text-left text-xs leading-relaxed text-indigo-950">
                <div className="flex items-center gap-1.5 font-bold text-indigo-900 mb-1">
                  <ShieldCheck className="w-4 h-4 text-indigo-600 shrink-0" />
                  <span>Autenticación Oficial del Centro</span>
                </div>
                <p className="text-[11px] text-indigo-800 leading-relaxed">
                  Para acceder y gestionar reservas en el Aula ATECA, introduce tu cuenta oficial del Gobierno de Canarias <strong>@gobiernodecanarias.org</strong>. Un código de seis dígitos se enviará automáticamente a tu correo. Utilízalo para acceder.
                </p>
              </div>

              {loginError && (
                <div className="p-3 bg-red-50 border border-red-200 text-red-600 rounded-lg text-xs font-semibold flex items-center gap-2 text-left">
                  <ShieldAlert className="w-4.5 h-4.5 shrink-0" />
                  <span>{loginError}</span>
                </div>
              )}

              {/* PASO 1: INTRODUCIR EMAIL Y SOLICITAR CÓDIGO */}
              {loginStep === 'email' ? (
                <form onSubmit={handleRequestCode} className="space-y-4">
                  <div className="text-left">
                    <label className="block text-slate-500 font-bold text-[10px] uppercase mb-1 flex items-center gap-1.5 leading-none">
                      <Mail className="w-3.5 h-3.5 text-indigo-600" /> Cuenta institucional (@gobiernodecanarias.org)
                    </label>
                    <input
                      type="email"
                      required
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      placeholder="ej: tu_nombre@gobiernodecanarias.org"
                      className="w-full px-3 py-2.5 bg-white border border-slate-200 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 rounded-xl text-xs md:text-sm outline-none transition-all"
                    />
                  </div>

                  <button
                    type="submit"
                    id="btn_request_code"
                    disabled={isRequestingCode}
                    className="w-full bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 text-white py-2.5 font-bold text-xs rounded-xl cursor-pointer hover:shadow transition-all flex items-center justify-center gap-2"
                  >
                    {isRequestingCode ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" /> Enviando código al correo...
                      </>
                    ) : (
                      <>
                        <KeyRound className="w-4 h-4 text-indigo-300" /> Enviar Código de Acceso (5 min)
                      </>
                    )}
                  </button>
                </form>
              ) : (
                /* PASO 2: INTRODUCIR CÓDIGO OTP DE 6 DÍGITOS CON CONTADOR REGRESIVO */
                <form onSubmit={handleVerifyCode} className="space-y-4 animate-fade-in">
                  <div className="p-3 bg-slate-50 border border-slate-200/80 rounded-xl text-left space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Cuenta identificada:</span>
                      <button
                        type="button"
                        onClick={handleBackToEmail}
                        className="text-[11px] text-indigo-600 hover:underline font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <ArrowLeft className="w-3 h-3" /> Cambiar
                      </button>
                    </div>
                    <p className="text-xs font-black text-slate-800 break-all">{loginEmail}</p>
                  </div>

                  {/* TEMPORIZADOR REGRESIVO DE 5 MINUTOS */}
                  <div className={`flex items-center justify-center gap-2 p-2.5 rounded-xl text-xs font-mono font-bold transition-all border ${
                    countdownSeconds > 60
                      ? 'bg-indigo-50/80 border-indigo-200 text-indigo-900'
                      : countdownSeconds > 0
                      ? 'bg-amber-50 border-amber-200 text-amber-900'
                      : 'bg-red-50 border-red-200 text-red-700'
                  }`}>
                    <Clock className={`w-4 h-4 shrink-0 ${countdownSeconds > 0 ? 'animate-pulse' : ''}`} />
                    <span>
                      {countdownSeconds > 0
                        ? `Válido durante: ${formatCountdown(countdownSeconds)}`
                        : 'Código caducado (venció a los 5 min)'}
                    </span>
                  </div>

                  <div className="text-left space-y-1">
                    <label className="block text-slate-500 font-bold text-[10px] uppercase flex items-center gap-1.5 leading-none">
                      <KeyRound className="w-3.5 h-3.5 text-indigo-600" /> Introduce el código de 6 dígitos
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={6}
                      autoFocus
                      inputMode="numeric"
                      pattern="[0-9]*"
                      value={loginCode}
                      onChange={(e) => setLoginCode(e.target.value.replace(/\D/g, ''))}
                      placeholder="000000"
                      className="w-full px-3 py-2.5 text-center text-2xl font-black font-mono tracking-[0.4em] bg-white border border-slate-200 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 rounded-xl outline-none transition-all placeholder:tracking-normal placeholder:font-sans placeholder:text-base placeholder:text-slate-300"
                    />
                    <p className="text-[10px] text-slate-400 text-center">Revisa tu bandeja de entrada o spam si no lo ves de inmediato.</p>
                  </div>

                  <button
                    type="submit"
                    id="btn_verify_code"
                    disabled={loginCode.length < 6 || isVerifyingCode || countdownSeconds <= 0}
                    className="w-full bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 disabled:cursor-not-allowed text-white py-2.5 font-bold text-xs rounded-xl cursor-pointer hover:shadow transition-all flex items-center justify-center gap-2"
                  >
                    {isVerifyingCode ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" /> Verificando código...
                      </>
                    ) : (
                      <>
                        <LogIn className="w-4 h-4" /> Verificar e Iniciar Sesión
                      </>
                    )}
                  </button>

                  <div className="flex items-center justify-between pt-1">
                    <button
                      type="button"
                      onClick={handleBackToEmail}
                      className="text-xs text-slate-500 hover:text-slate-800 font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" /> Volver
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRequestCode()}
                      disabled={resendCooldown > 0 || isRequestingCode}
                      className="text-xs text-indigo-600 hover:text-indigo-800 disabled:text-slate-400 font-bold flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isRequestingCode ? 'animate-spin' : ''}`} />
                      {resendCooldown > 0 ? `Reenviar en (${resendCooldown}s)` : 'Reenviar código'}
                    </button>
                  </div>
                </form>
              )}

              {/* Canary priorities warning msg */}
              <div className="bg-slate-50 p-4 border border-slate-100 rounded-xl text-left text-[11px] leading-relaxed text-slate-500">
                <p className="font-bold text-slate-700 flex items-center gap-1 mb-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-slate-500" /> Nota sobre el Aula ATECA:
                </p>
                El Aula ATECA está orientada prioritariamente a <strong>Formación Profesional</strong>, aunque puede ser utilizada por otros niveles (ESO y Bachillerato) cuando la actividad esté justificada pedagógicamente y exista disponibilidad de agenda.
              </div>
            </div>
          </div>
        ) : (
          /* FULL APPLICATION SHELL FOR WORKFLOWS */
          <div className="space-y-6">

            {/* ACCESO RÁPIDO PERSISTENTE AL CALENDARIO EN MÓVIL Y TABLET (ESPECIALMENTE EN MODO VERTICAL) */}
            {device.isMobileOrTablet && (activeTab !== 'calendar' || currentAction !== 'view') && (
              <div className="bg-gradient-to-r from-indigo-900 via-indigo-950 to-slate-900 text-white p-3 px-4 rounded-2xl shadow-md border border-indigo-700/60 flex items-center justify-between gap-3 no-print animate-fade-in">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="p-2 bg-emerald-500/20 text-emerald-300 rounded-xl shrink-0">
                    <CalendarIcon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-black truncate">Aula ATECA • Almanaque</p>
                    <p className="text-[10px] text-indigo-200 truncate">
                      {device.isPortrait ? 'Modo vertical detectado' : 'Dispositivo móvil/tablet'} • Pulsa para volver al calendario maximizado
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => {
                    setActiveTab('calendar');
                    setCurrentAction('view');
                  }}
                  className="px-3.5 py-2 bg-white hover:bg-indigo-50 text-indigo-950 font-black text-xs rounded-xl shadow-xs flex items-center gap-1.5 cursor-pointer active:scale-95 transition-all shrink-0 border border-white"
                  title="Volver a la cuadrícula mensual maximizada del almanaque"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Volver al Calendario</span>
                </button>
              </div>
            )}

            {/* TAB-NAVIGATION CONTROLS FOR USER ACTION (Hidden when printing reports) */}
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 bg-white/90 backdrop-blur-md p-2 border border-slate-200/80 rounded-2xl no-print shadow-xs">
              <div className="flex flex-wrap gap-1.5 text-xs font-bold text-slate-600">
                <button
                  onClick={() => { setActiveTab('calendar'); setCurrentAction('view'); }}
                  className={`px-4 py-2 rounded-xl flex items-center gap-2 cursor-pointer transition-all ${
                    activeTab === 'calendar' && currentAction === 'view' 
                      ? 'bg-slate-900 text-white shadow-xs font-extrabold' 
                      : 'hover:bg-slate-100/80 text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <CalendarIcon className="w-4 h-4" /> Calendario / Reservas
                </button>

                {/* Professor direct bookings panel tabs */}
                <button
                  onClick={() => { setActiveTab('my-bookings'); setCurrentAction('view'); }}
                  className={`px-4 py-2 rounded-xl flex items-center gap-2 cursor-pointer relative transition-all ${
                    activeTab === 'my-bookings' && currentAction === 'view' 
                      ? 'bg-slate-900 text-white shadow-xs font-extrabold' 
                      : 'hover:bg-slate-100/80 text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <BookmarkCheck className="w-4 h-4" /> Mis Actividades ({myBookingsCount})
                  {myPendingValuationsCount > 0 && (
                    <span className="w-2 h-2 bg-rose-500 rounded-full animate-ping block border border-white"></span>
                  )}
                </button>

                {/* Coordinator dashboard panels (COORDINADOR / ADMIN ONLY) */}
                {(user.rol === 'COORDINADOR' || user.rol === 'ADMIN') && (
                  <button
                    onClick={() => { setActiveTab('coordinator'); setCurrentAction('view'); }}
                    className={`px-4 py-2 rounded-xl flex items-center gap-2 cursor-pointer transition-all ${
                      activeTab === 'coordinator' && currentAction === 'view' 
                        ? 'bg-slate-900 text-white shadow-xs font-extrabold' 
                        : 'hover:bg-slate-100/80 text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Activity className="w-4 h-4 text-emerald-500" /> Panel Coordinador
                  </button>
                )}

                {/* Administrator console settings (ADMIN ONLY) */}
                {user.rol === 'ADMIN' && (
                  <button
                    onClick={() => { setActiveTab('admin'); setCurrentAction('view'); }}
                    className={`px-4 py-2 rounded-xl flex items-center gap-2 cursor-pointer transition-all ${
                      activeTab === 'admin' && currentAction === 'view' 
                        ? 'bg-slate-900 text-white shadow-xs font-extrabold' 
                        : 'hover:bg-slate-100/80 text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Settings className="w-4 h-4 text-indigo-500" /> Administración
                  </button>
                )}
              </div>

              {/* Floating action buttons */}
              <div className="self-end sm:self-auto flex gap-2">
                <button
                  onClick={() => {
                    setInitialBookingDate(undefined);
                    setInitialStartTime(undefined);
                    setInitialEndTime(undefined);
                    setCurrentAction('new-booking');
                  }}
                  id="btn_request_booking_header"
                  className="px-4 py-2.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white rounded-xl text-xs font-bold transition-all shadow-xs hover:shadow-md cursor-pointer flex items-center gap-2 active:scale-[0.98]"
                >
                  <PlusCircle className="w-4 h-4" /> Solicitar Reserva
                </button>
              </div>
            </div>

            {/* CORE COMPONENT SWITCHBOARD LOGIC */}
            <div className="transition-all animate-fade-in">
              {(currentAction === 'new-booking' || currentAction === 'edit-booking') ? (
                <BookingForm
                  currentUser={user}
                  initialDate={initialBookingDate}
                  initialStartTime={initialStartTime}
                  initialEndTime={initialEndTime}
                  bookingToEdit={bookingToEdit}
                  onCancel={() => {
                    setBookingToEdit(null);
                    setCurrentAction('view');
                  }}
                  onSuccess={(msg) => {
                    triggerToast(msg);
                    setBookingToEdit(null);
                    setCurrentAction('view');
                    setActiveTab(bookingToEdit ? 'my-bookings' : 'calendar');
                    handleUpdate();
                  }}
                />
              ) : currentAction === 'new-valuation' && selectedBooking ? (
                <ValuationForm
                  reserva={selectedBooking}
                  existingValuation={valoraciones.find(v => v.id_reserva === selectedBooking.id_reserva)}
                  onCancel={() => setCurrentAction('view')}
                  onSuccess={(msg) => {
                    triggerToast(msg);
                    setCurrentAction('view');
                    setActiveTab('my-bookings');
                    handleUpdate();
                  }}
                />
              ) : currentAction === 'view-report' && selectedBooking ? (
                <ReportPDF
                  booking={selectedBooking}
                  onCancel={() => setCurrentAction('view')}
                  onRefresh={handleUpdate}
                  onEditValuation={
                    selectedBooking.email === user.email ||
                    user.rol === 'ADMIN' ||
                    user.rol === 'COORDINADOR'
                      ? () => setCurrentAction('new-valuation')
                      : undefined
                  }
                />
              ) : currentAction === 'view-booking-detail' && selectedBooking ? (
                /* DETAILED PREVIEW CARD FOR SECTIONS */
                <div className="bg-white rounded-xl border border-slate-200 p-6 max-w-2xl mx-auto space-y-6">
                  <div className="flex justify-between items-start pb-3 border-b border-slate-100">
                    <div>
                      <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider font-mono">ID RESERVA: {selectedBooking.id_reserva}</span>
                      <h3 className="text-lg font-black text-slate-800 mt-0.5">Detalle de Solicitud ATECA</h3>
                    </div>
                    <div className="flex items-center gap-2">
                      {selectedBooking.confirmada_por_docente && (
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 flex items-center gap-1" title="El docente ratificó formalmente su asistencia mediante el recordatorio semanal">
                          <CheckCircle className="w-3 h-3 text-emerald-600" /> Asistencia Confirmada
                        </span>
                      )}
                      <span className={`px-3 py-1 rounded-full text-xs font-bold border ${
                        selectedBooking.estado === 'APROBADA' ? 'bg-emerald-50 text-emerald-700 border-emerald-100' :
                        selectedBooking.estado === 'PENDIENTE' ? 'bg-amber-50 text-amber-700 border-amber-100' :
                        selectedBooking.estado === 'REALIZADA' ? 'bg-sky-50 text-sky-700 border-sky-100' :
                        selectedBooking.estado === 'RECHAZADA' ? 'bg-red-50 text-red-700 border-red-100' :
                        'bg-slate-50 text-slate-700'
                      }`}>
                        {selectedBooking.estado}
                      </span>
                    </div>
                  </div>

                  {/* Summary grid */}
                  <div className="grid grid-cols-2 gap-4 text-xs">
                    <div>
                      <p className="text-slate-400 font-bold uppercase tracking-wider text-[9px] mb-0.5">Docente responsable</p>
                      <p className="font-bold text-slate-800 text-sm leading-tight flex items-center gap-1.5 flex-wrap">
                        <span>{selectedBooking.profesor}</span>
                        {isTeacherAccredited(selectedBooking.email || selectedBooking.profesor) && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-full text-[9px] font-bold bg-amber-100 text-amber-800 border border-amber-300" title="Docente con competencias básicas ATECA acreditadas">
                            <GraduationCap className="w-2.5 h-2.5 text-amber-700" /> Acreditado ATECA
                          </span>
                        )}
                      </p>
                      <p className="text-slate-500 mt-0.5">{selectedBooking.email} ({selectedBooking.departamento})</p>
                    </div>
                    <div>
                      <p className="text-slate-400 font-bold uppercase tracking-wider text-[9px] mb-0.5">Fecha y rango</p>
                      <p className="font-bold text-slate-800 text-sm leading-tight">{selectedBooking.fecha_actividad.split('-').reverse().join('/')}</p>
                      <p className="text-slate-500 mt-0.5">{selectedBooking.hora_inicio} a {selectedBooking.hora_fin}</p>
                    </div>
                    <div>
                      <p className="text-slate-400 font-bold uppercase tracking-wider text-[9px] mb-0.5">Área curricular y grupo</p>
                      <p className="font-bold text-slate-800 leading-tight">{selectedBooking.modulo_materia_area}</p>
                      <p className="text-slate-500 mt-0.5">{selectedBooking.grupo} ({selectedBooking.nivel})</p>
                    </div>
                    <div>
                      <p className="text-slate-400 font-bold uppercase tracking-wider text-[9px] mb-0.5">Zona del aula</p>
                      <p className="font-bold text-slate-800">{selectedBooking.zona_principal}</p>
                      <p className="text-slate-500 mt-0.5">{selectedBooking.numero_alumnos} alumnos asistiendo</p>
                    </div>
                  </div>

                  {/* Didactic block */}
                  <div className="bg-slate-50 border border-slate-100 p-4 rounded-xl space-y-3 text-xs leading-relaxed">
                    <div>
                      <p className="font-bold text-slate-800">🎯 Objetivo didáctico:</p>
                      <div className="text-slate-600 mt-1">
                        <RichTextDisplay content={selectedBooking.objetivo_didactico} showVideos />
                      </div>
                    </div>
                    <div>
                      <p className="font-bold text-slate-800">💡 Descripción de actividad:</p>
                      <div className="text-slate-600 mt-1">
                        <RichTextDisplay content={selectedBooking.descripcion_actividad} showVideos />
                      </div>
                    </div>
                    <div>
                      <p className="font-bold text-slate-800">🛠️ Recursos y material:</p>
                      <div className="text-slate-600 mt-1">
                        <RichTextDisplay
                          content={selectedBooking.recursos_necesarios}
                          fallback="Ninguno especificado"
                          italicFallback
                          showVideos
                        />
                      </div>
                    </div>
                  </div>

                  {selectedBooking.en_standby_por_no_confirmar && selectedBooking.estado === 'PENDIENTE' && (
                    <div className="p-3.5 bg-amber-50 border border-amber-300 rounded-xl flex items-start gap-2.5 text-xs text-amber-900 leading-normal">
                      <Clock className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
                      <div>
                        <p className="font-bold text-amber-950">Reserva en Standby (Sin confirmar tras 48h del recordatorio semanal)</p>
                        <p className="mt-0.5 text-amber-800">
                          Esta franja horaria se encuentra provisionalmente disponible para reasignación o desplazamiento por parte de la Coordinación/Administración si otro docente o ciclo de FP lo solicita.
                        </p>
                      </div>
                    </div>
                  )}

                  {selectedBooking.observaciones_coordinador && (
                    <div className="p-3 bg-indigo-50 border border-indigo-100 text-indigo-900 rounded-lg text-xs leading-normal">
                      💬 <strong>Indicación de Coordinación:</strong><br />
                      <span className="text-indigo-900 block mt-0.5">{selectedBooking.observaciones_coordinador}</span>
                    </div>
                  )}

                  {/* Operational actions footer inside modal detail */}
                  <div className="flex flex-wrap justify-end gap-2 text-xs border-t border-slate-100 pt-4">
                    <button
                      onClick={() => setCurrentAction('view')}
                      className="px-4 py-2 bg-slate-100 hover:bg-slate-200 hover:shadow rounded-lg font-bold text-slate-600 cursor-pointer"
                    >
                      Atrás
                    </button>
                    <button
                      onClick={() => {
                        setActiveTab('calendar');
                        setCurrentAction('view');
                      }}
                      className="px-3.5 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200/80 rounded-lg font-bold cursor-pointer flex items-center gap-1 transition-colors"
                      title="Volver a la vista del calendario"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" /> Volver al Calendario
                    </button>
                    {/* ACCIONES PARA ESTADO PENDIENTE */}
                    {(user.rol === 'ADMIN' || (user.rol === 'COORDINADOR' && user.permisos_coordinador?.autorizar_reservas !== false)) && selectedBooking.estado === 'PENDIENTE' && (
                      <button
                        onClick={() => {
                          updateReservaEstado(selectedBooking.id_reserva, 'APROBADA', 'Autorizada por la Coordinación/Administración.');
                          const allUsers = getUsuarios();
                          const requestingUser = allUsers.find(u => u.email.toLowerCase() === selectedBooking.email.toLowerCase()) || {
                            id_usuario: 'temp',
                            nombre: selectedBooking.profesor,
                            email: selectedBooking.email,
                            rol: 'PROFESOR' as const,
                            departamento: selectedBooking.departamento,
                            turno: 'Ambos' as const,
                            activo: true,
                          };
                          notifyReservaAprobada(selectedBooking, requestingUser, 'Autorizada desde la ficha de detalle.');
                          triggerToast('¡Reserva aprobada con éxito! Aula confirmada en el calendario.');
                          setCurrentAction('view');
                          handleUpdate();
                        }}
                        className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-bold cursor-pointer flex items-center gap-1.5 transition-colors shadow-xs"
                      >
                        <CheckCircle className="w-3.5 h-3.5 text-white" /> Aprobar Reserva
                      </button>
                    )}

                    {/* ACCIONES PARA ESTADO CANCELADA O RECHAZADA (REACTIVACIÓN Y ELIMINACIÓN) */}
                    {(user.rol === 'ADMIN' || (user.rol === 'COORDINADOR' && user.permisos_coordinador?.autorizar_reservas !== false)) && (selectedBooking.estado === 'CANCELADA' || selectedBooking.estado === 'RECHAZADA') && (
                      <>
                        <button
                          onClick={() => {
                            updateReservaEstado(selectedBooking.id_reserva, 'APROBADA', 'Reserva reactivada y aprobada por la administración.');
                            const allUsers = getUsuarios();
                            const requestingUser = allUsers.find(u => u.email.toLowerCase() === selectedBooking.email.toLowerCase()) || {
                              id_usuario: 'temp',
                              nombre: selectedBooking.profesor,
                              email: selectedBooking.email,
                              rol: 'PROFESOR' as const,
                              departamento: selectedBooking.departamento,
                              turno: 'Ambos' as const,
                              activo: true,
                            };
                            notifyReservaAprobada(selectedBooking, requestingUser, 'Reserva reactivada y confirmada en el calendario.');
                            triggerToast('¡Reserva reactivada y aprobada con éxito!');
                            setCurrentAction('view');
                            handleUpdate();
                          }}
                          className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-bold cursor-pointer flex items-center gap-1.5 transition-colors shadow-xs"
                          title="Reactivar de nuevo esta reserva aprobándola en el calendario"
                        >
                          <RotateCcw className="w-3.5 h-3.5 text-white" /> Reactivar y Aprobar
                        </button>
                        <button
                          onClick={() => {
                            updateReservaEstado(selectedBooking.id_reserva, 'PENDIENTE', 'Reserva reactivada en estado pendiente.');
                            triggerToast('Reserva restablecida a estado Pendiente para revisión.');
                            setCurrentAction('view');
                            handleUpdate();
                          }}
                          className="px-3.5 py-2 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 rounded-lg font-bold cursor-pointer flex items-center gap-1.5 transition-colors"
                          title="Mover a lista de espera pendiente"
                        >
                          <Clock className="w-3.5 h-3.5 text-amber-700" /> Reactivar a Pendiente
                        </button>
                      </>
                    )}

                    {/* EDITAR DATOS (DISPONIBLE PARA EL DUEÑO O ADMIN/COORDINADOR EN CUALQUIER ESTADO) */}
                    {(selectedBooking.email === user.email || user.rol === 'ADMIN' || user.rol === 'COORDINADOR') && (
                      <button
                        onClick={() => {
                          setBookingToEdit(selectedBooking);
                          setCurrentAction('edit-booking');
                        }}
                        className="px-3.5 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg font-bold cursor-pointer flex items-center gap-1.5 transition-colors"
                      >
                        <Edit3 className="w-3.5 h-3.5" /> Editar Datos
                      </button>
                    )}

                    {/* LIBERAR AULA (DISPONIBLE PARA RESERVAS ACTIVAS O PENDIENTES SI NO HAN CONCLUIDO) */}
                    {(selectedBooking.email === user.email || user.rol === 'ADMIN' || user.rol === 'COORDINADOR') && selectedBooking.estado !== 'CANCELADA' && selectedBooking.estado !== 'RECHAZADA' && (
                      hasBookingConcluded(selectedBooking.fecha_actividad, selectedBooking.hora_fin) ? (
                        <button
                          disabled
                          title="No disponible: el horario de esta reserva ya ha concluido"
                          className="px-3.5 py-2 bg-slate-100 text-slate-400 border border-slate-200 rounded-lg font-bold cursor-not-allowed flex items-center gap-1.5 opacity-60"
                        >
                          <CalendarX className="w-3.5 h-3.5" /> Liberar Aula
                        </button>
                      ) : (
                        <button
                          onClick={() => {
                            setDetailReleaseModal(true);
                            setDetailReleaseMotivo('');
                            setDetailReleaseMode('cancel');
                          }}
                          className="px-3.5 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg font-bold cursor-pointer flex items-center gap-1.5 transition-colors"
                        >
                          <CalendarX className="w-3.5 h-3.5" /> Liberar Aula
                        </button>
                      )
                    )}

                    {/* ELIMINAR DATOS (DISPONIBLE PARA EL DUEÑO O ADMIN/COORDINADOR - BORRA RESERVA E INFORME) */}
                    {(selectedBooking.email === user.email || user.rol === 'ADMIN' || user.rol === 'COORDINADOR') && (
                      <button
                        onClick={() => {
                          const hasValuation = getValoraciones().some(v => v.id_reserva === selectedBooking.id_reserva);
                          const confirmMsg = hasValuation
                            ? `¿Deseas eliminar definitivamente la reserva de ${selectedBooking.profesor} (${selectedBooking.fecha_actividad}) y borrar también su informe de evidencia generado? Esta acción limpiará y eliminará todos sus registros.`
                            : `¿Deseas eliminar definitivamente la reserva de ${selectedBooking.profesor} (${selectedBooking.fecha_actividad})? Esta acción borrará la ficha por completo de la base de datos.`;
                          if (window.confirm(confirmMsg)) {
                            deleteReserva(selectedBooking.id_reserva);
                            triggerToast('Reserva e informe asociado eliminados permanentemente.');
                            setSelectedBooking(null);
                            setCurrentAction('view');
                            handleUpdate();
                          }
                        }}
                        className="px-3.5 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg font-bold cursor-pointer flex items-center gap-1.5 transition-colors"
                        title="Eliminar de forma permanente la reserva y su informe de la base de datos"
                      >
                        <Trash2 className="w-3.5 h-3.5 text-rose-600" /> Eliminar Datos
                      </button>
                    )}
                    {selectedBooking.estado === 'REALIZADA' && (
                      <button
                        onClick={() => setCurrentAction('view-report')}
                        className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-lg cursor-pointer flex items-center gap-1"
                      >
                        <FileText className="w-4 h-4 text-emerald-300 animate-pulse" /> Generar Informe Evidencia
                      </button>
                    )}
                    {selectedBooking.estado === 'REALIZADA' &&
                      (selectedBooking.email === user.email ||
                        user.rol === 'ADMIN' ||
                        user.rol === 'COORDINADOR') && (
                        <button
                          onClick={() => setCurrentAction('new-valuation')}
                          className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white font-bold rounded-lg cursor-pointer flex items-center gap-1"
                        >
                          <Award className="w-4 h-4 text-amber-400" />{' '}
                          {valoraciones.some((v) => v.id_reserva === selectedBooking.id_reserva)
                            ? 'Editar Valoración'
                            : 'Completar Valoración'}
                        </button>
                      )}
                    {selectedBooking.email === user.email && selectedBooking.estado === 'APROBADA' && (
                      <button
                        onClick={() => setCurrentAction('new-valuation')}
                        className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white font-bold rounded-lg cursor-pointer flex items-center gap-1"
                      >
                        <Award className="w-4 h-4 text-amber-400" /> Completar Valoración
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                /* MAIN ROUTED TABS SCREEN PANELS */
                <div>
                  {activeTab === 'calendar' && (
                    <CalendarView
                      canCreateBookings={user.activo}
                      onRequestNewBookingWithDate={(date, start, end) => {
                        setInitialBookingDate(date);
                        setInitialStartTime(start);
                        setInitialEndTime(end);
                        setBookingToEdit(null);
                        setCurrentAction('new-booking');
                      }}
                      onSelectBooking={(booking) => {
                        setSelectedBooking(booking);
                        setCurrentAction('view-booking-detail');
                      }}
                    />
                  )}

                  {activeTab === 'my-bookings' && (
                    <MyBookingsView
                      currentUser={user}
                      bookings={bookings}
                      valoraciones={valoraciones}
                      onSelectBooking={(res) => { setSelectedBooking(res); setCurrentAction('view-booking-detail'); }}
                      onNewBooking={() => { setInitialBookingDate(undefined); setBookingToEdit(null); setCurrentAction('new-booking'); }}
                      onEditBooking={(res) => { setBookingToEdit(res); setCurrentAction('edit-booking'); }}
                      onValuateBooking={(res) => { setSelectedBooking(res); setCurrentAction('new-valuation'); }}
                      onViewDetail={(res) => { setSelectedBooking(res); setCurrentAction('view-booking-detail'); }}
                      onRefresh={handleUpdate}
                      onBackToCalendar={() => { setActiveTab('calendar'); setCurrentAction('view'); }}
                    />
                  )}

                  {activeTab === 'coordinator' && (user.rol === 'COORDINADOR' || user.rol === 'ADMIN') && (
                    <CoordinatorPanel
                      currentUser={user}
                      onRefresh={handleUpdate}
                      onBackToCalendar={() => { setActiveTab('calendar'); setCurrentAction('view'); }}
                      onSelectBookingForReport={(booking) => {
                        setSelectedBooking(booking);
                        setCurrentAction('view-report');
                      }}
                      onSelectBooking={(booking) => {
                        setSelectedBooking(booking);
                        setCurrentAction('view-booking-detail');
                      }}
                    />
                  )}

                  {activeTab === 'admin' && user.rol === 'ADMIN' && (
                    <AdminPanel
                      currentUser={user}
                      onRefresh={handleUpdate}
                      onBackToCalendar={() => { setActiveTab('calendar'); setCurrentAction('view'); }}
                    />
                  )}
                </div>
              )}
            </div>

          </div>
        )}
      </main>

      {/* LOWER FOOTER BRAND (Hidden when printing reports) */}
      <footer className="mt-12 py-6 bg-slate-900 border-t border-slate-800 text-slate-400 text-center text-[10px] md:text-xs font-medium no-print space-y-2">
        <p>© 2026 Gestor de Aulas ATECA y Entorno Virtual • IES Agustín de Betancourt. Diseñado para simplificar la planificación de la programación docente y currículo de Formación Profesional Canaria.</p>
        <div className="flex flex-wrap items-center justify-center gap-3 text-[11px] text-slate-400 font-semibold pt-1">
          <button
            onClick={() => setShowPrivacyModal(true)}
            className="inline-flex items-center gap-1.5 text-emerald-400 hover:text-emerald-300 underline underline-offset-4 transition-colors cursor-pointer"
          >
            <ShieldCheck className="w-3.5 h-3.5" /> Cláusula de Privacidad y Protección de Datos (RGPD)
          </button>
          <span className="text-slate-700 select-none">•</span>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-slate-300 font-mono text-[10px]">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
            Versión {APP_VERSION}
          </span>
        </div>
        <p className="text-slate-500 font-bold font-mono uppercase text-[9px] tracking-widest pt-1">
          Consola optimizada para dispositivos Móviles, Tablets e iFrame. Sincronización Google Sheets Soportada.
        </p>
      </footer>

      {/* MODAL COLABORATIVO: LIBERACIÓN DESDE VISTA DE DETALLE */}
      {detailReleaseModal && selectedBooking && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in no-print">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-lg w-full p-6 space-y-5 animate-scale-up">
            <div className="flex items-start gap-3.5">
              <div className="p-3 bg-rose-50 text-rose-600 rounded-2xl border border-rose-100 shrink-0">
                <CalendarX className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-black text-slate-900 tracking-tight">Liberar Reserva en el Aula ATECA</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {selectedBooking.modulo_materia_area} • {selectedBooking.fecha_actividad.split('-').reverse().join('/')} ({selectedBooking.hora_inicio} - {selectedBooking.hora_fin})
                </p>
              </div>
            </div>

            <div className="bg-gradient-to-br from-indigo-50/80 to-emerald-50/50 border border-indigo-100/80 rounded-xl p-4 text-xs leading-relaxed space-y-2 text-slate-700">
              <div className="flex items-center gap-1.5 font-bold text-indigo-950">
                <HeartHandshake className="w-4 h-4 text-indigo-600 shrink-0" />
                <span>Colaboración y civismo con el claustro:</span>
              </div>
              <p className="text-slate-600">
                Al liberar esta reserva, la franja horaria volverá a estar <strong>inmediatamente disponible en el calendario</strong> para que cualquier compañero o compañera pueda aprovechar el Aula ATECA.
              </p>
              <p className="text-emerald-800 font-semibold text-[11px] flex items-center gap-1">
                🌱 ¡Muchas gracias por avisar y colaborar con el resto de compañeros docentes!
              </p>
            </div>

            <div className="space-y-2 text-xs">
              <label className="block font-bold text-slate-700">¿Qué acción deseas realizar?</label>
              <div className="space-y-2">
                <label className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition-all ${
                  detailReleaseMode === 'cancel' ? 'bg-amber-50/70 border-amber-300 ring-1 ring-amber-400/20' : 'border-slate-200 hover:bg-slate-50'
                }`}>
                  <input
                    type="radio"
                    name="detailReleaseMode"
                    value="cancel"
                    checked={detailReleaseMode === 'cancel'}
                    onChange={() => setDetailReleaseMode('cancel')}
                    className="mt-0.5 text-amber-600"
                  />
                  <div>
                    <span className="font-bold text-slate-900 block">Marcar como Cancelada (Recomendado)</span>
                    <span className="text-[11px] text-slate-500">Libera el aula y conserva la constancia histórica en el registro.</span>
                  </div>
                </label>

                <label className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition-all ${
                  detailReleaseMode === 'delete' ? 'bg-rose-50/70 border-rose-300 ring-1 ring-rose-400/20' : 'border-slate-200 hover:bg-slate-50'
                }`}>
                  <input
                    type="radio"
                    name="detailReleaseMode"
                    value="delete"
                    checked={detailReleaseMode === 'delete'}
                    onChange={() => setDetailReleaseMode('delete')}
                    className="mt-0.5 text-rose-600"
                  />
                  <div>
                    <span className="font-bold text-slate-900 block">Eliminar permanentemente del calendario</span>
                    <span className="text-[11px] text-slate-500">Borra la ficha por completo de la base de datos sin dejar rastro.</span>
                  </div>
                </label>
              </div>
            </div>

            {detailReleaseMode === 'cancel' && (
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">Motivo (opcional)</label>
                <input
                  type="text"
                  value={detailReleaseMotivo}
                  onChange={(e) => setDetailReleaseMotivo(e.target.value)}
                  placeholder="Ej: Cambio de fecha, salida pedagógica..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs outline-none focus:border-slate-400"
                />
              </div>
            )}

            <div className="flex justify-end gap-2.5 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => setDetailReleaseModal(false)}
                className="px-4 py-2 hover:bg-slate-100 text-slate-600 rounded-xl text-xs font-bold transition-colors cursor-pointer"
              >
                Volver
              </button>
              <button
                type="button"
                onClick={() => {
                  if (detailReleaseMode === 'delete') {
                    deleteReserva(selectedBooking.id_reserva);
                    triggerToast('Reserva eliminada del calendario. Aula liberada.');
                  } else {
                    cancelReserva(selectedBooking.id_reserva, detailReleaseMotivo);
                    triggerToast('Reserva cancelada. Franja horaria liberada para el claustro.');
                  }
                  // Notificar por correo a Coordinación
                  const releasingUser = user || {
                    id_usuario: 'docente',
                    nombre: selectedBooking.profesor,
                    email: selectedBooking.email,
                    rol: 'PROFESOR' as const,
                    departamento: selectedBooking.departamento,
                    turno: 'Ambos' as const,
                    activo: true,
                  };
                  notifyAulaLiberada(selectedBooking, releasingUser, detailReleaseMotivo);
                  setDetailReleaseModal(false);
                  setCurrentAction('view');
                  handleUpdate();
                }}
                className={`px-5 py-2 text-white rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer ${
                  detailReleaseMode === 'delete' ? 'bg-rose-600 hover:bg-rose-500' : 'bg-amber-600 hover:bg-amber-500'
                }`}
              >
                {detailReleaseMode === 'delete' ? 'Eliminar y Liberar' : 'Confirmar y Liberar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* User Email Notification Settings Modal */}
      {user && (
        <NotificationSettingsModal
          user={user}
          isOpen={notificationModalOpen}
          onClose={() => setNotificationModalOpen(false)}
          onSaved={(updUser, msg) => {
            setUser(updUser);
            triggerToast(msg);
          }}
        />
      )}

      {/* Coordinator & Admin Email Logs Outbox Modal */}
      <EmailLogsModal
        isOpen={emailLogsModalOpen}
        onClose={() => setEmailLogsModalOpen(false)}
      />

      {/* RGPD Privacy Modal */}
      <PrivacyModal isOpen={showPrivacyModal} onClose={() => setShowPrivacyModal(false)} />
    </div>
  );
}
