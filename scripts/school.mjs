import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import postgres from 'postgres';
import { generateVAPIDKeys } from 'web-push';
import { preview } from 'vite';
import { schoolUrl, supabaseStore } from '../lib/supabase.js';

const host = '127.0.0.1';
const port = 4173;
const origin = 'http://' + host + ':' + port;

function cli(...args) {
  // Both commands print credentials. Keep their output in memory only.
  return execFileSync(
    process.execPath,
    [resolve('node_modules/supabase/dist/supabase.js'), ...args, '--agent', 'no'],
    {
      env: { ...process.env, DO_NOT_TRACK: '1' },
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );
}

export function localConfig(status) {
  const db = new URL(status.DB_URL);
  if (
    status.API_URL?.replace(/\/$/, '') !== schoolUrl ||
    !['postgres:', 'postgresql:'].includes(db.protocol) ||
    db.host !== '127.0.0.1:55422' ||
    db.username !== 'postgres' ||
    db.pathname !== '/postgres' ||
    db.search ||
    db.hash ||
    !db.password ||
    !(status.SECRET_KEY || status.SERVICE_ROLE_KEY)
  )
    throw new Error('Instance locale StreakLove attendue.');
  return {
    password: decodeURIComponent(db.password),
    secret: status.SECRET_KEY || status.SERVICE_ROLE_KEY,
  };
}

export const initialize = `update streaklove.app set revision=1, body=$1::jsonb
  where singleton and revision=0 and body='{}'::jsonb
  and not exists (select from streaklove.accounts)
  and not exists (select from streaklove.couples)`;

async function startDatabase() {
  if (process.env.VERCEL) throw new Error('Exécution locale uniquement.');
  cli('start');
  const config = localConfig(JSON.parse(cli('status', '-o', 'json')));
  Object.assign(process.env, {
    STREAKLOVE_SCHOOL: 'local',
    STREAKLOVE_STORAGE: 'supabase',
    SUPABASE_URL: schoolUrl,
    SUPABASE_SECRET_KEY: config.secret,
  });
  delete process.env.SUPABASE_PUBLISHABLE_KEY;
  delete process.env.STREAKLOVE_ACTIVATION_SHA256;
  const store = supabaseStore();
  await store.checkBucket();
  const sql = postgres({
    host,
    port: 55422,
    username: 'postgres',
    database: 'postgres',
    password: config.password,
    ssl: false,
    max: 1,
    connect_timeout: 5,
  });
  try {
    await sql.unsafe(initialize, [JSON.stringify({ keys: generateVAPIDKeys() })]);
  } finally {
    await sql.end();
  }
  await store.read();
}

export async function serveSchool(handler) {
  return preview({
    configFile: false,
    envFile: false,
    preview: { host, port, strictPort: true, cors: false },
    plugins: [
      {
        name: 'streaklove-school',
        configurePreviewServer(server) {
          server.middlewares.use('/api/us', async (req, res) => {
            if (
              req.headers.host !== host + ':' + port ||
              req.headers.origin !== origin ||
              req.method !== 'POST'
            )
              return res.writeHead(403).end();
            try {
              const parts = [];
              let size = 0;
              for await (const chunk of req) {
                size += chunk.length;
                if (size > 4_500_000) return res.writeHead(413).end();
                parts.push(chunk);
              }
              req.body = JSON.parse(Buffer.concat(parts).toString('utf8'));
            } catch {
              return res.writeHead(400).end();
            }
            res.status = (code) => {
              res.statusCode = code;
              return res;
            };
            res.json = (data) => {
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify(data));
            };
            await handler(req, res);
          });
        },
      },
    ],
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  try {
    console.log('Démarrage de Supabase local. Le premier lancement télécharge les images Docker.');
    await startDatabase();
    const { default: handler } = await import('../api/us.js');
    await serveSchool(handler);
    console.log('StreakLove · ' + origin + '\nSupabase Studio · http://127.0.0.1:55423');
  } catch (error) {
    // CLI and database errors can contain credentials. Do not log them.
    console.error(
      /docker: command not found|podman also not found/i.test(error.stderr || '')
        ? 'Docker ou Podman est nécessaire. Démarrez le moteur puis relancez npm run school.'
        : 'Démarrage impossible. Vérifiez le moteur Docker, les ports et la configuration avec npm run school:check.',
    );
    process.exitCode = 1;
  }
}
