/**
 * Client-side PDF (.pdf) and Word (.docx) downloads for the generated
 * cover letter and tailored resume. The libraries are imported
 * dynamically so they only load when the student actually downloads.
 *
 * Both formats share one line parser: the generated text is plain
 * text with ALL-CAPS section headers (SUMMARY, SKILLS, EDUCATION,
 * EXPERIENCE) and a contact header, so headings render bold in both
 * formats while the wording stays byte-identical to the .txt version.
 */

type LineStyle = "name" | "contact" | "heading" | "body";

export type ParsedLine = { text: string; style: LineStyle };

const SECTION_HEADERS = new Set([
  "SUMMARY",
  "SKILLS",
  "EDUCATION",
  "EXPERIENCE",
  "PROJECTS",
  "CERTIFICATIONS",
]);

export function parseDocumentLines(text: string): ParsedLine[] {
  const lines = text.split(/\r?\n/);
  const out: ParsedLine[] = [];
  lines.forEach((raw, i) => {
    const text = raw.trim();
    if (!text) return;
    if (i === 0) {
      out.push({ text, style: "name" });
    } else if (i === 1 && /@|linkedin|\b[A-Z]{2}\b/.test(text)) {
      out.push({ text, style: "contact" });
    } else if (
      SECTION_HEADERS.has(text.replace(/:$/, "").toUpperCase()) &&
      text.length <= 24
    ) {
      out.push({ text: text.replace(/:$/, ""), style: "heading" });
    } else {
      out.push({ text, style: "body" });
    }
  });
  return out;
}

export async function buildPdfBlob(text: string): Promise<Blob> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "pt", format: "letter" });
  const margin = 54;
  const width = doc.internal.pageSize.getWidth() - margin * 2;
  let y = margin;

  const ensureSpace = (needed: number) => {
    if (y + needed > doc.internal.pageSize.getHeight() - margin) {
      doc.addPage();
      y = margin;
    }
  };

  for (const line of parseDocumentLines(text)) {
    if (line.style === "name") {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(16);
      ensureSpace(22);
      doc.text(line.text, margin, y);
      y += 22;
    } else if (line.style === "contact") {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor(90);
      ensureSpace(14);
      doc.text(line.text, margin, y);
      doc.setTextColor(0);
      y += 18;
    } else if (line.style === "heading") {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      ensureSpace(26);
      y += 10;
      doc.text(line.text.toUpperCase(), margin, y);
      y += 14;
    } else {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10.5);
      const wrapped = doc.splitTextToSize(line.text, width);
      ensureSpace(wrapped.length * 14 + 4);
      doc.text(wrapped, margin, y);
      y += wrapped.length * 14 + 4;
    }
  }

  return new Blob([doc.output("arraybuffer")], { type: "application/pdf" });
}

export async function buildDocxBlob(text: string): Promise<Blob> {
  const { Document, Packer, Paragraph, TextRun, HeadingLevel } =
    await import("docx");

  const children = parseDocumentLines(text).map((line) => {
    if (line.style === "name") {
      return new Paragraph({
        heading: HeadingLevel.TITLE,
        children: [new TextRun({ text: line.text, bold: true, size: 32 })],
        spacing: { after: 60 },
      });
    }
    if (line.style === "contact") {
      return new Paragraph({
        children: [new TextRun({ text: line.text, size: 18, color: "595959" })],
        spacing: { after: 200 },
      });
    }
    if (line.style === "heading") {
      return new Paragraph({
        heading: HeadingLevel.HEADING_1,
        children: [
          new TextRun({ text: line.text.toUpperCase(), bold: true, size: 22 }),
        ],
        spacing: { before: 200, after: 60 },
      });
    }
    return new Paragraph({
      children: [new TextRun({ text: line.text, size: 21 })],
      spacing: { after: 80 },
    });
  });

  const doc = new Document({
    sections: [{ children }],
  });
  return Packer.toBlob(doc);
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
