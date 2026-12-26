import { describe, it, expect, vi, beforeEach } from "vitest";
import type * as XlsxModule from "xlsx";
import { parseCfdiXml } from "@/lib/parser/cfdi-parser";
import { SAMPLE_CFDIS } from "@/lib/data/sample-cfdis";
import { calculateFiscalSummary, generateDiotSummary } from "@/lib/audit/tax-calculator";

const captured: { wb: XlsxModule.WorkBook | null; fileName: string } = { wb: null, fileName: "" };

vi.mock("xlsx", async () => {
  const actual = await vi.importActual<typeof XlsxModule>("xlsx");
  return {
    ...actual,
    writeFile: vi.fn((wb: XlsxModule.WorkBook, fileName: string) => {
      captured.wb = wb;
      captured.fileName = fileName;
    }),
  };
});

import { exportFiscalAuditToExcel } from "@/lib/export/excel-exporter";

describe("CFDI Excel exporter", () => {
  beforeEach(() => {
    captured.wb = null;
    captured.fileName = "";
  });

  it("crea las 4 hojas esperadas y sanitiza formulas en celdas de texto", () => {
    const cfdi = parseCfdiXml(SAMPLE_CFDIS[0].xml, SAMPLE_CFDIS[0].fileName);
    cfdi.emisor.nombre = "=SUM(A1:A2)";
    cfdi.receptor.nombre = "+CMD|' /C calc'!A0";
    cfdi.alertas = [
      {
        id: "alert-1",
        code: "TEST",
        severity: "critical",
        title: "@HYPERLINK(\"http://evil\")",
        description: "-1+2",
        impact: "=100",
      },
    ];

    const summary = calculateFiscalSummary([cfdi], cfdi.receptor.rfc);
    const diot = generateDiotSummary([cfdi], cfdi.receptor.rfc);
    exportFiscalAuditToExcel([cfdi], summary, diot, "reporte.xlsx");

    expect(captured.fileName).toBe("reporte.xlsx");
    expect(captured.wb?.SheetNames).toEqual([
      "Resumen Ejecutivo",
      "Cédula Facturas",
      "Cédula DIOT",
      "Alertas y Riesgos",
    ]);

    const facturasSheet = captured.wb!.Sheets["Cédula Facturas"];
    expect(facturasSheet["G2"].v).toBe("'=SUM(A1:A2)");
    expect(facturasSheet["J2"].v).toBe("'+CMD|' /C calc'!A0");

    const alertasSheet = captured.wb!.Sheets["Alertas y Riesgos"];
    expect(alertasSheet["C2"].v).toBe("'@HYPERLINK(\"http://evil\")");
    expect(alertasSheet["D2"].v).toBe("'-1+2");
    expect(alertasSheet["E2"].v).toBe("'=100");
  });
});
