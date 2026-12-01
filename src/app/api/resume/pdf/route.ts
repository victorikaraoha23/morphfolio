import PDFDocument from "pdfkit";
import { NextResponse } from "next/server";

import { getLocale } from "@/lib/i18n";
import { resumeContent, resumeIdentity } from "@/lib/portfolio/resume";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function addParagraph(doc: PDFKit.PDFDocument, text: string, options: { size?: number; color?: string; gap?: number } = {}) {
  const size = options.size ?? 9;
  doc.font("Helvetica").fontSize(size).fillColor(options.color ?? "#343434");
  doc.text(text, { width: doc.page.width - 116, lineGap: 3 });
  doc.moveDown(options.gap ?? 0.45);
}

function addSection(doc: PDFKit.PDFDocument, title: string) {
  if (doc.y > 700) doc.addPage();
  doc.moveDown(0.25);
  doc.font("Helvetica-Bold").fontSize(11).fillColor("#C20E66").text(title.toUpperCase(), { characterSpacing: 0.7 });
  doc.moveTo(58, doc.y + 4).lineTo(doc.page.width - 58, doc.y + 4).strokeColor("#E7E2DC").lineWidth(0.6).stroke();
  doc.moveDown(0.7);
}

export async function GET() {
  const locale = await getLocale();
  const content = resumeContent[locale];
  const doc = new PDFDocument({ size: "A4", margins: { top: 48, bottom: 48, left: 58, right: 58 }, info: {
    Title: `CV - ${resumeIdentity.name}`,
    Author: resumeIdentity.name,
    Subject: content.headline
  } });

  const chunks: Buffer[] = [];
  const pdf = new Promise<Buffer>((resolve, reject) => {
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });

  doc.font("Helvetica-Bold").fontSize(23).fillColor("#161614").text(resumeIdentity.name);
  doc.moveDown(0.25);
  doc.font("Helvetica-Bold").fontSize(9).fillColor("#C20E66").text(content.headline.toUpperCase(), { characterSpacing: 0.5 });
  doc.moveDown(0.55);
  const profileLinks = resumeIdentity.links.map((link) => `${link.label}: ${link.href}`).join("  |  ");
  addParagraph(doc, `${resumeIdentity.location}  |  Victorikaraoha23@gmail.com  |  ${profileLinks}`, { size: 7.5, color: "#555555", gap: 0.5 });
  addParagraph(doc, content.disclaimer, { size: 8, color: "#666666", gap: 0.3 });

  addSection(doc, locale === "fr" ? "Profil" : locale === "es" ? "Perfil" : "Profile");
  addParagraph(doc, content.summary);

  addSection(doc, content.sections.education);
  addParagraph(doc, `${content.education.qualification} — ${content.education.institution} — ${content.education.expectedGraduation}`);

  addSection(doc, content.sections.skills);
  for (const skill of content.skills) {
    doc.font("Helvetica-Bold").fontSize(9).fillColor("#222222").text(skill.category, { continued: true });
    doc.font("Helvetica").fontSize(9).fillColor("#343434").text(`  ${skill.items}`, { width: doc.page.width - 116, lineGap: 2 });
    doc.moveDown(0.35);
  }

  addSection(doc, content.sections.projects);
  for (const project of content.projects) {
    if (doc.y > 690) doc.addPage();
    doc.font("Helvetica-Bold").fontSize(10).fillColor("#161614").text(project.name, { continued: true });
    doc.font("Helvetica").fontSize(8).fillColor("#C20E66").text(`  |  ${project.status}`);
    if (project.href) addParagraph(doc, project.href, { size: 7.5, color: "#555555", gap: 0.2 });
    for (const bullet of project.bullets) {
      doc.font("Helvetica").fontSize(8.5).fillColor("#343434").text(`•  ${bullet}`, { width: doc.page.width - 125, lineGap: 2, indent: 5 });
      doc.moveDown(0.2);
    }
    doc.moveDown(0.35);
  }

  addSection(doc, content.sections.additional);
  for (const item of content.additionalWork) addParagraph(doc, `•  ${item}`, { size: 8.5, gap: 0.2 });

  addSection(doc, content.sections.strengths);
  addParagraph(doc, content.strengths.join("  •  "), { size: 8.5 });

  doc.end();
  const buffer = await pdf;
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="Victor-Ikaraoha-CV-${locale}.pdf"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff"
    }
  });
}
