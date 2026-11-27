/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export const ALLOWED_OL_STYLES = ['decimal', 'paren', 'dash'] as const;
export type OrderedListStyle = (typeof ALLOWED_OL_STYLES)[number];

export const ALLOWED_UL_STYLES = ['disc', 'dash'] as const;
export type UnorderedListStyle = (typeof ALLOWED_UL_STYLES)[number];

export interface ExtractedLink {
  url: string;
  label: string;
}

const ALLOWED_TAGS = new Set([
  'p',
  'div',
  'br',
  'strong',
  'b',
  'em',
  'i',
  'u',
  'ul',
  'ol',
  'li',
  'a',
]);

const STRIP_WITH_CONTENT_TAGS = new Set([
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'noscript',
]);

const URL_REGEX = /((?:https?:\/\/|www\.)[^\s<>"'`]+)/gi;

export const escapeHtml = (text: string): string => {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
};

/**
 * Valida y normaliza una URL externa permitiendo solo http:, https: o mailto:.
 */
export const sanitizeUrl = (rawUrl: string): string | null => {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return null;

  let candidate = trimmed;
  if (/^www\./i.test(candidate)) {
    candidate = `https://${candidate}`;
  } else if (
    !/^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(candidate) &&
    /^[a-zA-Z0-9-]+(\.[a-zA-Z0-9-]+)+([/?#].*)?$/.test(candidate)
  ) {
    candidate = `https://${candidate}`;
  }

  try {
    const parsed = new URL(candidate);
    if (
      parsed.protocol === 'http:' ||
      parsed.protocol === 'https:' ||
      parsed.protocol === 'mailto:'
    ) {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
};

export const hasRichHtmlTags = (raw?: string): boolean => {
  if (!raw) return false;
  return /<(p|div|br|strong|b|em|i|u|ul|ol|li|a)\b/i.test(raw);
};

const splitTrailingPunctuation = (rawToken: string): { urlPart: string; trailing: string } => {
  let urlPart = rawToken;
  let trailing = '';
  while (urlPart.length > 0 && /[.,;:!?)]$/.test(urlPart)) {
    // Preserve balanced closing parentheses inside URLs (e.g., Wikipedia links)
    if (urlPart.endsWith(')')) {
      const openCount = (urlPart.match(/\(/g) || []).length;
      const closeCount = (urlPart.match(/\)/g) || []).length;
      if (closeCount <= openCount) break;
    }
    trailing = urlPart.slice(-1) + trailing;
    urlPart = urlPart.slice(0, -1);
  }
  return { urlPart, trailing };
};

/**
 * Convierte texto plano con saltos de línea y URLs sueltas en HTML seguro con enlaces clicables.
 */
export const linkifyPlainText = (text: string): string => {
  const normalized = (text || '').replace(/\r\n|\r/g, '\n');
  let result = '';
  let lastIdx = 0;

  URL_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = URL_REGEX.exec(normalized)) !== null) {
    const matchStart = match.index;
    const rawToken = match[0];

    if (matchStart > lastIdx) {
      result += escapeHtml(normalized.slice(lastIdx, matchStart));
    }

    const { urlPart, trailing } = splitTrailingPunctuation(rawToken);
    const safeHref = sanitizeUrl(urlPart);
    if (safeHref) {
      result += `<a href="${escapeHtml(safeHref)}" target="_blank" rel="noopener noreferrer">${escapeHtml(urlPart)}</a>${escapeHtml(trailing)}`;
    } else {
      result += escapeHtml(rawToken);
    }

    lastIdx = matchStart + rawToken.length;
  }

  if (lastIdx < normalized.length) {
    result += escapeHtml(normalized.slice(lastIdx));
  }

  return result.replace(/\n/g, '<br>');
};

const appendLinkifiedTextNodes = (
  text: string,
  targetParent: Node,
  outDoc: Document,
  insideAnchor: boolean
) => {
  if (!text) return;
  if (insideAnchor) {
    targetParent.appendChild(outDoc.createTextNode(text));
    return;
  }

  let lastIdx = 0;
  URL_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = URL_REGEX.exec(text)) !== null) {
    const matchStart = match.index;
    const rawToken = match[0];

    if (matchStart > lastIdx) {
      targetParent.appendChild(outDoc.createTextNode(text.slice(lastIdx, matchStart)));
    }

    const { urlPart, trailing } = splitTrailingPunctuation(rawToken);
    const safeHref = sanitizeUrl(urlPart);
    if (safeHref) {
      const a = outDoc.createElement('a');
      a.setAttribute('href', safeHref);
      a.setAttribute('target', '_blank');
      a.setAttribute('rel', 'noopener noreferrer');
      a.textContent = urlPart;
      targetParent.appendChild(a);
      if (trailing) {
        targetParent.appendChild(outDoc.createTextNode(trailing));
      }
    } else {
      targetParent.appendChild(outDoc.createTextNode(rawToken));
    }

    lastIdx = matchStart + rawToken.length;
  }

  if (lastIdx < text.length) {
    targetParent.appendChild(outDoc.createTextNode(text.slice(lastIdx)));
  }
};

/**
 * Limpia y sanea HTML enriquecido manteniendo exclusivamente etiquetas y estilos de lista permitidos.
 */
export const sanitizeRichHtml = (html: string, autoLinkify = true): string => {
  if (!html || !html.trim()) return '';
  if (typeof DOMParser === 'undefined') {
    return html;
  }

  const parser = new DOMParser();
  const parsed = parser.parseFromString(html, 'text/html');
  const outDoc = document.implementation.createHTMLDocument('');
  const outRoot = outDoc.body;

  const walk = (srcNode: Node, destParent: Node, insideAnchor: boolean) => {
    if (srcNode.nodeType === Node.TEXT_NODE) {
      const textVal = srcNode.textContent || '';
      if (autoLinkify) {
        appendLinkifiedTextNodes(textVal, destParent, outDoc, insideAnchor);
      } else {
        destParent.appendChild(outDoc.createTextNode(textVal));
      }
      return;
    }

    if (srcNode.nodeType !== Node.ELEMENT_NODE) return;

    const el = srcNode as Element;
    let tag = el.tagName.toLowerCase();

    if (tag === 'iframe') {
      const iframeSrc = el.getAttribute('src') || '';
      const validVideo = parseVideoUrl(iframeSrc, el.getAttribute('title') || '');
      if (validVideo) {
        const a = outDoc.createElement('a');
        a.setAttribute('href', validVideo.url);
        a.setAttribute('target', '_blank');
        a.setAttribute('rel', 'noopener noreferrer');
        a.textContent = validVideo.label;
        destParent.appendChild(a);
      }
      return;
    }

    if (STRIP_WITH_CONTENT_TAGS.has(tag)) {
      return;
    }

    if (tag === 'b') tag = 'strong';
    if (tag === 'i') tag = 'em';

    if (!ALLOWED_TAGS.has(tag)) {
      Array.from(el.childNodes).forEach((child) => walk(child, destParent, insideAnchor));
      return;
    }

    if (tag === 'a') {
      const hrefAttr = el.getAttribute('href') || '';
      const safeHref = sanitizeUrl(hrefAttr);
      if (!safeHref || insideAnchor) {
        Array.from(el.childNodes).forEach((child) => walk(child, destParent, insideAnchor));
        return;
      }
      const a = outDoc.createElement('a');
      a.setAttribute('href', safeHref);
      a.setAttribute('target', '_blank');
      a.setAttribute('rel', 'noopener noreferrer');
      Array.from(el.childNodes).forEach((child) => walk(child, a, true));
      destParent.appendChild(a);
      return;
    }

    const newEl = outDoc.createElement(tag);

    if (tag === 'ol') {
      const styleAttr = el.getAttribute('data-list-style') as OrderedListStyle | null;
      const validStyle = styleAttr && ALLOWED_OL_STYLES.includes(styleAttr) ? styleAttr : 'decimal';
      newEl.setAttribute('data-list-style', validStyle);
    } else if (tag === 'ul') {
      const styleAttr = el.getAttribute('data-list-style') as UnorderedListStyle | null;
      const validStyle = styleAttr && ALLOWED_UL_STYLES.includes(styleAttr) ? styleAttr : 'disc';
      newEl.setAttribute('data-list-style', validStyle);
    }

    Array.from(el.childNodes).forEach((child) => walk(child, newEl, insideAnchor));
    destParent.appendChild(newEl);
  };

  Array.from(parsed.body.childNodes).forEach((child) => walk(child, outRoot, false));

  const visibleText = (outRoot.textContent || '').replace(/\u00a0/g, ' ').trim();
  if (!visibleText) {
    return '';
  }

  return outRoot.innerHTML;
};

/**
 * Convierte contenido (HTML o texto plano legado) en HTML seguro listo para editar o mostrar.
 */
export const toEditableHtml = (raw?: string): string => {
  if (!raw || !raw.trim()) return '';
  if (hasRichHtmlTags(raw)) {
    return sanitizeRichHtml(raw, true);
  }
  return linkifyPlainText(raw);
};

/**
 * Extrae todos los enlaces válidos y únicos en orden de aparición dentro del texto o HTML.
 */
export const extractLinksFromRichText = (raw?: string): ExtractedLink[] => {
  const html = toEditableHtml(raw);
  if (!html) return [];

  if (typeof DOMParser === 'undefined') {
    return [];
  }

  const parsed = new DOMParser().parseFromString(html, 'text/html');
  const seen = new Set<string>();
  const links: ExtractedLink[] = [];

  parsed.body.querySelectorAll('a[href]').forEach((a) => {
    const safe = sanitizeUrl(a.getAttribute('href') || '');
    if (!safe || seen.has(safe)) return;
    seen.add(safe);
    const label = (a.textContent || '').trim() || safe;
    links.push({ url: safe, label });
  });

  return links;
};

/**
 * Convierte HTML enriquecido en texto plano legible (con prefijos de listas), útil para búsquedas y resúmenes.
 */
export const richTextToPlainText = (raw?: string, singleLine = false): string => {
  if (!raw) return '';

  if (!hasRichHtmlTags(raw)) {
    return singleLine ? raw.replace(/\s+/g, ' ').trim() : raw.trim();
  }

  if (typeof DOMParser === 'undefined') {
    const stripped = raw.replace(/<[^>]+>/g, ' ');
    return singleLine ? stripped.replace(/\s+/g, ' ').trim() : stripped.trim();
  }

  const parsed = new DOMParser().parseFromString(raw, 'text/html');
  let out = '';

  const walkPlain = (node: Node, listCtx?: { tag: 'ol' | 'ul'; style: string; index: number }) => {
    if (node.nodeType === Node.TEXT_NODE) {
      out += node.textContent || '';
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;

    const el = node as Element;
    const tag = el.tagName.toLowerCase();

    if (STRIP_WITH_CONTENT_TAGS.has(tag)) return;

    if (tag === 'br') {
      out += '\n';
      return;
    }

    if (tag === 'ol' || tag === 'ul') {
      if (out && !out.endsWith('\n')) out += '\n';
      const defaultStyle = tag === 'ol' ? 'decimal' : 'disc';
      const style = el.getAttribute('data-list-style') || defaultStyle;
      let counter = 0;
      Array.from(el.childNodes).forEach((child) => {
        if (child.nodeType === Node.ELEMENT_NODE && (child as Element).tagName.toLowerCase() === 'li') {
          counter += 1;
          walkPlain(child, { tag, style, index: counter });
        } else {
          walkPlain(child, listCtx);
        }
      });
      if (out && !out.endsWith('\n')) out += '\n';
      return;
    }

    if (tag === 'li') {
      if (out && !out.endsWith('\n')) out += '\n';
      if (listCtx?.tag === 'ol') {
        const prefix =
          listCtx.style === 'paren'
            ? `${listCtx.index}) `
            : listCtx.style === 'dash'
              ? `${listCtx.index}- `
              : `${listCtx.index}. `;
        out += prefix;
      } else if (listCtx?.tag === 'ul') {
        out += listCtx.style === 'dash' ? '– ' : '• ';
      } else {
        out += '• ';
      }
      Array.from(el.childNodes).forEach((child) => walkPlain(child, listCtx));
      if (!out.endsWith('\n')) out += '\n';
      return;
    }

    const isBlock = tag === 'p' || tag === 'div';
    if (isBlock && out && !out.endsWith('\n')) {
      out += '\n';
    }
    Array.from(el.childNodes).forEach((child) => walkPlain(child, listCtx));
    if (isBlock && out && !out.endsWith('\n')) {
      out += '\n';
    }
  };

  Array.from(parsed.body.childNodes).forEach((child) => walkPlain(child));

  const cleaned = out.replace(/\u00a0/g, ' ');
  if (singleLine) {
    return cleaned.replace(/\s+/g, ' ').trim();
  }
  return cleaned.replace(/\n{3,}/g, '\n\n').trim();
};

export const isRichTextEmpty = (raw?: string): boolean => {
  return richTextToPlainText(raw, true).length === 0;
};


export type VideoProvider = 'youtube' | 'gdrive';

export interface EmbeddedVideo {
  provider: VideoProvider;
  id: string;
  url: string;
  embedUrl: string;
  thumbnailUrl: string;
  label: string;
}

const YOUTUBE_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;
const GDRIVE_ID_REGEX = /^[a-zA-Z0-9_-]{15,64}$/;

/**
 * Detecta si una URL corresponde a un vídeo de YouTube o de Google Drive
 * y genera de forma segura su enlace canónico, URL embebida (embed/preview) y miniatura.
 */
export const parseVideoUrl = (rawUrl: string, label?: string): EmbeddedVideo | null => {
  let extractedInput = (rawUrl || '').trim();
  if (/^<iframe\b/i.test(extractedInput) || /<iframe\b[^>]*\bsrc=/i.test(extractedInput)) {
    const srcMatch = extractedInput.match(/src\s*=\s*["']([^"']+)["']/i);
    if (!srcMatch) return null;
    extractedInput = srcMatch[1].trim();
  }

  const safe = sanitizeUrl(extractedInput);
  if (!safe) return null;

  let parsed: URL;
  try {
    parsed = new URL(safe);
  } catch {
    return null;
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  const cleanLabel = (label || '').trim();
  const isCustomLabel =
    cleanLabel && cleanLabel !== rawUrl.trim() && cleanLabel !== extractedInput && cleanLabel !== safe;

  // 1. YouTube (youtube.com, m.youtube.com, youtu.be, youtube-nocookie.com)
  if (
    host === 'youtu.be' ||
    host === 'youtube.com' ||
    host === 'm.youtube.com' ||
    host === 'youtube-nocookie.com'
  ) {
    let videoId: string | null = null;
    if (host === 'youtu.be') {
      const seg = parsed.pathname.split('/').filter(Boolean)[0] || '';
      if (YOUTUBE_ID_REGEX.test(seg)) videoId = seg;
    } else {
      const vParam = parsed.searchParams.get('v') || '';
      if (YOUTUBE_ID_REGEX.test(vParam)) {
        videoId = vParam;
      } else {
        const parts = parsed.pathname.split('/').filter(Boolean);
        if (parts.length >= 2 && ['embed', 'shorts', 'live', 'v'].includes(parts[0])) {
          if (YOUTUBE_ID_REGEX.test(parts[1])) videoId = parts[1];
        }
      }
    }

    if (!videoId) return null;
    return {
      provider: 'youtube',
      id: videoId,
      url: `https://www.youtube.com/watch?v=${videoId}`,
      embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}?rel=0`,
      thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      label: isCustomLabel ? cleanLabel : 'Vídeo de YouTube',
    };
  }

  // 2. Google Drive (drive.google.com, docs.google.com)
  if (host === 'drive.google.com' || host === 'docs.google.com') {
    let fileId: string | null = null;
    const matchPath = parsed.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]{15,64})/);
    if (matchPath) {
      fileId = matchPath[1];
    } else {
      const qId = parsed.searchParams.get('id') || '';
      if (GDRIVE_ID_REGEX.test(qId)) {
        fileId = qId;
      }
    }

    if (!fileId) return null;
    return {
      provider: 'gdrive',
      id: fileId,
      url: `https://drive.google.com/file/d/${fileId}/view`,
      embedUrl: `https://drive.google.com/file/d/${fileId}/preview`,
      thumbnailUrl: `https://drive.google.com/thumbnail?id=${fileId}&sz=w800`,
      label: isCustomLabel ? cleanLabel : 'Vídeo en Google Drive',
    };
  }

  return null;
};

/**
 * Extrae todos los vídeos válidos de YouTube y Google Drive en orden de aparición.
 */
export const extractVideosFromRichText = (raw?: string): EmbeddedVideo[] => {
  const links = extractLinksFromRichText(raw);
  if (links.length === 0) return [];

  const seen = new Set<string>();
  const videos: EmbeddedVideo[] = [];

  for (const lnk of links) {
    const parsed = parseVideoUrl(lnk.url, lnk.label);
    if (!parsed) continue;
    const key = `${parsed.provider}:${parsed.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    videos.push(parsed);
  }

  return videos;
};
