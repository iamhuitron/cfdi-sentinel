import { describe, it, expect } from "vitest";
import { parseCfdiXml } from "@/lib/parser/cfdi-parser";
import { auditIndividualCfdi, auditBatchCfdis, RFC_REGEX } from "@/lib/audit/rules";
import { SAMPLE_CFDIS } from "@/lib/data/sample-cfdis";

describe("Motor de Reglas de Auditoría Fiscal", () => {
  it("debe validar RFCs con la expresión regular oficial del SAT", () => {
    expect(RFC_REGEX.test("HUID990715XX1")).toBe(true); // Persona física
    expect(RFC_REGEX.test("DIG080512AB3")).toBe(true);  // Persona moral
    expect(RFC_REGEX.test("RFC_INVALIDO_123")).toBe(false);
    expect(RFC_REGEX.test("123456789012")).toBe(false);
  });

  it("debe generar alerta crítica ante un proveedor EFO del Art. 69-B", () => {
    const sample = SAMPLE_CFDIS[3];
    const cfdi = parseCfdiXml(sample.xml, sample.fileName);
    const alerts = auditIndividualCfdi(cfdi);

    const efoAlert = alerts.find((a) => a.code === "SAT_69B_EFO");
    expect(efoAlert).toBeDefined();
    expect(efoAlert?.severity).toBe("critical");
    expect(efoAlert?.title).toContain("Definitivo");
  });

  it("debe detectar discrepancias aritméticas en el cálculo del Total", () => {
    const sample = SAMPLE_CFDIS[4]; // Factura con total intencionalmente alterado a $14,500
    const cfdi = parseCfdiXml(sample.xml, sample.fileName);
    const alerts = auditIndividualCfdi(cfdi);

    const arithAlert = alerts.find((a) => a.code === "ARITHMETIC_MISMATCH");
    expect(arithAlert).toBeDefined();
    expect(arithAlert?.severity).toBe("critical");
    expect(arithAlert?.description).toContain("Diferencia:");
  });

  it("debe detectar UUIDs duplicados en un lote", () => {
    const sample = SAMPLE_CFDIS[0];
    const cfdi1 = parseCfdiXml(sample.xml, "archivo1.xml");
    const cfdi2 = parseCfdiXml(sample.xml, "archivo2.xml"); // Mismo UUID

    const audited = auditBatchCfdis([cfdi1, cfdi2]);

    expect(audited[0].alertas.some((a) => a.code === "DUPLICATE_UUID")).toBe(true);
    expect(audited[1].alertas.some((a) => a.code === "DUPLICATE_UUID")).toBe(true);
  });

  it("debe detectar UUIDs duplicados sin importar mayúsculas o minúsculas", () => {
    const sample = SAMPLE_CFDIS[0];
    const base = parseCfdiXml(sample.xml, "mayus.xml");
    const lower = { ...base, id: "lower-copy", fileName: "minus.xml", uuid: ` ${base.uuid.toLowerCase()} ` };

    const audited = auditBatchCfdis([base, lower]);

    expect(audited[0].alertas.some((a) => a.code === "DUPLICATE_UUID")).toBe(true);
    expect(audited[1].alertas.some((a) => a.code === "DUPLICATE_UUID")).toBe(true);
  });

  it("debe aceptar RFCs genéricos de receptor y marcar RFCs de receptor inválidos", () => {
    const base = parseCfdiXml(SAMPLE_CFDIS[0].xml, "base.xml");
    const publicoGeneral = { ...base, receptor: { ...base.receptor, rfc: "XAXX010101000" } };
    const extranjero = { ...base, receptor: { ...base.receptor, rfc: "XEXX010101000" } };
    const invalido = { ...base, receptor: { ...base.receptor, rfc: "INVALIDO" } };

    expect(auditIndividualCfdi(publicoGeneral).some((a) => a.code === "RFC_INVALID_RECEPTOR")).toBe(false);
    expect(auditIndividualCfdi(extranjero).some((a) => a.code === "RFC_INVALID_RECEPTOR")).toBe(false);
    expect(auditIndividualCfdi(invalido).some((a) => a.code === "RFC_INVALID_RECEPTOR")).toBe(true);
  });

  it("debe detectar inconsistencias PUE/PPD con forma de pago según Anexo 20", () => {
    const base = parseCfdiXml(SAMPLE_CFDIS[0].xml, "base.xml");
    const pue99 = { ...base, metodoPago: "PUE", formaPago: "99" };
    const ppd03 = { ...base, metodoPago: "PPD", formaPago: "03" };

    expect(auditIndividualCfdi(pue99).some((a) => a.code === "PUE_FORMA_99")).toBe(true);
    expect(auditIndividualCfdi(ppd03).some((a) => a.code === "PPD_FORMA_NOT_99")).toBe(true);
  });

  it("debe alertar timbrado extemporáneo >72h e ignorar fechas inválidas", () => {
    const base = parseCfdiXml(SAMPLE_CFDIS[0].xml, "base.xml");
    const tarde = {
      ...base,
      fecha: "2026-09-01T10:00:00",
      fechaTimbrado: "2026-09-05T12:00:00",
    };
    const invalida = {
      ...base,
      fecha: "no-es-fecha",
      fechaTimbrado: "tampoco",
    };

    expect(auditIndividualCfdi(tarde).some((a) => a.code === "TIMBRADO_LATE")).toBe(true);
    expect(auditIndividualCfdi(invalida).some((a) => a.code === "TIMBRADO_LATE")).toBe(false);
  });

  it("debe omitir ARITHMETIC_MISMATCH en complementos de pago (tipo P)", () => {
    const base = parseCfdiXml(SAMPLE_CFDIS[0].xml, "pago.xml");
    const pago = { ...base, tipoDeComprobante: "P" as const, subtotal: 0, total: 100 };

    expect(auditIndividualCfdi(pago).some((a) => a.code === "ARITHMETIC_MISMATCH")).toBe(false);
  });
});
