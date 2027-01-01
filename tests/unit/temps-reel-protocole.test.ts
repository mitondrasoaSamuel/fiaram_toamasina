import { describe, expect, it } from "vitest";
import {
  CHEMIN_PUBLIER,
  CHEMIN_WS,
  estBoucleLocale,
  estCheminPublier,
  estCheminWs,
} from "../../scripts/temps-reel/protocole.mjs";

describe("realtime gateway protocol", () => {
  it("recognizes the websocket path with or without a query string", () => {
    expect(estCheminWs(CHEMIN_WS)).toBe(true);
    expect(estCheminWs(`${CHEMIN_WS}?x=1`)).toBe(true);
    expect(estCheminWs("/temps-reel/autre")).toBe(false);
  });

  it("recognizes the local publish path", () => {
    expect(estCheminPublier(CHEMIN_PUBLIER)).toBe(true);
    expect(estCheminPublier(CHEMIN_WS)).toBe(false);
  });

  it("accepts publish requests only from the local loopback", () => {
    expect(estBoucleLocale("127.0.0.1")).toBe(true);
    expect(estBoucleLocale("::1")).toBe(true);
    expect(estBoucleLocale("::ffff:127.0.0.1")).toBe(true);
    expect(estBoucleLocale("10.0.0.4")).toBe(false);
    expect(estBoucleLocale(undefined)).toBe(false);
  });
});
