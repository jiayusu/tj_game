import { defineConfig, Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Local disk auto-save.
 *
 * The editor POSTs the project JSON here on every change and loads it back on
 * startup. Files:
 *   <project root>/saves/project.json        current state
 *   <project root>/saves/project.prev.json   previous state (one step back)
 *   <project root>/saves/backups/*.json      throttled snapshots (crash recovery)
 *
 * Available in both `npm run dev` and `npm run preview`.
 */
const SNAPSHOT_INTERVAL_MS = 5 * 60 * 1000;
const MAX_SNAPSHOTS = 30;

/**
 * Asset files live outside the project JSON: `<root>/media/<file>` is served at
 * `/media/<file>`, and the project only stores the relative path. Uploads go
 * through `POST /api/asset`, deletions through `DELETE /api/asset?path=...`.
 */
const MEDIA_DIR_NAME = 'media';

const MIME_BY_EXT: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
  '.svg': 'image/svg+xml',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.m4a': 'audio/mp4',
};

function mediaPlugin(): Plugin {
  const mediaDir = path.resolve(__dirname, MEDIA_DIR_NAME);

  const safeResolve = (relative: string): string | null => {
    let cleaned = decodeURIComponent(relative).replace(/^\/+/, '');
    // Accept both "file.png" (served under /media) and "media/file.png" (stored in the project).
    if (cleaned === MEDIA_DIR_NAME) return null;
    if (cleaned.startsWith(`${MEDIA_DIR_NAME}/`)) cleaned = cleaned.slice(MEDIA_DIR_NAME.length + 1);
    if (!cleaned || cleaned.includes('\0')) return null;
    const abs = path.resolve(mediaDir, cleaned);
    if (!abs.startsWith(mediaDir + path.sep)) return null;
    return abs;
  };

  const serve = (req: any, res: any) => {
    const abs = safeResolve(String(req.url || ''));
    if (!abs || !fs.existsSync(abs) || !fs.statSync(abs).isFile()) {
      res.statusCode = 404;
      res.end('not found');
      return;
    }
    const ext = path.extname(abs).toLowerCase();
    res.setHeader('Content-Type', MIME_BY_EXT[ext] || 'application/octet-stream');
    res.setHeader('Cache-Control', 'no-cache');
    fs.createReadStream(abs).pipe(res);
  };

  const api = (req: any, res: any) => {
    const url = new URL(String(req.url || '/'), 'http://localhost');
    const json = (code: number, payload: unknown) => {
      res.statusCode = code;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify(payload));
    };

    if (req.method === 'POST') {
      const rawName = url.searchParams.get('name') || 'asset';
      const ext = (path.extname(rawName) || '.png').toLowerCase();
      if (!MIME_BY_EXT[ext]) return json(400, { ok: false, error: `不支持的格式 ${ext}` });

      const base = path
        .basename(rawName, path.extname(rawName))
        .replace(/[^\w\u4e00-\u9fa5-]+/g, '_')
        .slice(0, 40) || 'asset';
      const fileName = `${Date.now().toString(36)}-${Math.random()
        .toString(36)
        .slice(2, 7)}-${base}${ext}`;

      const chunks: Buffer[] = [];
      req.on('data', (c: Buffer) => chunks.push(c));
      req.on('end', () => {
        try {
          const buf = Buffer.concat(chunks);
          if (buf.length === 0) return json(400, { ok: false, error: '空文件' });
          fs.mkdirSync(mediaDir, { recursive: true });
          fs.writeFileSync(path.join(mediaDir, fileName), buf);
          json(200, {
            ok: true,
            path: `${MEDIA_DIR_NAME}/${fileName}`,
            size: buf.length,
            mimeType: MIME_BY_EXT[ext],
          });
        } catch (e) {
          json(500, { ok: false, error: String(e) });
        }
      });
      return;
    }

    if (req.method === 'DELETE') {
      const abs = safeResolve(url.searchParams.get('path') || '');
      if (!abs) return json(400, { ok: false, error: '非法路径' });
      try {
        const existed = fs.existsSync(abs);
        if (existed) fs.unlinkSync(abs);
        json(200, { ok: true, deleted: existed });
      } catch (e) {
        json(500, { ok: false, error: String(e) });
      }
      return;
    }

    res.statusCode = 405;
    res.end();
  };

  return {
    name: 'zato-media',
    configureServer(server) {
      server.middlewares.use(`/${MEDIA_DIR_NAME}`, serve);
      server.middlewares.use('/api/asset', api);
    },
    configurePreviewServer(server) {
      server.middlewares.use(`/${MEDIA_DIR_NAME}`, serve);
      server.middlewares.use('/api/asset', api);
    },
  };
}

