/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import {
  Bold,
  Italic,
  Underline,
  Link2,
  Video,
  ExternalLink,
  Unlink,
  RemoveFormatting,
  Maximize2,
  Minimize2,
  X,
  Check,
  CheckCircle2,
  HardDrive,
} from 'lucide-react';
import {
  OrderedListStyle,
  UnorderedListStyle,
  sanitizeRichHtml,
  toEditableHtml,
  linkifyPlainText,
  extractLinksFromRichText,
  extractVideosFromRichText,
  parseVideoUrl,
  richTextToPlainText,
  sanitizeUrl,
} from '../lib/richText';
import VideoEmbedList from './VideoEmbedList';

interface RichTextEditorProps {
  id?: string;
  label?: string;
  required?: boolean;
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  minHeight?: number;
  helperText?: string;
}

interface EditorSurfaceProps {
  id?: string;
  value: string;
  onChange: (html: string) => void;
  placeholder: string;
  minHeight: number;
  isModal?: boolean;
  onToggleExpand?: () => void;
}

function RichTextSurface({
  id,
  value,
  onChange,
  placeholder,
  minHeight,
  isModal = false,
  onToggleExpand,
}: EditorSurfaceProps) {
  const editorRef = useRef<HTMLDivElement>(null);
  const lastEmittedRef = useRef<string | null>(null);
  const savedRangeRef = useRef<Range | null>(null);

  const [activeFormats, setActiveFormats] = useState<{
    bold: boolean;
    italic: boolean;
    underline: boolean;
    olStyle: OrderedListStyle | null;
    ulStyle: UnorderedListStyle | null;
    inAnchor: boolean;
  }>({
    bold: false,
    italic: false,
    underline: false,
    olStyle: null,
    ulStyle: null,
    inAnchor: false,
  });

  // Inline link insertion/edit bar
  const [linkBarOpen, setLinkBarOpen] = useState(false);
  const [linkUrlInput, setLinkUrlInput] = useState('');
  const [linkLabelInput, setLinkLabelInput] = useState('');
  const [linkError, setLinkError] = useState('');
  const [selectedAnchorHref, setSelectedAnchorHref] = useState<string | null>(null);
  const editingAnchorRef = useRef<HTMLAnchorElement | null>(null);

  // Inline video insertion bar (YouTube / Google Drive)
  const [videoBarOpen, setVideoBarOpen] = useState(false);
  const [videoUrlInput, setVideoUrlInput] = useState('');
  const [videoTitleInput, setVideoTitleInput] = useState('');
  const [videoError, setVideoError] = useState('');

  const extractedLinks = useMemo(() => extractLinksFromRichText(value), [value]);
  const extractedVideos = useMemo(() => extractVideosFromRichText(value), [value]);
  const detectedVideoPreview = useMemo(
    () => parseVideoUrl(videoUrlInput, videoTitleInput),
    [videoUrlInput, videoTitleInput]
  );
  const plainCharCount = useMemo(() => richTextToPlainText(value, true).length, [value]);
  const isEmpty = plainCharCount === 0;

  // Sync incoming value without breaking cursor position during typing
  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    if (value !== lastEmittedRef.current) {
      el.innerHTML = toEditableHtml(value);
      lastEmittedRef.current = value;
    }
  }, [value]);

  const emitChange = useCallback(
    (autoLinkify = false) => {
      const el = editorRef.current;
      if (!el) return;
      const sanitized = sanitizeRichHtml(el.innerHTML, autoLinkify);
      if (autoLinkify && sanitized !== el.innerHTML) {
        el.innerHTML = sanitized;
      }
      lastEmittedRef.current = sanitized;
      onChange(sanitized);
    },
    [onChange]
  );

  const findAncestorElement = useCallback((node: Node | null, tagNames: string[]): Element | null => {
    const el = editorRef.current;
    let cur: Node | null = node;
    while (cur && cur !== el) {
      if (cur.nodeType === Node.ELEMENT_NODE) {
        const tag = (cur as Element).tagName.toLowerCase();
        if (tagNames.includes(tag)) {
          return cur as Element;
        }
      }
      cur = cur.parentNode;
    }
    return null;
  }, []);

  const refreshActiveFormats = useCallback(() => {
    const el = editorRef.current;
    const sel = window.getSelection();
    if (!el || !sel || sel.rangeCount === 0) return;

    const anchorNode = sel.anchorNode;
    if (!anchorNode || !el.contains(anchorNode)) return;

    let bold = false;
    let italic = false;
    let underline = false;
    try {
      bold = document.queryCommandState('bold');
      italic = document.queryCommandState('italic');
      underline = document.queryCommandState('underline');
    } catch {
      // Ignore queryCommandState errors on detached ranges
    }

    const listAncestor = findAncestorElement(anchorNode, ['ol', 'ul']);
    let olStyle: OrderedListStyle | null = null;
    let ulStyle: UnorderedListStyle | null = null;
    if (listAncestor) {
      const tag = listAncestor.tagName.toLowerCase();
      if (tag === 'ol') {
        const attr = listAncestor.getAttribute('data-list-style') as OrderedListStyle | null;
        olStyle = attr || 'decimal';
      } else if (tag === 'ul') {
        const attr = listAncestor.getAttribute('data-list-style') as UnorderedListStyle | null;
        ulStyle = attr || 'disc';
      }
    }

    const aAncestor = findAncestorElement(anchorNode, ['a']) as HTMLAnchorElement | null;
    setSelectedAnchorHref(aAncestor ? aAncestor.getAttribute('href') : null);

    setActiveFormats({
      bold,
      italic,
      underline,
      olStyle,
      ulStyle,
      inAnchor: Boolean(aAncestor),
    });
  }, [findAncestorElement]);

  useEffect(() => {
    const handler = () => refreshActiveFormats();
    document.addEventListener('selectionchange', handler);
    return () => document.removeEventListener('selectionchange', handler);
  }, [refreshActiveFormats]);

  const saveCurrentSelection = () => {
    const el = editorRef.current;
    const sel = window.getSelection();
    if (el && sel && sel.rangeCount > 0 && el.contains(sel.anchorNode)) {
      savedRangeRef.current = sel.getRangeAt(0).cloneRange();
    } else {
      savedRangeRef.current = null;
    }
  };

  const insertAnchorAtSavedRange = (href: string, labelText: string) => {
    const el = editorRef.current;
    if (!el) return;

    el.focus();
    const sel = window.getSelection();
    if (sel) {
      sel.removeAllRanges();
      if (savedRangeRef.current) {
        sel.addRange(savedRangeRef.current);
      } else {
        const fallbackRange = document.createRange();
        fallbackRange.selectNodeContents(el);
        fallbackRange.collapse(false);
        sel.addRange(fallbackRange);
      }
    }

    const a = document.createElement('a');
    a.setAttribute('href', href);
    a.setAttribute('target', '_blank');
    a.setAttribute('rel', 'noopener noreferrer');
    a.textContent = labelText;

    const currentSel = window.getSelection();
    if (currentSel && currentSel.rangeCount > 0) {
      const range = currentSel.getRangeAt(0);
      range.deleteContents();
      range.insertNode(a);
      const space = document.createTextNode('\u00a0');
      a.parentNode?.insertBefore(space, a.nextSibling);
      range.setStartAfter(space);
      range.collapse(true);
      currentSel.removeAllRanges();
      currentSel.addRange(range);
    } else {
      el.appendChild(a);
    }
  };

  const execInlineCommand = (cmd: 'bold' | 'italic' | 'underline') => {
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    document.execCommand(cmd, false);
    emitChange(false);
    refreshActiveFormats();
  };

  const applyList = (listTag: 'ol' | 'ul', style: OrderedListStyle | UnorderedListStyle) => {
    const el = editorRef.current;
    if (!el) return;
    el.focus();

    const sel = window.getSelection();
    const existingList =
      sel && sel.rangeCount > 0 ? findAncestorElement(sel.anchorNode, ['ol', 'ul']) : null;

    if (existingList && existingList.tagName.toLowerCase() === listTag) {
      const defaultStyle = listTag === 'ol' ? 'decimal' : 'disc';
      const currentStyle = existingList.getAttribute('data-list-style') || defaultStyle;
      if (currentStyle === style) {
        document.execCommand(listTag === 'ol' ? 'insertOrderedList' : 'insertUnorderedList', false);
      } else {
        existingList.setAttribute('data-list-style', style);
      }
    } else {
      document.execCommand(listTag === 'ol' ? 'insertOrderedList' : 'insertUnorderedList', false);
      const afterSel = window.getSelection();
      const targetList =
        (afterSel && afterSel.rangeCount > 0
          ? findAncestorElement(afterSel.anchorNode, [listTag])
          : null) || el.querySelector(`${listTag}:not([data-list-style])`);
      if (targetList) {
        targetList.setAttribute('data-list-style', style);
      }
    }

    emitChange(false);
    refreshActiveFormats();
  };

  const handleClearFormatting = () => {
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    document.execCommand('removeFormat', false);
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      const listAncestor = findAncestorElement(sel.anchorNode, ['ol', 'ul']);
      if (listAncestor) {
        document.execCommand(
          listAncestor.tagName.toLowerCase() === 'ol' ? 'insertOrderedList' : 'insertUnorderedList',
          false
        );
      }
      const aAncestor = findAncestorElement(sel.anchorNode, ['a']);
      if (aAncestor) {
        document.execCommand('unlink', false);
      }
    }
    emitChange(false);
    refreshActiveFormats();
  };

  const openLinkEditor = () => {
    const el = editorRef.current;
    if (!el) return;
    setLinkError('');
    setVideoBarOpen(false);
    saveCurrentSelection();

    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && el.contains(sel.anchorNode)) {
      const existingA = findAncestorElement(sel.anchorNode, ['a']) as HTMLAnchorElement | null;
      if (existingA) {
        editingAnchorRef.current = existingA;
        setLinkUrlInput(existingA.getAttribute('href') || '');
        setLinkLabelInput(existingA.textContent || '');
      } else {
        editingAnchorRef.current = null;
        const selectedText = sel.toString().trim();
        setLinkUrlInput(sanitizeUrl(selectedText) ? selectedText : '');
        setLinkLabelInput(selectedText);
      }
    } else {
      editingAnchorRef.current = null;
      setLinkUrlInput('');
      setLinkLabelInput('');
    }
    setLinkBarOpen(true);
  };

  const openVideoEditor = () => {
    const el = editorRef.current;
    if (!el) return;
    setVideoError('');
    setLinkBarOpen(false);
    saveCurrentSelection();

    const sel = window.getSelection();
    const selectedText =
      sel && sel.rangeCount > 0 && el.contains(sel.anchorNode) ? sel.toString().trim() : '';
    const parsedFromSel = parseVideoUrl(selectedText);
    if (parsedFromSel) {
      setVideoUrlInput(selectedText);
      setVideoTitleInput('');
    } else {
      setVideoUrlInput('');
      setVideoTitleInput(selectedText);
    }
    setVideoBarOpen(true);
  };

  const handleApplyLink = () => {
    const el = editorRef.current;
    if (!el) return;

    const safeHref = sanitizeUrl(linkUrlInput);
    if (!safeHref) {
      setLinkError('Introduce una URL válida (ej: https://drive.google.com/...).');
      return;
    }

    const finalLabel = linkLabelInput.trim() || safeHref;

    if (editingAnchorRef.current && el.contains(editingAnchorRef.current)) {
      editingAnchorRef.current.setAttribute('href', safeHref);
      editingAnchorRef.current.setAttribute('target', '_blank');
      editingAnchorRef.current.setAttribute('rel', 'noopener noreferrer');
      editingAnchorRef.current.textContent = finalLabel;
    } else {
      insertAnchorAtSavedRange(safeHref, finalLabel);
    }

    setLinkBarOpen(false);
    setLinkUrlInput('');
    setLinkLabelInput('');
    setLinkError('');
    editingAnchorRef.current = null;
    savedRangeRef.current = null;
    emitChange(true);
    refreshActiveFormats();
  };

  const handleInsertVideo = () => {
    const video = parseVideoUrl(videoUrlInput, videoTitleInput);
    if (!video) {
      setVideoError(
        'Introduce un enlace válido de YouTube (youtube.com / youtu.be) o Google Drive (drive.google.com/file/d/...).'
      );
      return;
    }

    const finalLabel = videoTitleInput.trim() || video.label;
    insertAnchorAtSavedRange(video.url, finalLabel);

    setVideoBarOpen(false);
    setVideoUrlInput('');
    setVideoTitleInput('');
    setVideoError('');
    savedRangeRef.current = null;
    emitChange(true);
    refreshActiveFormats();
  };

  const handleRemoveCurrentLink = () => {
    const el = editorRef.current;
    if (!el) return;

    if (editingAnchorRef.current && el.contains(editingAnchorRef.current)) {
      const a = editingAnchorRef.current;
      const textNode = document.createTextNode(a.textContent || '');
      a.parentNode?.replaceChild(textNode, a);
    } else {
      el.focus();
      const sel = window.getSelection();
      if (sel && sel.rangeCount > 0) {
        const aAncestor = findAncestorElement(sel.anchorNode, ['a']);
        if (aAncestor) {
          const textNode = document.createTextNode(aAncestor.textContent || '');
          aAncestor.parentNode?.replaceChild(textNode, aAncestor);
        }
      }
    }

    editingAnchorRef.current = null;
    setLinkBarOpen(false);
    emitChange(false);
    refreshActiveFormats();
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    e.preventDefault();
    const htmlData = e.clipboardData.getData('text/html');
    const plainData = e.clipboardData.getData('text/plain');
    const cleanHtml = htmlData ? sanitizeRichHtml(htmlData, true) : linkifyPlainText(plainData);
    if (cleanHtml) {
      document.execCommand('insertHTML', false, cleanHtml);
    }
    emitChange(true);
    refreshActiveFormats();
  };

  const handleEditorClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    const anchor = target?.closest('a') as HTMLAnchorElement | null;
    if (anchor && editorRef.current?.contains(anchor)) {
      const href = sanitizeUrl(anchor.getAttribute('href') || '');
      if (href && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        window.open(href, '_blank', 'noopener,noreferrer');
      }
    }
    refreshActiveFormats();
  };

  const toolbarBtnClass = (isActive: boolean) =>
    `px-2 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1 select-none ${
      isActive
        ? 'bg-indigo-600 text-white shadow-2xs'
        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/70'
    }`;

  return (
    <div className="ateca-editor-shell rounded-xl border border-slate-200 bg-white overflow-hidden focus-within:border-indigo-400 focus-within:ring-1 focus-within:ring-indigo-400/30 transition-all shadow-2xs">
      {/* Toolbar */}
      <div className="ateca-editor-toolbar flex flex-wrap items-center justify-between gap-1 px-2 py-1.5 bg-slate-50 border-b border-slate-200">
        <div className="flex flex-wrap items-center gap-0.5">
          {/* Negrita / Cursiva / Subrayado */}
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execInlineCommand('bold')}
            title="Negrita (Ctrl+B)"
            className={toolbarBtnClass(activeFormats.bold)}
          >
            <Bold className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execInlineCommand('italic')}
            title="Cursiva (Ctrl+I)"
            className={toolbarBtnClass(activeFormats.italic)}
          >
            <Italic className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execInlineCommand('underline')}
            title="Subrayado (Ctrl+U)"
            className={toolbarBtnClass(activeFormats.underline)}
          >
            <Underline className="w-3.5 h-3.5" />
          </button>

          <span className="w-px h-4 bg-slate-200 mx-1" />

          {/* Listados Ordenados: 1. | 1) | 1- */}
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => applyList('ol', 'decimal')}
            title="Listado ordenado numerado (1. 2. 3.)"
            className={`${toolbarBtnClass(activeFormats.olStyle === 'decimal')} font-mono`}
          >
            1.
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => applyList('ol', 'paren')}
            title="Listado ordenado con paréntesis (1) 2) 3))"
            className={`${toolbarBtnClass(activeFormats.olStyle === 'paren')} font-mono`}
          >
            1)
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => applyList('ol', 'dash')}
            title="Listado ordenado con guion (1- 2- 3-)"
            className={`${toolbarBtnClass(activeFormats.olStyle === 'dash')} font-mono`}
          >
            1-
          </button>

          <span className="w-px h-4 bg-slate-200 mx-1" />

          {/* Listados No Ordenados: • | – */}
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => applyList('ul', 'disc')}
            title="Listado con puntos / viñetas (•)"
            className={toolbarBtnClass(activeFormats.ulStyle === 'disc')}
          >
            • Lista
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => applyList('ul', 'dash')}
            title="Listado con guiones (–)"
            className={toolbarBtnClass(activeFormats.ulStyle === 'dash')}
          >
            – Guiones
          </button>

          <span className="w-px h-4 bg-slate-200 mx-1" />

          {/* Enlace clicable */}
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={openLinkEditor}
            title="Insertar o editar enlace clicable (abre en ventana nueva)"
            className={toolbarBtnClass(linkBarOpen || activeFormats.inAnchor)}
          >
            <Link2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Enlace</span>
          </button>

          {/* Insertar vídeo YouTube / Google Drive */}
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={openVideoEditor}
            title="Insertar vídeo embebido de YouTube o Google Drive"
            className={toolbarBtnClass(videoBarOpen)}
          >
            <Video className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Vídeo</span>
          </button>

          {/* Limpiar formato */}
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={handleClearFormatting}
            title="Limpiar formato de texto o lista en la selección"
            className={toolbarBtnClass(false)}
          >
            <RemoveFormatting className="w-3.5 h-3.5" />
          </button>
        </div>

        {onToggleExpand && (
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={onToggleExpand}
            title={isModal ? 'Contraer editor' : 'Ampliar caja de edición a pantalla grande'}
            className="px-2 py-1 rounded-md text-[11px] font-bold text-indigo-700 hover:bg-indigo-100/80 transition-colors cursor-pointer flex items-center gap-1"
          >
            {isModal ? (
              <>
                <Minimize2 className="w-3.5 h-3.5" /> Contraer
              </>
            ) : (
              <>
                <Maximize2 className="w-3.5 h-3.5" /> Ampliar
              </>
            )}
          </button>
        )}
      </div>

      {/* Inline contextual pill when cursor is inside an existing link */}
      {selectedAnchorHref && !linkBarOpen && !videoBarOpen && (
        <div className="px-3 py-1.5 bg-indigo-50/80 border-b border-indigo-100 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex items-center gap-1.5 min-w-0">
            <Link2 className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
            <span className="font-bold text-indigo-950 shrink-0">Enlace seleccionado:</span>
            <a
              href={selectedAnchorHref}
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-600 hover:text-blue-800 underline truncate font-medium flex items-center gap-1"
            >
              <span className="truncate max-w-[260px]">{selectedAnchorHref}</span>
              <ExternalLink className="w-3 h-3 shrink-0" />
            </a>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={openLinkEditor}
              className="px-2 py-0.5 bg-white border border-indigo-200 text-indigo-700 rounded font-bold hover:bg-indigo-100 cursor-pointer"
            >
              Editar
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={handleRemoveCurrentLink}
              className="px-2 py-0.5 bg-white border border-rose-200 text-rose-600 rounded font-bold hover:bg-rose-50 cursor-pointer flex items-center gap-1"
            >
              <Unlink className="w-3 h-3" /> Quitar
            </button>
          </div>
        </div>
      )}

      {/* Inline link insert/edit bar */}
      {linkBarOpen && (
        <div className="p-2.5 bg-indigo-50/70 border-b border-indigo-200/80 space-y-2 text-xs">
          <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
            <input
              type="url"
              value={linkUrlInput}
              onChange={(e) => {
                setLinkUrlInput(e.target.value);
                setLinkError('');
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleApplyLink();
                } else if (e.key === 'Escape') {
                  setLinkBarOpen(false);
                }
              }}
              placeholder="URL (ej: https://drive.google.com/...)"
              className="flex-1 px-2.5 py-1.5 bg-white border border-indigo-200 rounded-lg text-xs outline-none focus:border-indigo-500"
              autoFocus
            />
            <input
              type="text"
              value={linkLabelInput}
              onChange={(e) => setLinkLabelInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleApplyLink();
                } else if (e.key === 'Escape') {
                  setLinkBarOpen(false);
                }
              }}
              placeholder="Texto visible del enlace (opcional)"
              className="sm:w-52 px-2.5 py-1.5 bg-white border border-indigo-200 rounded-lg text-xs outline-none focus:border-indigo-500"
            />
            <div className="flex items-center gap-1.5 justify-end">
              <button
                type="button"
                onClick={handleApplyLink}
                className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg font-bold text-[11px] cursor-pointer flex items-center gap-1"
              >
                <Check className="w-3.5 h-3.5" /> Aplicar
              </button>
              {editingAnchorRef.current && (
                <button
                  type="button"
                  onClick={handleRemoveCurrentLink}
                  className="px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg font-bold text-[11px] cursor-pointer"
                >
                  Quitar
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setLinkBarOpen(false);
                  setLinkError('');
                }}
                className="px-2 py-1.5 bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 rounded-lg font-bold text-[11px] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
          {linkError && <p className="text-[11px] text-rose-600 font-semibold">{linkError}</p>}
        </div>
      )}

      {/* Inline Video Insert Bar (YouTube / Google Drive) */}
      {videoBarOpen && (
        <div className="p-3 bg-emerald-50/60 border-b border-emerald-200/80 space-y-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 font-bold text-slate-800 text-[11px]">
              <Video className="w-3.5 h-3.5 text-emerald-700" />
              <span>Insertar vídeo de YouTube o Google Drive</span>
            </div>
            <a
              href="https://drive.google.com"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[11px] font-bold text-emerald-800 hover:text-emerald-950 bg-white border border-emerald-200 px-2.5 py-1 rounded-lg inline-flex items-center gap-1 shadow-2xs"
              title="Abre tu Google Drive para subir el vídeo y copiar su enlace compartido"
            >
              <HardDrive className="w-3 h-3" /> Subir / abrir Google Drive
              <ExternalLink className="w-2.5 h-2.5" />
            </a>
          </div>

          <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
            <input
              type="text"
              value={videoUrlInput}
              onChange={(e) => {
                setVideoUrlInput(e.target.value);
                setVideoError('');
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleInsertVideo();
                } else if (e.key === 'Escape') {
                  setVideoBarOpen(false);
                }
              }}
              placeholder="Pega enlace o código embed (<iframe>) de YouTube / Google Drive"
              className="flex-1 px-2.5 py-1.5 bg-white border border-emerald-200 rounded-lg text-xs outline-none focus:border-emerald-500"
              autoFocus
            />
            <input
              type="text"
              value={videoTitleInput}
              onChange={(e) => setVideoTitleInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleInsertVideo();
                } else if (e.key === 'Escape') {
                  setVideoBarOpen(false);
                }
              }}
              placeholder="Título descriptivo del vídeo (opcional)"
              className="sm:w-56 px-2.5 py-1.5 bg-white border border-emerald-200 rounded-lg text-xs outline-none focus:border-emerald-500"
            />
            <div className="flex items-center gap-1.5 justify-end">
              <button
                type="button"
                onClick={handleInsertVideo}
                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-bold text-[11px] cursor-pointer flex items-center gap-1"
              >
                <Check className="w-3.5 h-3.5" /> Insertar vídeo
              </button>
              <button
                type="button"
                onClick={() => {
                  setVideoBarOpen(false);
                  setVideoError('');
                }}
                className="px-2 py-1.5 bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 rounded-lg font-bold text-[11px] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {detectedVideoPreview && (
            <p className="text-[11px] text-emerald-800 font-semibold flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>
                {detectedVideoPreview.provider === 'youtube'
                  ? '✓ Vídeo de YouTube detectado y listo para reproducirse embebido.'
                  : '✓ Vídeo de Google Drive detectado (recuerda activar permiso «Cualquier persona con el enlace puede ver»).'}
              </span>
            </p>
          )}

          {videoError && <p className="text-[11px] text-rose-600 font-semibold">{videoError}</p>}
        </div>
      )}

      {/* Editable WYSIWYG area (vertically resizable) */}
      <div
        ref={editorRef}
        id={id}
        role="textbox"
        aria-multiline="true"
        contentEditable
        suppressContentEditableWarning
        data-placeholder={placeholder}
        data-empty={isEmpty ? 'true' : 'false'}
        onInput={() => {
          emitChange(false);
          refreshActiveFormats();
        }}
        onBlur={() => emitChange(true)}
        onPaste={handlePaste}
        onKeyUp={refreshActiveFormats}
        onClick={handleEditorClick}
        style={{ minHeight: `${minHeight}px` }}
        className="ateca-richtext ateca-richtext-editor w-full px-3 py-2.5 text-xs leading-relaxed text-slate-800 bg-white outline-none resize-y overflow-y-auto"
      />

      {/* Embedded YouTube / Google Drive Videos live preview inside the form */}
      {extractedVideos.length > 0 && (
        <div className="p-2.5 border-t border-slate-200 bg-slate-50/40">
          <VideoEmbedList videos={extractedVideos} />
        </div>
      )}

      {/* Ordered Clickable Links Preview Bar while editing */}
      {extractedLinks.length > 0 && (
        <div className="px-3 py-2 bg-indigo-50/50 border-t border-indigo-100 space-y-1.5 text-[11px]">
          <p className="font-bold text-indigo-900 flex items-center gap-1.5 text-[10px] uppercase tracking-wider">
            <Link2 className="w-3 h-3 text-indigo-600" />
            Enlaces ordenados detectados ({extractedLinks.length}) — clic para abrir en ventana
            nueva:
          </p>
          <ol className="space-y-1 pl-1">
            {extractedLinks.map((lnk, idx) => (
              <li key={lnk.url} className="flex items-start gap-1.5 text-[11px]">
                <span className="font-mono font-bold text-indigo-700 shrink-0">{idx + 1}.</span>
                <a
                  href={lnk.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-blue-600 hover:text-blue-800 underline font-semibold inline-flex items-center gap-1 break-all"
                >
                  <span>{lnk.label}</span>
                  <ExternalLink className="w-3 h-3 shrink-0" />
                </a>
                {lnk.label !== lnk.url && (
                  <span className="text-[10px] text-slate-400 truncate max-w-[200px] hidden sm:inline">
                    ({lnk.url})
                  </span>
                )}
              </li>
            ))}
          </ol>
        </div>
      )}

      {/* Subtle footer bar */}
      <div className="px-3 py-1 bg-slate-50/80 border-t border-slate-100 flex items-center justify-between text-[10px] text-slate-400 select-none">
        <span>
          Arrastra el borde inferior para ampliar • Pega enlaces o inserta vídeos de YouTube /
          Google Drive
        </span>
        <span className="font-mono font-semibold">{plainCharCount} caract.</span>
      </div>
    </div>
  );
}

