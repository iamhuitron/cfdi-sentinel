import { describe, it, expect } from "vitest";
import { parseCfdiXml } from "@/lib/parser/cfdi-parser";
import { auditBatchCfdis } from "@/lib/audit/rules";
import { calculateFiscalSummary, generateDiotSummary } from "@/lib/audit/tax-calculator";
import { SAMPLE_CFDIS } from "@/lib/data/sample-cfdis";

describe("Calculadora y Conciliador Fiscal", () => {
  const parsed = SAMPLE_CFDIS.map((s) => parseCfdiXml(s.xml, s.fileName));
  const batch = auditBatchCfdis(parsed);

  it("debe calcular el resumen fiscal consolidado identificando ingresos y gastos", () => {
    // HUID990715XX1 es el RFC del contribuyente en las muestras
    const summary = calculateFiscalSummary(batch, "HUID990715XX1");

    expect(summary.totalComprobantes).toBe(6);
    expect(summary.totalIngresos).toBeGreaterThan(0);
    expect(summary.totalGastos).toBeGreaterThan(0);
    expect(summary.ivaTrasladadoTotal).toBeGreaterThan(0);
    expect(summary.ivaAcreditableTotal).toBeGreaterThan(0);
    expect(summary.efosDetectados).toBe(1);
    expect(summary.discrepanciasDetectadas).toBe(1);
  });

  it("debe agrupar los gastos de proveedores en formato de cédula DIOT", () => {
    const diot = generateDiotSummary(batch, "HUID990715XX1");

    expect(diot.length).toBeGreaterThan(0);
    // Debe incluir el proveedor de nube
    const cloudProvider = diot.find((p) => p.rfc === "CLO160101XYZ");
    expect(cloudProvider).toBeDefined();
    expect(cloudProvider?.totalCompras).toBe(4872);
    expect(cloudProvider?.iva16).toBe(672);
  });

  it("descuenta notas de credito recibidas y aproxima base IVA 8% faltante en DIOT", () => {
    const base = {
      ...batch[0],
      tipoDeComprobante: "I" as const,
      emisor: { ...batch[0].emisor, rfc: "PROV010101AAA", nombre: "Proveedor" },
      receptor: { ...batch[0].receptor, rfc: "HUID990715XX1", nombre: "Empresa" },
      subtotal: 1000,
      descuento: 0,
      total: 1080,
      conceptos: [],
      impuestos: {
        ...batch[0].impuestos,
        totalImpuestosTrasladados: 80,
        totalImpuestosRetenidos: 0,
        iva16: 0,
        iva8: 80,
        iva0: 0,
        ivaExento: 0,
        retencionIsr: 0,
        retencionIva: 0,
        ieps: 0,
      },
      alertas: [],
      esEfo: false,
      efoDetalle: undefined,
    };
    const creditNote = {
      ...base,
      id: "nc-1",
      uuid: "NC-1",
      tipoDeComprobante: "E" as const,
      subtotal: 200,
      total: 216,
      impuestos: { ...base.impuestos, totalImpuestosTrasladados: 16, iva8: 16 },
    };

    const summary = calculateFiscalSummary([base, creditNote], "HUID990715XX1");
    expect(summary.totalGastos).toBe(864);
    expect(summary.ivaAcreditableTotal).toBe(64);
    expect(summary.totalNotasCredito).toBe(216);

    const diot = generateDiotSummary([base, creditNote], "HUID990715XX1");
    expect(diot[0].base8).toBe(800);
    expect(diot[0].iva8).toBe(64);
  });
});
