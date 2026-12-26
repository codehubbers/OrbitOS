// Serves real API route handlers over HTTP for integration tests (#106).
//
// Next.js API routes only need a few things from Next: req.query (with the
// dynamic segments), req.cookies, a parsed JSON req.body, and the res.status,
// res.json and res.send helpers. This adds exactly those on top of Node's
// http server, so requests go through real headers and real cookies without
// starting Next itself.
import http from 'http';
import { parse as parseCookies } from 'cookie';

function compile(pattern) {
  const names = [];
  const source = pattern.replace(/\[(\w+)\]/g, (_, name) => {
    names.push(name);
    return '([^/]+)';
  });
  return { regex: new RegExp(`^${source}$`), names };
}

async function readJsonBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  if (!chunks.length) return undefined;
  const text = Buffer.concat(chunks).toString('utf8');
  const type = req.headers['content-type'] || '';
  return type.includes('application/json') ? JSON.parse(text) : text;
}

function addNextHelpers(res) {
  res.status = (code) => {
    res.statusCode = code;
    return res;
  };
  res.json = (body) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify(body));
    return res;
  };
  res.send = (body) => {
    if (Buffer.isBuffer(body) || typeof body === 'string') res.end(body);
    else res.json(body);
    return res;
  };
}

/**
 * Starts a server for the given routes, e.g.
 *   { '/api/auth/login': loginHandler, '/api/files/[id]': fileHandler }
 * A route can also be the whole module (`import * as upload from ...`): its
 * `config` is then honoured like Next does, so `bodyParser: false` leaves the
 * request body as a raw stream for the handler.
 * Resolves to { url, close }.
 */
export async function startApiServer(routes) {
  const table = Object.entries(routes).map(([pattern, route]) => ({
    ...compile(pattern),
    handler: typeof route === 'function' ? route : route.default,
    parseBody: route.config?.api?.bodyParser !== false,
  }));

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const route = table.find(({ regex }) => regex.test(url.pathname));
    if (!route) {
      res.statusCode = 404;
      return res.end();
    }
    const params = Object.fromEntries(
      route.names.map((name, i) => [
        name,
        decodeURIComponent(route.regex.exec(url.pathname)[i + 1]),
      ]),
    );
    req.query = { ...Object.fromEntries(url.searchParams), ...params };
    req.cookies = parseCookies(req.headers.cookie || '');
    addNextHelpers(res);
    try {
      if (route.parseBody) req.body = await readJsonBody(req);
      await route.handler(req, res);
    } catch (error) {
      // Next would answer 500 for an exception that escapes the handler.
      if (!res.headersSent) res.statusCode = 500;
      res.end();
    }
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  return {
    url: `http://127.0.0.1:${port}`,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

let nextClientIp = 1;

/**
 * A client that keeps its session cookie between requests, like a browser.
 * Each client gets its own address (through the cf-connecting-ip header,
 * which the rate limiter trusts on loopback), so users created in the same
 * test don't share rate-limit buckets.
 */
export function createClient(baseUrl) {
  const ip = `198.51.100.${nextClientIp++}`;
  let token = '';

  async function send(method, path, body, extraHeaders = {}) {
    const headers = { 'cf-connecting-ip': ip, ...extraHeaders };
    if (token) headers.cookie = `token=${token}`;
    const isForm = body instanceof FormData;
    if (body !== undefined && !isForm) {
      headers['content-type'] = 'application/json';
    }
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers,
      body: body === undefined || isForm ? body : JSON.stringify(body),
    });
    for (const header of response.headers.getSetCookie()) {
      const [pair, ...attributes] = header.split(';');
      const [name, value] = pair.split('=');
      if (name.trim() !== 'token') continue;
      const expired = attributes.some((a) => /^\s*max-age=0\s*$/i.test(a));
      token = expired ? '' : value;
    }
    return response;
  }

  async function request(method, path, body) {
    const response = await send(method, path, body);
    const text = await response.text();
    let json;
    try {
      json = text ? JSON.parse(text) : undefined;
    } catch {
      json = undefined;
    }
    return { status: response.status, body: json, text };
  }

  return {
    get: (path) => request('GET', path),
    post: (path, body) => request('POST', path, body ?? {}),
    delete: (path) => request('DELETE', path),
    // multipart/form-data upload; fetch sets the boundary itself.
    postForm: (path, form) => request('POST', path, form),
    // Raw bytes and headers, e.g. getBytes(url, { range: 'bytes=0-9' }).
    getBytes: async (path, headers) => {
      const response = await send('GET', path, undefined, headers);
      return {
        status: response.status,
        headers: response.headers,
        bytes: Buffer.from(await response.arrayBuffer()),
      };
    },
    hasSession: () => Boolean(token),
  };
}
