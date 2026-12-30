import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { proxy } from "./proxy";

const requete = (url: string, entetes: Record<string, string> = {}, cookie = true) =>
  new NextRequest(url, { headers: { ...entetes, ...(cookie ? { cookie: "eglise_session=x" } : {}) } });

afterEach(() => vi.unstubAllEnvs());

describe("HTTPS imposé en production", () => {
  it("redirige vers HTTPS une requête arrivée en HTTP derrière le serveur frontal", () => {
    vi.stubEnv("NODE_ENV", "production");
    const r = proxy(requete("http://gestion.eglise.mg/comptabilite?periode=tout", { "x-forwarded-proto": "http" }));
    expect(r.status).toBe(308);
    expect(r.headers.get("location")).toBe("https://gestion.eglise.mg/comptabilite?periode=tout");
  });

  it("ajoute HSTS aux réponses servies en HTTPS", () => {
    vi.stubEnv("NODE_ENV", "production");
    const r = proxy(requete("http://interne:3000/comptabilite", { "x-forwarded-proto": "https" }));
    expect(r.headers.get("strict-transport-security")).toBe("max-age=31536000; includeSubDomains");
    expect(r.headers.get("location")).toBeNull();
  });

  it("ne touche à rien si l'application est volontairement en HTTP (COOKIE_SECURE=false) ou en développement", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("COOKIE_SECURE", "false");
    const r = proxy(requete("http://192.168.1.10:3000/comptabilite", { "x-forwarded-proto": "http" }));
    expect([r.status, r.headers.get("strict-transport-security")]).toEqual([200, null]);
    vi.unstubAllEnvs();
    vi.stubEnv("NODE_ENV", "development");
    expect(proxy(requete("http://localhost:3000/comptabilite", { "x-forwarded-proto": "http" })).status).toBe(200);
  });

  it("sans session : renvoi vers la connexion (inchangé)", () => {
    const r = proxy(requete("http://localhost:3000/comptabilite", {}, false));
    expect(r.headers.get("location")).toBe("http://localhost:3000/connexion");
    expect(proxy(requete("http://localhost:3000/robots.txt", {}, false)).status).toBe(200);
  });
});
