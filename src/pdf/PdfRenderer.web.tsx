import type { RenderJob, RenderResult } from './PdfRenderer';

export function PdfRendererHost() {
  return null;
}

export function renderPdfPage(_job: RenderJob): Promise<RenderResult> {
  return Promise.reject(new Error('Use the phone app to import PDF maps.'));
}
