const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const shortCode = /^[0-9]{6}$/u;

function json(body, status = 200, headers = {}) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store", ...headers }
  });
}

export class Intentos {
  constructor(context, env) {
    this.sql = context.storage.sql;
    this.invitations = env.INVITACIONES ? JSON.parse(env.INVITACIONES) : null;
    this.sql.exec(
      "CREATE TABLE IF NOT EXISTS fallos (visitante TEXT NOT NULL, fecha INTEGER NOT NULL)"
    );
  }

  fetch(request) {
    if (!this.invitations) return json({ error: "no_disponible" }, 503);
    const code = request.headers.get("X-Codigo");
    const visitor = request.headers.get("X-Visitante");
    const now = Date.now();
    this.sql.exec("DELETE FROM fallos WHERE fecha <= ?", now - DAY);

    const { total, recent, visitorFailures } = this.sql.exec(
      `SELECT COUNT(*) AS total,
         COUNT(CASE WHEN fecha > ? THEN 1 END) AS recent,
         COUNT(CASE WHEN fecha > ? AND visitante = ? THEN 1 END) AS visitorFailures
       FROM fallos`,
      now - 15 * MINUTE, now - 10 * MINUTE, visitor
    ).one();

    if (visitorFailures >= 5 || recent >= 14 || total >= 45) {
      return json({ error: "muchos_intentos" }, 429);
    }
    if (Object.hasOwn(this.invitations, code)) {
      return json({ invitation: this.invitations[code] });
    }
    this.sql.exec("INSERT INTO fallos VALUES (?, ?)", visitor, now);
    return json({ error: "codigo_invalido" }, 404);
  }
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin");
    const path = new URL(request.url).pathname;
    if (origin !== env.ORIGEN || path !== "/abrir") {
      return json({ error: "ruta_invalida" }, 404);
    }

    const cors = {
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "X-Codigo",
      Vary: "Origin"
    };
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (request.method !== "POST") return json({ error: "metodo_invalido" }, 405, cors);

    const code = request.headers.get("X-Codigo") ?? "";
    const ip = request.headers.get("CF-Connecting-IP");
    if (!shortCode.test(code)) return json({ error: "codigo_invalido" }, 400, cors);
    if (!ip || !env.LIMITE_SAL) return json({ error: "no_disponible" }, 503, cors);

    const input = new TextEncoder().encode(env.LIMITE_SAL + "|" + ip);
    const hash = await crypto.subtle.digest("SHA-256", input);
    const visitor = Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("");
    const response = await env.INTENTOS.getByName("navidad-2026").fetch("https://intentos/abrir", {
      method: "POST",
      headers: { "X-Codigo": code, "X-Visitante": visitor }
    });

    const headers = new Headers(response.headers);
    for (const [key, value] of Object.entries(cors)) headers.set(key, value);
    return new Response(response.body, { status: response.status, headers });
  }
};
