import { describe, it, expect } from "vitest";
import { checkEfoRfc, getAllEfos, isRiskSituation } from "@/lib/audit/efo-checker";

describe("EFO Art. 69-B checker", () => {
  it("detecta un RFC en la lista negra ignorando espacios y mayusculas", () => {
    const record = checkEfoRfc("  goc9303256a2  ");
    expect(record).not.toBeNull();
    expect(record?.rfc).toBe("GOC9303256A2");
    expect(record?.situacion).toBe("Definitivo");
  });

  it("retorna null para RFC limpio o vacio", () => {
    expect(checkEfoRfc("AAA010101AAA")).toBeNull();
    expect(checkEfoRfc("")).toBeNull();
  });

  it("expone registros de la lista y clasifica riesgo fiscal", () => {
    expect(getAllEfos().length).toBeGreaterThan(0);
    expect(isRiskSituation("Definitivo")).toBe(true);
    expect(isRiskSituation("Presunto")).toBe(true);
    expect(isRiskSituation("Desvirtuado")).toBe(false);
    expect(isRiskSituation("Sentencia Favorable")).toBe(false);
  });
});
