import { describe, expect, it } from "vitest";
import { memeOrigine } from "./origine";

const requete = (headers: Record<string, string>) => new Request("http://0.0.0.0:3000/api", { method: "POST", headers });

describe("memeOrigine", () => {
  it("accepts a request without an Origin header", () => {
    expect(memeOrigine(requete({}))).toBe(true);
  });

  it("accepts the public origin forwarded by a proxy", () => {
    expect(memeOrigine(requete({ origin: "https://app.example.org", "x-forwarded-host": "app.example.org" }))).toBe(true);
  });

  it("falls back to the Host header", () => {
    expect(memeOrigine(requete({ origin: "http://localhost:3000", host: "localhost:3000" }))).toBe(true);
  });

  it("rejects a foreign or malformed origin", () => {
    expect(memeOrigine(requete({ origin: "https://evil.example.org", host: "app.example.org" }))).toBe(false);
    expect(memeOrigine(requete({ origin: "null", host: "app.example.org" }))).toBe(false);
  });
});
