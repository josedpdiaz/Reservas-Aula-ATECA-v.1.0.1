/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo } from 'react';
import { isRichTextEmpty, toEditableHtml, extractVideosFromRichText } from '../lib/richText';
import VideoEmbedList from './VideoEmbedList';

interface RichTextDisplayProps {
  content?: string;
  fallback?: string;
  className?: string;
  italicFallback?: boolean;
  showVideos?: boolean;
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
  showVideos = false,
}: RichTextDisplayProps) {
  const embeddedVideos = useMemo(
    () => (showVideos ? extractVideosFromRichText(content) : []),
    [showVideos, content]
  );

  if (isRichTextEmpty(content)) {
    if (!fallback) return null;
    return (
      <span className={`${italicFallback ? 'italic opacity-80' : ''} ${className}`.trim()}>
        {fallback}
      </span>
    );
  }

  return (
    <div className="space-y-2.5">
      <div
        className={`ateca-richtext ${className}`.trim()}
        dangerouslySetInnerHTML={{ __html: toEditableHtml(content) }}
      />
      {showVideos && embeddedVideos.length > 0 && (
        <VideoEmbedList videos={embeddedVideos} compact />
      )}
    </div>
  );
}
