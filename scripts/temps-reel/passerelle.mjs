import http from "node:http";
import net from "node:net";
import { WebSocketServer } from "ws";
import {
  MESSAGE_CHANGEMENT,
  estBoucleLocale,
  estCheminPublier,
  estCheminWs,
} from "./protocole.mjs";

const PORT = Number(process.env.PORT || 3000);
const NEXT_PORT = Number(process.env.NEXT_PORT || 3001);
const NEXT_HOST = "127.0.0.1";
const PING_MS = 25000;

const clients = new Set();
const wss = new WebSocketServer({ noServer: true });

function diffuser() {
  for (const client of clients) {
    if (client.readyState === client.OPEN) client.send(MESSAGE_CHANGEMENT);
  }
}

function entetesProxy(req) {
  const headers = { ...req.headers };
  headers["x-forwarded-host"] = req.headers["x-forwarded-host"] || req.headers.host || "";
  if (!headers["x-forwarded-proto"]) headers["x-forwarded-proto"] = "http";
  return headers;
}

function proxyHttp(req, res) {
  const cible = http.request(
    { hostname: NEXT_HOST, port: NEXT_PORT, path: req.url, method: req.method, headers: entetesProxy(req) },
    (amont) => {
      res.writeHead(amont.statusCode ?? 502, amont.headers);
      amont.pipe(res);
    },
  );
  cible.on("error", () => {
    if (!res.headersSent) res.writeHead(502, { "content-type": "text/plain; charset=utf-8" });
    res.end("Application indisponible");
  });
  req.pipe(cible);
}

function proxyUpgrade(req, socket, head) {
  const cible = net.connect(NEXT_PORT, NEXT_HOST, () => {
    const lignes = [`${req.method} ${req.url} HTTP/1.1`];
    for (const [cle, valeur] of Object.entries(req.headers)) {
      if (valeur === undefined) continue;
      if (Array.isArray(valeur)) for (const item of valeur) lignes.push(`${cle}: ${item}`);
      else lignes.push(`${cle}: ${valeur}`);
    }
    cible.write(`${lignes.join("\r\n")}\r\n\r\n`);
    if (head?.length) cible.write(head);
    socket.pipe(cible);
    cible.pipe(socket);
  });
  cible.on("error", () => socket.destroy());
  socket.on("error", () => cible.destroy());
}

async function sessionValide(cookie) {
  try {
    const r = await fetch(`http://${NEXT_HOST}:${NEXT_PORT}/api/temps-reel/session`, {
      headers: { cookie: cookie || "" },
      redirect: "manual",
    });
    return r.status === 204;
  } catch {
    return false;
  }
}

function lireCorps(req) {
  return new Promise((resolve, reject) => {
    const morceaux = [];
    let taille = 0;
    req.on("data", (c) => {
      taille += c.length;
      if (taille > 2048) {
        reject(new Error("trop gros"));
        req.destroy();
        return;
      }
      morceaux.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(morceaux).toString("utf8")));
    req.on("error", reject);
  });
}

async function publier(req, res) {
  if (!estBoucleLocale(req.socket.remoteAddress)) {
    res.writeHead(403);
    res.end();
    return;
  }
  try {
    await lireCorps(req);
    diffuser();
    res.writeHead(204);
    res.end();
  } catch {
    res.writeHead(400);
    res.end();
  }
}

async function accepterWs(req, socket, head) {
  if (!(await sessionValide(req.headers.cookie))) {
    socket.write("HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n");
    socket.destroy();
    return;
  }
  wss.handleUpgrade(req, socket, head, (ws) => {
    clients.add(ws);
    ws.on("close", () => clients.delete(ws));
    ws.on("error", () => clients.delete(ws));
  });
}

const serveur = http.createServer((req, res) => {
  if (req.method === "POST" && estCheminPublier(req.url)) {
    void publier(req, res);
    return;
  }
  if (estCheminWs(req.url) || estCheminPublier(req.url)) {
    res.writeHead(426, { "content-type": "text/plain; charset=utf-8" });
    res.end("WebSocket requis");
    return;
  }
  proxyHttp(req, res);
});

serveur.on("upgrade", (req, socket, head) => {
  if (estCheminWs(req.url)) {
    void accepterWs(req, socket, head);
    return;
  }
  proxyUpgrade(req, socket, head);
});

setInterval(() => {
  for (const client of clients) {
    if (client.readyState === client.OPEN) client.ping();
  }
}, PING_MS).unref();

serveur.listen(PORT, process.env.PASSERELLE_HOTE || "0.0.0.0", () => {
  console.info(`Passerelle temps réel sur le port ${PORT}`);
});