function diskSavePlugin(): Plugin {
  const dir = path.resolve(__dirname, 'saves');
  const file = path.join(dir, 'project.json');
  const prev = path.join(dir, 'project.prev.json');
  const backupDir = path.join(dir, 'backups');

  const stamp = () => {
    const d = new Date();
    const p = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(
      d.getHours()
    )}${p(d.getMinutes())}${p(d.getSeconds())}`;
  };

  const writeSnapshot = (body: string) => {
    try {
      fs.mkdirSync(backupDir, { recursive: true });
      const list = () =>
        fs
          .readdirSync(backupDir)
          .filter((f) => f.startsWith('project-') && f.endsWith('.json'))
          .sort();

      const files = list();
      const newest = files[files.length - 1];
      if (newest) {
        const age = Date.now() - fs.statSync(path.join(backupDir, newest)).mtimeMs;
        if (age < SNAPSHOT_INTERVAL_MS) return;
      }
      fs.writeFileSync(path.join(backupDir, `project-${stamp()}.json`), body, 'utf-8');

      const after = list();
      for (const old of after.slice(0, Math.max(0, after.length - MAX_SNAPSHOTS))) {
        fs.unlinkSync(path.join(backupDir, old));
      }
    } catch {
      // snapshots are best-effort
    }
  };

  const middleware = (req: any, res: any) => {
    // Lightweight metadata probe so the editor can detect a save made by
    // another window before overwriting it.
    if (req.url === '/meta' || req.url === '/meta/') {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      if (!fs.existsSync(file)) {
        res.end(JSON.stringify({ exists: false, updatedAt: 0, mtimeMs: 0 }));
        return;
      }
      const stat = fs.statSync(file);
      let updatedAt = 0;
      try {
        updatedAt = JSON.parse(fs.readFileSync(file, 'utf-8')).updatedAt ?? 0;
      } catch {
        updatedAt = 0;
      }
      res.end(JSON.stringify({ exists: true, updatedAt, mtimeMs: stat.mtimeMs }));
      return;
    }

    if (req.method === 'GET') {
      if (!fs.existsSync(file)) {
        res.statusCode = 404;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end('{}');
        return;
      }
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.end(fs.readFileSync(file, 'utf-8'));
      return;
    }

    if (req.method === 'POST') {
      const chunks: Buffer[] = [];
      req.on('data', (c: Buffer) => chunks.push(c));
      req.on('end', () => {
        try {
          const body = Buffer.concat(chunks).toString('utf-8');
          JSON.parse(body); // validate before touching the file on disk
          fs.mkdirSync(dir, { recursive: true });

          const current = fs.existsSync(file) ? fs.readFileSync(file, 'utf-8') : null;
          if (current !== null && current !== body) {
            fs.copyFileSync(file, prev);
            writeSnapshot(current);
          }

          const tmp = `${file}.tmp`;
          fs.writeFileSync(tmp, body, 'utf-8');
          fs.renameSync(tmp, file);
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ ok: true, path: file, savedAt: Date.now() }));
        } catch (e) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ ok: false, error: String(e) }));
        }
      });
      return;
    }

    res.statusCode = 405;
    res.end();
  };

  return {
    name: 'zato-disk-save',
    configureServer(server) {
      server.middlewares.use('/api/project', middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use('/api/project', middleware);
    },
  };
}

/* force reload */
export default defineConfig({
  plugins: [react(), diskSavePlugin(), mediaPlugin()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: true,
    watch: { ignored: ['**/saves/**'] },
  },
  preview: {
    port: 4173,
    strictPort: true,
  },
});
