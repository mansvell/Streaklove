import { run } from '../lib/store.js';
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  const body = req.body;
  if (
    req.method !== 'POST' ||
    !req.headers['content-type']?.startsWith('application/json') ||
    req.headers['sec-fetch-site'] === 'cross-site' ||
    typeof body?.op !== 'string' ||
    (body.op.startsWith('admin') &&
      ((req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin') ||
        (req.headers.origin && req.headers.origin !== 'https://' + req.headers.host)))
  )
    return res.status(400).json({ error: 'Requête invalide.' });
  try {
    const session = req.headers.cookie?.match(/(?:^|; *)__Host-only=([a-f0-9]{64})\b/)?.[1];
    if (!session && !['register', 'login'].includes(body.op))
      return res.status(401).json({ error: 'Reconnectez-vous pour continuer.' });
    const result = await run(body, session);
    if (result.secret || body.op === 'logout' || (body.op === 'eraseAccount' && !result.error))
      res.setHeader(
        'Set-Cookie',
        '__Host-only=' +
          (result.secret || '') +
          '; Path=/; Max-Age=' +
          (result.secret ? 2592000 : 0) +
          '; Secure; HttpOnly; SameSite=Strict',
      );
    delete result.secret;
    return res.status(result.status || 200).json(result);
  } catch (e) {
    if (e.status && e.status >= 400 && e.status < 500)
      return res.status(e.status).json({ error: e.message });
    if (e.storageUnavailable) {
      res.setHeader('Retry-After', '60');
      return res.status(503).json({ error: e.message });
    }
    console.error('Storage', body.op?.slice(0, 20), e.name, e.statusCode, e.code);
    return res.status(503).json({ error: 'Service momentanément indisponible. Réessayez.' });
  }
}
