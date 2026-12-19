import { describe, expect, it } from 'vitest';
import { translateAppIntent, translateWebUrl } from '../../src/utils/translate';

describe('translate', () => {
  const text = 'Hola; ¿qué tal? #tag & más';
  it('the web page carries the whole text, into the given language', () => {
    const url = new URL(translateWebUrl(text, 'es'));
    expect(url.searchParams.get('text')).toBe(text);
    expect(url.searchParams.get('tl')).toBe('es');
  });
  it('the Android intent sends the text to the Translate app, the web page as fallback', () => {
    const intent = translateAppIntent(text, 'en');
    expect(intent.startsWith('intent:#Intent;action=android.intent.action.SEND;type=text/plain;')).toBe(true);
    expect(intent).toContain('package=com.google.android.apps.translate;');
    expect(intent.endsWith(';end')).toBe(true);
    const extra = /S\.android\.intent\.extra\.TEXT=([^;]*);/.exec(intent)![1];
    expect(decodeURIComponent(extra)).toBe(text);
    const fallback = /S\.browser_fallback_url=([^;]*);/.exec(intent)![1];
    expect(new URL(decodeURIComponent(fallback)).searchParams.get('text')).toBe(text);
  });
});
