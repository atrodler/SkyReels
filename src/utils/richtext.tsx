import React from 'react';
import type { AppBskyRichtextFacet } from '@atproto/api';

const safeHref = (uri: string): string =>
  /^(https?:\/\/|mailto:)/i.test(uri) ? uri : '#';

/** An email address in plain text (owner 2026-12-16: a description's emails are links too). */
export const EMAIL_IN_TEXT = /[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}/gi;

/** Converts post text into React nodes with clickable links and @handles.
 *  When `facets` are provided (AT Proto rich-text annotations), byte offsets
 *  are used for precise slicing via `TextEncoder` — necessary because AT Proto
 *  indexes into UTF-8 bytes, not JavaScript UTF-16 code units. Falls back to
 *  regex-based URL/handle detection when no facets are present.
 *  `onHandleClick` gets the handle, or the account's DID from a facet (its handle may have changed since). */
export const linkifyText = (
  text: string,
  onHandleClick?: (handle: string) => void,
  facets?: AppBskyRichtextFacet.Main[],
  onTagClick?: (tag: string) => void
) => {
  if (!text) return null;
  if (facets && facets.length > 0) {
    const segments: React.ReactNode[] = [];
    let lastPos = 0;
    const sortedFacets = [...facets].sort((a, b) => a.index.byteStart - b.index.byteStart);
    const utf8Encoder = new TextEncoder();
    const utf8Decoder = new TextDecoder();
    const bytes = utf8Encoder.encode(text);
    sortedFacets.forEach((facet, i) => {
      const { byteStart, byteEnd } = facet.index;
      if (byteStart > lastPos) {
        segments.push(utf8Decoder.decode(bytes.slice(lastPos, byteStart)));
      }
      const facetText = utf8Decoder.decode(bytes.slice(byteStart, byteEnd));
      const feature = facet.features[0];
      if (feature.$type === 'app.bsky.richtext.facet#link') {
        segments.push(<a key={`f-${i}`} href={safeHref((feature as AppBskyRichtextFacet.Link).uri)} target="_blank" rel="noopener noreferrer" className="text-blue-400 font-bold hover:underline" onClick={(e) => e.stopPropagation()}>{facetText}</a>);
      } else if (feature.$type === 'app.bsky.richtext.facet#mention') {
        segments.push(<span key={`f-${i}`} className="text-blue-400 font-bold hover:underline cursor-pointer" onClick={(e) => { e.stopPropagation(); if (onHandleClick) onHandleClick((feature as AppBskyRichtextFacet.Mention).did || facetText.replace('@', '')); }}>{facetText}</span>);
      } else if (feature.$type === 'app.bsky.richtext.facet#tag') {
        segments.push(<span key={`f-${i}`} className="text-blue-400 font-bold hover:underline cursor-pointer" onClick={(e) => { e.stopPropagation(); if (onTagClick) onTagClick(`#${(feature as AppBskyRichtextFacet.Tag).tag}`); }}>#{(feature as AppBskyRichtextFacet.Tag).tag}</span>);
      } else { segments.push(facetText); }
      lastPos = byteEnd;
    });
    if (lastPos < bytes.length) { segments.push(utf8Decoder.decode(bytes.slice(lastPos))); }
    return segments;
  }
  // An email first, so its name isn't taken for a link or its @domain for a handle.
  const regex = /([a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}|(?:https?:\/\/|www\.)[^\s/$.?#].[^\s]*|(?:\b[a-z0-9][a-z0-9-]*\.)+(?:com|org|net|io|me|app|social|blue|xyz|dev|ai|gov|edu|uk|ca|de|jp|fr|au|us|ru|ch|it|nl|se|no|es|br)\b(?:\/[^\s]*)?|@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+|#[\p{L}\p{M}\p{N}_]+)/giu;
  const parts = text.split(regex);
  return parts.map((part, i) => {
    if (!part) return null;
    if (!part.startsWith('@') && /^[^@\s]+@[^@\s]+$/.test(part)) {
      const address = part.replace(/[.,!?;:)]+$/, '');
      return (<a key={i} data-email href={`mailto:${address}`} className="text-blue-400 font-bold hover:underline" onClick={(e) => e.stopPropagation()}>{part}</a>);
    }
    if (part.startsWith('@') && part.length > 1) {
      const cleanHandle = part.substring(1).replace(/[.,!?;:]+$/, '');
      return (<span key={i} className="text-blue-400 font-bold hover:underline cursor-pointer" onClick={(e) => { e.stopPropagation(); if (onHandleClick) onHandleClick(cleanHandle); }}>{part}</span>);
    }
    if (part.startsWith('#') && part.length > 1) {
      return (<span key={i} className="text-blue-400 font-bold hover:underline cursor-pointer" onClick={(e) => { e.stopPropagation(); if (onTagClick) onTagClick(part); }}>{part}</span>);
    }
    if (part.match(regex)) {
      let urlTarget = part.replace(/[.,!?;:)]+$/, '');
      urlTarget = urlTarget.replace(/\.\.\.$/, '');
      if (!/^https?:\/\//i.test(urlTarget)) { urlTarget = `https://${urlTarget}`; }
      return (<a key={i} href={safeHref(urlTarget)} target="_blank" rel="noopener noreferrer" className="text-blue-400 font-bold hover:underline" onClick={(e) => e.stopPropagation()}>{part}</a>);
    }
    return part;
  });
};
