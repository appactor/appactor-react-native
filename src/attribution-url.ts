const clicks = ['ttclid', 'gclid', 'gbraid', 'wbraid', 'fbclid'];
const utms = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'utm_id'];

// Decode individual query values so one malformed escape cannot discard a valid campaign.
// Never forward the URL, fragment, or arbitrary query parameters to the native bridge.
export function parseAttributionUrl(url: string) {
  if (typeof url !== 'string' || url.length > 8192 || !/^[A-Za-z][A-Za-z0-9+.-]*:/.test(url)) return null;
  const link = url.split('#', 1)[0]!;
  const start = link.indexOf('?');
  if (start < 0) return null;
  const fields = new Map<string, string>();
  for (const pair of link.slice(start + 1).split('&')) {
    const separator = pair.indexOf('=');
    if (separator < 1) continue;
    const key = pair.slice(0, separator);
    const click = clicks.includes(key);
    if (fields.has(key) || (!click && !utms.includes(key))) continue;
    let decoded: string;
    try {
      decoded = decodeURIComponent(pair.slice(separator + 1).replace(/\+/g, ' '));
    } catch {
      continue;
    }
    if (Array.from(decoded).some(isInvalidCharacter)) continue;
    const value = decoded.trim();
    const limit = key === 'utm_source' ? 64 : key === 'utm_id' ? 120 : 255;
    if (!value || value.length > limit || (click && /[^A-Za-z0-9._~-]/.test(value))) continue;
    fields.set(key, value);
  }
  if (!fields.size) return null;
  const identifiers = Array.from(fields).filter(([key]) => clicks.includes(key) && key !== 'fbclid');
  const fbclid = fields.get('fbclid');
  if (fbclid) identifiers.push(['fbc', 'fb.1.' + Date.now() + '.' + fbclid]);
  const source = fields.get('utm_source') ?? 'deep_link';
  return {
    identifiers,
    attribution: {
      source,
      network: source,
      providerName: source,
      medium: fields.get('utm_medium'),
      campaignId: fields.get('utm_id'),
      campaign: fields.get('utm_campaign'),
      keyword: fields.get('utm_term'),
      creative: fields.get('utm_content'),
      clickId: clicks.map((key) => fields.get(key)).find(Boolean),
      metadata: fbclid ? { fbclid } : undefined,
    },
  };
}

function isInvalidCharacter(character: string): boolean {
  const code = character.codePointAt(0)!;
  return code < 32 || (code >= 127 && code <= 159) || code === 0x200b || code === 0xfeff || code === 0xfffd || (code >= 0xd800 && code <= 0xdfff);
}