/**
 * Editor de texto enriquecido reutilizable para formularios ATECA con barra de formato,
 * redimensionado vertical, modal ampliado, reproductor de vídeos y detección automática de enlaces.
 */
export default function RichTextEditor({
  id,
  label,
  required = false,
  value,
  onChange,
  placeholder = '',
  minHeight = 96,
  helperText,
}: RichTextEditorProps) {
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    if (!expanded) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setExpanded(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [expanded]);

  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={id} className="block text-xs font-bold text-slate-600">
          {label} {required && <span className="text-rose-500">*</span>}
        </label>
      )}

      <RichTextSurface
        id={id}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        minHeight={minHeight}
        onToggleExpand={() => setExpanded(true)}
      />

      {helperText && <p className="text-[11px] text-slate-400">{helperText}</p>}

      {expanded && (
        <div className="fixed inset-0 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4 z-50 no-print animate-fade-in">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-4xl w-full p-5 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-black text-slate-900">
                  {label || 'Edición ampliada'}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Modo amplio con formato de texto, listas ordenadas/viñetas, enlaces y vídeos de
                  YouTube / Google Drive
                </p>
              </div>
              <button
                type="button"
                onClick={() => setExpanded(false)}
                className="px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold cursor-pointer flex items-center gap-1.5"
              >
                <Check className="w-3.5 h-3.5" /> Listo
              </button>
            </div>

            <RichTextSurface
              value={value}
              onChange={onChange}
              placeholder={placeholder}
              minHeight={320}
              isModal
              onToggleExpand={() => setExpanded(false)}
            />
          </div>
        </div>
      )}
    </div>
  );
}
