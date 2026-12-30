import { describe, expect, it } from "vitest";
import { formatAriary, parseAriary } from "./money";
import { aujourdhui, bornesPeriode } from "./dates";

describe("ariary", () => {
  it("formate avec séparateurs de milliers", () => {
    expect(formatAriary(1250000)).toBe("1 250 000 Ar");
    expect(formatAriary(0)).toBe("0 Ar");
    expect(formatAriary(-5000)).toBe("−5 000 Ar");
  });

  it("lit les saisies courantes et refuse les décimales ou le texte", () => {
    expect(parseAriary("1 250 000")).toBe(1250000);
    expect(parseAriary("20.000 Ar")).toBe(20000);
    expect(parseAriary("abc")).toBeNull();
    expect(parseAriary("-500")).toBeNull();
  });
});

describe("dates à Madagascar", () => {
  it("le jour change à minuit heure de Madagascar (UTC+3)", () => {
    expect(aujourdhui(new Date("2026-12-31T20:59:00Z"))).toBe("2026-12-31");
    expect(aujourdhui(new Date("2026-12-31T21:00:00Z"))).toBe("2027-01-01");
  });

  it("bornes des périodes", () => {
    const m = new Date("2026-03-15T10:00:00Z");
    expect(bornesPeriode("jour", m)).toEqual({ du: "2026-03-15", au: "2026-03-15" });
    expect(bornesPeriode("mois", m)).toEqual({ du: "2026-03-01", au: "2026-03-15" });
    expect(bornesPeriode("annee", m)).toEqual({ du: "2026-01-01", au: "2026-03-15" });
    expect(bornesPeriode("tout", m)).toEqual({ du: null, au: null });
  });
});
