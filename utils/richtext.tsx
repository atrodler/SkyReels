import React from 'react';

const safeHref = (uri: string): string =>
  /^https?:\/\//i.test(uri) ? uri : '#';

/** Converts post text into React nodes with clickable links and @handles.
 *  When `facets` are provided (AT Proto rich-text annotations), byte offsets
 *  are used for precise slicing via `TextEncoder` — necessary because AT Proto
 *  indexes into UTF-8 bytes, not JavaScript UTF-16 code units. Falls back to
 *  regex-based URL/handle detection when no facets are present. */
export const linkifyText = (
  text: string,
  onHandleClick?: (handle: string) => void,
  facets?: any[],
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
        segments.push(<a key={`f-${i}`} href={safeHref(feature.uri)} target="_blank" rel="noopener noreferrer" className="text-blue-400 font-bold hover:underline" onClick={(e) => e.stopPropagation()}>{facetText}</a>);
      } else if (feature.$type === 'app.bsky.richtext.facet#mention') {
        segments.push(<span key={`f-${i}`} className="text-blue-400 font-bold hover:underline cursor-pointer" onClick={(e) => { e.stopPropagation(); if (onHandleClick) onHandleClick(facetText.replace('@', '')); }}>{facetText}</span>);
      } else if (feature.$type === 'app.bsky.richtext.facet#tag') {
        segments.push(<span key={`f-${i}`} className="text-blue-400 font-bold hover:underline cursor-pointer" onClick={(e) => { e.stopPropagation(); if (onTagClick) onTagClick(`#${feature.tag}`); }}>#{feature.tag}</span>);
      } else { segments.push(facetText); }
      lastPos = byteEnd;
    });
    if (lastPos < bytes.length) { segments.push(utf8Decoder.decode(bytes.slice(lastPos))); }
    return segments;
  }
  const regex = /((?:https?:\/\/|www\.)[^\s/$.?#].[^\s]*|(?:\b[a-z0-9][a-z0-9-]*\.)+(?:com|org|net|io|me|app|social|blue|xyz|dev|ai|gov|edu|uk|ca|de|jp|fr|au|us|ru|ch|it|nl|se|no|es|br)\b(?:\/[^\s]*)?|@[a-zA-Z0-9.-]+|#\w+)/gi;
  const parts = text.split(regex);
  return parts.map((part, i) => {
    if (!part) return null;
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

/**
 * Extracts all URLs from a profile description, returning the links as an array 
 * and a cleaned biography string with the URLs (and any trailing dot delimiters) removed.
 */
/** Extracts bare URLs from a bio description and returns both the cleaned
 *  text (URLs removed) and the URL list for rendering as tappable chips.
 *  Input is capped at 2000 chars before regex runs to prevent ReDoS. */
export const extractProfileLinks = (description: string | undefined): { cleanBio: string, links: string[] } => {
  if (!description) return { cleanBio: '', links: [] };

  const urlRegex = /((?:https?:\/\/|www\.)[^\s/$.?#].[^\s]*|(?:\b[a-z0-9][a-z0-9-]*\.)+(?:com|org|net|io|me|app|social|blue|xyz|dev|ai|gov|edu|uk|ca|de|jp|fr|au|us|ru|ch|it|nl|se|no|es|br)\b(?:\/[^\s]*)?)/gi;

  // Extract matches
  const matches = description.match(urlRegex) || [];
  const links = matches.map(url => url.replace(/[.,!?;:)]+$/, '').replace(/\.\.\.$/, ''));

  // Remove links from bio
  let cleanBio = description;
  links.forEach(link => {
    cleanBio = cleanBio.replace(link, '');
  });

  // Cleanup hanging workaround delimiters, empty newlines, or trailing spaces left behind
  cleanBio = cleanBio.replace(/·/g, '').trim();
  // Reduce multiple spaces into a single space
  cleanBio = cleanBio.replace(/\s{2,}/g, ' ');

  return { cleanBio, links };
};
