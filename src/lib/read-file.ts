import { strFromU8, unzipSync } from "fflate";
import { extractText, getDocumentProxy } from "unpdf";
import { decodeEntities } from "@/lib/text";

const MAX_DOCX_XML_BYTES = 20_000_000;

export async function pdfText(bytes: Uint8Array): Promise<string> {
  const pdf = await getDocumentProxy(bytes);
  const { text } = await extractText(pdf, { mergePages: false });
  return text.join("\n\n");
}

/** A Word file is a zip whose text sits in word/document.xml. */
export function docxText(bytes: Uint8Array): string {
  const files = unzipSync(bytes, {
    // Skips pictures, and refuses a small zip that unpacks into something huge.
    filter: (file) => file.name === "word/document.xml" && file.originalSize <= MAX_DOCX_XML_BYTES,
  });
  const xml = files["word/document.xml"];
  if (!xml) throw new Error("Not a readable Word file");
  return decodeEntities(
    strFromU8(xml)
      // Text that was deleted while tracking changes is still in the file.
      .replace(/<w:del\b(?:[^>]*[^/])?>[\s\S]*?<\/w:del>/g, "")
      .replace(/<w:tab\b[^>]*\/>/g, "\t")
      .replace(/<w:br\b[^>]*\/>|<\/w:p>/g, "\n")
      .replace(/<\/w:tc>/g, "\t")
      .replace(/<[^>]+>/g, ""),
  )
    .replace(/[^\S\n]*\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

/** What an uploaded file is, going by its name. Browsers often leave the type out. */
export function uploadType(name: string): string | null {
  switch (/\.([a-z0-9]+)$/i.exec(name)?.[1].toLowerCase()) {
    case "pdf":
      return "application/pdf";
    case "docx":
      return DOCX;
    case "txt":
      return "text/plain";
    case "md":
      return "text/markdown";
    case "csv":
      return "text/csv";
    default:
      return null;
  }
}

export async function readFileText(type: string, bytes: Uint8Array): Promise<string> {
  if (type === "application/pdf") return pdfText(bytes);
  if (type === DOCX) return docxText(bytes);
  return new TextDecoder().decode(bytes);
}
