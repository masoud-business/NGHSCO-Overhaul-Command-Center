import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';

export interface PdfExportOptions {
  fileName: string;
  orientation: 'landscape' | 'portrait';
  fitSinglePage?: boolean;
}

function loadImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('تصویر صفحه برای تولید PDF بارگذاری نشد.'));
    img.src = dataUrl;
  });
}

/**
 * Renders any DOM report/dashboard element into a crisp, high-DPI binary PDF file
 * and triggers a direct browser download (works reliably inside sandboxed iframes
 * where window.print() is blocked or ignored).
 */
export async function exportElementToA4Pdf(
  element: HTMLElement,
  options: PdfExportOptions
): Promise<string> {
  if (typeof document !== 'undefined' && 'fonts' in document) {
    try {
      await document.fonts.ready;
    } catch {
      // Ignore font readiness rejections
    }
  }

  const dataUrl = await toPng(element, {
    cacheBust: true,
    pixelRatio: 2,
    backgroundColor: '#FFFFFF',
    skipFonts: false,
    filter: (node) => {
      if (node instanceof HTMLElement && node.classList.contains('no-pdf')) {
        return false;
      }
      return true;
    },
  });

  const img = await loadImage(dataUrl);
  const imgWidthPx = img.naturalWidth || img.width;
  const imgHeightPx = img.naturalHeight || img.height;

  const pdf = new jsPDF({
    orientation: options.orientation,
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidthMm = pdf.internal.pageSize.getWidth();
  const pageHeightMm = pdf.internal.pageSize.getHeight();
  const marginMm = 7;
  const usableWidthMm = pageWidthMm - marginMm * 2;
  const usableHeightMm = pageHeightMm - marginMm * 2;

  const fitSingle = options.fitSinglePage ?? options.orientation === 'landscape';

  if (fitSingle) {
    const scaleX = usableWidthMm / imgWidthPx;
    const scaleY = usableHeightMm / imgHeightPx;
    const scale = Math.min(scaleX, scaleY);
    const drawW = imgWidthPx * scale;
    const drawH = imgHeightPx * scale;
    const offsetX = marginMm + (usableWidthMm - drawW) / 2;
    const offsetY = marginMm + (usableHeightMm - drawH) / 2;
    pdf.addImage(dataUrl, 'PNG', offsetX, offsetY, drawW, drawH, undefined, 'FAST');
  } else {
    // Multi-page vertical slicing on an offscreen canvas so pages never clip awkwardly
    const mmPerPx = usableWidthMm / imgWidthPx;
    const totalHeightMm = imgHeightPx * mmPerPx;

    if (totalHeightMm <= usableHeightMm) {
      pdf.addImage(
        dataUrl,
        'PNG',
        marginMm,
        marginMm,
        usableWidthMm,
        totalHeightMm,
        undefined,
        'FAST'
      );
    } else {
      const sliceHeightPx = Math.floor(usableHeightMm / mmPerPx);
      let yOffsetPx = 0;
      let pageIndex = 0;

      while (yOffsetPx < imgHeightPx) {
        const currentSlicePx = Math.min(sliceHeightPx, imgHeightPx - yOffsetPx);
        const sliceCanvas = document.createElement('canvas');
        sliceCanvas.width = imgWidthPx;
        sliceCanvas.height = currentSlicePx;
        const ctx = sliceCanvas.getContext('2d');
        if (!ctx) break;
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, imgWidthPx, currentSlicePx);
        ctx.drawImage(
          img,
          0,
          yOffsetPx,
          imgWidthPx,
          currentSlicePx,
          0,
          0,
          imgWidthPx,
          currentSlicePx
        );
        const sliceDataUrl = sliceCanvas.toDataURL('image/png');
        const sliceHeightMm = currentSlicePx * mmPerPx;

        if (pageIndex > 0) {
          pdf.addPage('a4', options.orientation);
        }
        pdf.addImage(
          sliceDataUrl,
          'PNG',
          marginMm,
          marginMm,
          usableWidthMm,
          sliceHeightMm,
          undefined,
          'FAST'
        );

        yOffsetPx += currentSlicePx;
        pageIndex += 1;
      }
    }
  }

  const safeName = options.fileName.endsWith('.pdf')
    ? options.fileName
    : `${options.fileName}.pdf`;
  pdf.save(safeName);
  return safeName;
}
