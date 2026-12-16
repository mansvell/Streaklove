import { next } from '@vercel/functions';

// Retire the previous public origins, including API endpoints, until detached in Vercel.
const retired = new Set(['only-us-mn.vercel.app', 'only-uss.vercel.app']);
export default function middleware(request) {
  const host = new URL(request.url).hostname.toLowerCase().replace(/\.$/, '');
  if (!retired.has(host)) return next();
  return new Response('Cette adresse a été retirée.', {
    status: 410,
    headers: {
      'content-type': 'text/plain; charset=utf-8',
      'cache-control': 'private, no-store',
      'x-robots-tag': 'noindex',
    },
  });
}
