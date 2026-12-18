import { spawn, type ChildProcess } from 'node:child_process';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Request, type Response } from 'express';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const FLASK_PORT = Number(process.env.FLASK_PORT || 5000);
const FLASK_HOST = '127.0.0.1';
const IS_PROD = process.env.NODE_ENV === 'production';

let flaskProc: ChildProcess | null = null;
let isShuttingDown = false;

function startFlaskBackend(): void {
  const backendEntry = path.resolve(__dirname, 'backend', 'app.py');
  flaskProc = spawn('python3', [backendEntry], {
    cwd: __dirname,
    env: {
      ...process.env,
      FLASK_PORT: String(FLASK_PORT),
      PYTHONUNBUFFERED: '1',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  flaskProc.stdout?.on('data', (chunk: Buffer) => {
    process.stdout.write(`[flask] ${chunk.toString()}`);
  });
  flaskProc.stderr?.on('data', (chunk: Buffer) => {
    process.stderr.write(`[flask] ${chunk.toString()}`);
  });
  flaskProc.on('exit', (code, signal) => {
    console.log(`[flask] exited with code=${code} signal=${signal}`);
    flaskProc = null;
    if (!isShuttingDown) {
      setTimeout(() => {
        if (!isShuttingDown && !flaskProc) {
          console.log('[flask] restarting backend...');
          startFlaskBackend();
        }
      }, 1500);
    }
  });
}

function checkFlaskReady(): Promise<boolean> {
  return new Promise((resolve) => {
    const req = http.get(
      {
        hostname: FLASK_HOST,
        port: FLASK_PORT,
        path: '/api/health',
        timeout: 800,
      },
      (res) => {
        res.resume();
        resolve(res.statusCode === 200);
      }
    );
    req.on('error', () => resolve(false));
    req.on('timeout', () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function waitForFlask(maxWaitMs = 10000): Promise<boolean> {
  const deadline = Date.now() + maxWaitMs;
  while (Date.now() < deadline) {
    if (await checkFlaskReady()) {
      return true;
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
}

function proxyApiRequest(req: Request, res: Response): void {
  const headers: Record<string, string | string[] | undefined> = {
    ...req.headers,
    host: `${FLASK_HOST}:${FLASK_PORT}`,
  };

  const proxyReq = http.request(
    {
      hostname: FLASK_HOST,
      port: FLASK_PORT,
      path: req.originalUrl,
      method: req.method,
      headers,
    },
    (proxyRes) => {
      res.status(proxyRes.statusCode || 502);
      for (const [key, value] of Object.entries(proxyRes.headers)) {
        if (value !== undefined) {
          res.setHeader(key, value);
        }
      }
      proxyRes.pipe(res);
    }
  );

  proxyReq.on('error', (err) => {
    console.error('[proxy] error forwarding to Flask:', err.message);
    if (!res.headersSent) {
      res.status(503).json({
        status: 'error',
        message: 'Python Flask backend is unavailable. Please retry in a moment.',
      });
    }
  });

  req.pipe(proxyReq);
}

async function main(): Promise<void> {
  startFlaskBackend();
  const ready = await waitForFlask(8000);
  if (ready) {
    console.log(`[server] Flask backend ready on http://${FLASK_HOST}:${FLASK_PORT}`);
  } else {
    console.warn('[server] Flask backend did not respond within 8s; proxy will retry on requests.');
  }

  const app = express();

  app.use('/api', async (req: Request, res: Response) => {
    const alive = await checkFlaskReady();
    if (!alive) {
      await waitForFlask(4000);
    }
    proxyApiRequest(req, res);
  });

  if (IS_PROD) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`[server] Bluestock MF Analytics running on http://0.0.0.0:${PORT}`);
  });

  const cleanup = () => {
    isShuttingDown = true;
    server.close();
    if (flaskProc) {
      flaskProc.kill('SIGTERM');
    }
    process.exit(0);
  };

  process.on('SIGINT', cleanup);
  process.on('SIGTERM', cleanup);
}

main().catch((err) => {
  console.error('[server] Fatal startup error:', err);
  process.exit(1);
});
