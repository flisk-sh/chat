import {parsePhotoToPdfCommand} from '../../src/photo-to-pdf.js';
import {parseSplitPdfCommand} from '../../src/split-pdf.js';
import {parseReorderPdfCommand} from '../../src/reorder-pdf.js';

// What PdfToolsDialog opens with for these words, or null when they are for the AI. photos and pdfs: the attached files of each kind.
export function pdfJob(text, {photos = [], pdfs = []} = {}) {
  const words = String(text || '');
  if (parsePhotoToPdfCommand(words)) return photos.length || /\b(?:photos?|pictures?|images?|pics?|scans?)\b/i.test(words) ? {tool: 'photo', files: photos} : null;
  if (!pdfs.length && !/\bpdf\b/i.test(words)) return null;
  const files = pdfs.slice(0, 1);
  const split = parseSplitPdfCommand(words);
  if (split) return {tool: 'split', files, pages: split.start ? (split.start === split.end ? String(split.start) : `${split.start}-${split.end}`) : ''};
  const order = parseReorderPdfCommand(words);
  return order && {tool: 'order', files, drop: order.pages || [], order: order.order || []};
}
