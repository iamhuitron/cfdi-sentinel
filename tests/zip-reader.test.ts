import { describe, it, expect } from "vitest";
import JSZip from "jszip";
import { extractXmlsFromFile, processFileList } from "@/lib/parser/zip-reader";
import { SAMPLE_CFDIS } from "@/lib/data/sample-cfdis";

describe("ZIP & XML reader", () => {
  it("extrae XMLs validos de un ZIP ignorando __MACOSX y archivos no XML", async () => {
    const zip = new JSZip();
    zip.file("facturas/ingreso.xml", SAMPLE_CFDIS[0].xml);
    zip.file("__MACOSX/._ingreso.xml", "junk");
    zip.file("notas.txt", "ignorar");
    const blob = await zip.generateAsync({ type: "arraybuffer" });
    const file = new File([blob], "lote.zip", { type: "application/zip" });

    const extracted = await extractXmlsFromFile(file);
    expect(extracted).toHaveLength(1);
    expect(extracted[0].fileName).toBe("ingreso.xml");
  });

  it("retorna arreglo vacio para extensiones no soportadas y ZIP vacio", async () => {
    const txt = new File(["hola"], "readme.txt", { type: "text/plain" });
    expect(await extractXmlsFromFile(txt)).toEqual([]);

    const emptyZip = new JSZip();
    const blob = await emptyZip.generateAsync({ type: "arraybuffer" });
    const file = new File([blob], "vacio.zip", { type: "application/zip" });
    expect(await extractXmlsFromFile(file)).toEqual([]);
  });

  it("procesa mezcla de XML valido e invalido reportando errores sin abortar", async () => {
    const valid = new File([SAMPLE_CFDIS[0].xml], SAMPLE_CFDIS[0].fileName, { type: "text/xml" });
    const invalid = new File(["<not-a-cfdi/>"], "invalido.xml", { type: "text/xml" });
    const progress: Array<[number, number]> = [];

    const result = await processFileList([valid, invalid], (done, total) => progress.push([done, total]));
    expect(result.success).toHaveLength(1);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0].file).toBe("invalido.xml");
    expect(progress).toEqual([
      [1, 2],
      [2, 2],
    ]);
  });

  it("reporta archivos ZIP corruptos en errors en vez de descartarlos silenciosamente", async () => {
    const corrupt = new File(["not-a-zip"], "corrupto.zip", { type: "application/zip" });
    const result = await processFileList([corrupt]);
    expect(result.success).toHaveLength(0);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0].file).toBe("corrupto.zip");
  });
});
