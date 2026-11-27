/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { isRichTextEmpty, toEditableHtml } from '../lib/richText';

interface RichTextDisplayProps {
  content?: string;
  fallback?: string;
  className?: string;
  italicFallback?: boolean;
}

/**
 * Renderiza texto enriquecido saneado (negrita, cursiva, listas ordenadas/no ordenadas y enlaces clicables
 * con apertura en ventana nueva) manteniendo compatibilidad total con registros heredados de texto plano.
 */
export default function RichTextDisplay({
  content,
  fallback,
  className = '',
  italicFallback = false,
}: RichTextDisplayProps) {
  if (isRichTextEmpty(content)) {
    if (!fallback) return null;
    return (
      <span className={`${italicFallback ? 'italic opacity-80' : ''} ${className}`.trim()}>
        {fallback}
      </span>
    );
  }

  return (
    <div
      className={`ateca-richtext ${className}`.trim()}
      dangerouslySetInnerHTML={{ __html: toEditableHtml(content) }}
    />
  );
}
