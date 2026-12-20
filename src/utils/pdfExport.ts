import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';

export interface PdfExportOptions {
  fileName: string;
  orientation: 'landscape' | 'portrait';
  fitSinglePage?: boolean;
  avoidBreakSelector?: string;
}

export interface PdfBlockBound {
  top: number;
  bottom: number;
}

export interface PdfPageSlice {
  startY: number;
  heightPx: number;
}

/**
 * Computes vertical pixel slices for multi-page A4 PDF export so page boundaries
 * snap above any element matching `blockBoundsPx` whenever a break would otherwise cut mid-card.
 */
export function computeSmartPdfPageSlices(
  imgHeightPx: number,
  pageSliceHeightPx: number,
  blockBoundsPx: PdfBlockBound[]
): PdfPageSlice[] {
  if (imgHeightPx <= 0 || pageSliceHeightPx <= 0) return [];
  if (imgHeightPx <= pageSliceHeightPx) {
    return [{ startY: 0, heightPx: imgHeightPx }];
  }

  const sortedBlocks = [...blockBoundsPx]
    .filter((b) => Number.isFinite(b.top) && Number.isFinite(b.bottom) && b.bottom > b.top)
    .sort((a, b) => a.top - b.top);

  const slices: PdfPageSlice[] = [];
  let yOffsetPx = 0;

  while (yOffsetPx < imgHeightPx) {
    const remaining = imgHeightPx - yOffsetPx;
    if (remaining <= pageSliceHeightPx) {
      slices.push({ startY: yOffsetPx, heightPx: remaining });
      break;
    }

    const naiveEnd = yOffsetPx + pageSliceHeightPx;
    let smartEnd = naiveEnd;

    // Find any block straddling naiveEnd that fits on a single page cleanly
    for (const blk of sortedBlocks) {
      const blkHeight = blk.bottom - blk.top;
      if (
        blk.top > yOffsetPx + 24 &&
        blk.top < naiveEnd &&
        blk.bottom > naiveEnd &&
        blkHeight <= pageSliceHeightPx
      ) {
        smartEnd = Math.floor(blk.top) - 4;
        break;
      }
    }

    const currentSlicePx = Math.max(40, Math.min(pageSliceHeightPx, smartEnd - yOffsetPx));
    slices.push({ startY: yOffsetPx, heightPx: currentSlicePx });
    yOffsetPx += currentSlicePx;
  }

  return slices;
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

  // Capture block vertical coordinates relative to container before rasterization
  const containerRect = element.getBoundingClientRect();
  const rawDomBlocks: PdfBlockBound[] = options.avoidBreakSelector
    ? Array.from(element.querySelectorAll<HTMLElement>(options.avoidBreakSelector)).map((node) => {
        const r = node.getBoundingClientRect();
        return {
          top: Math.max(0, r.top - containerRect.top),
          bottom: Math.max(0, r.bottom - containerRect.top),
        };
      })
    : [];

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
      const scaleDomToImg = containerRect.height > 0 ? imgHeightPx / containerRect.height : 2;
      const scaledBlocks: PdfBlockBound[] = rawDomBlocks.map((b) => ({
        top: b.top * scaleDomToImg,
        bottom: b.bottom * scaleDomToImg,
      }));
      const slices = computeSmartPdfPageSlices(imgHeightPx, sliceHeightPx, scaledBlocks);

      slices.forEach((slice, pageIndex) => {
        const sliceCanvas = document.createElement('canvas');
        sliceCanvas.width = imgWidthPx;
        sliceCanvas.height = slice.heightPx;
        const ctx = sliceCanvas.getContext('2d');
        if (!ctx) return;
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, imgWidthPx, slice.heightPx);
        ctx.drawImage(
          img,
          0,
          slice.startY,
          imgWidthPx,
          slice.heightPx,
          0,
          0,
          imgWidthPx,
          slice.heightPx
        );
        const sliceDataUrl = sliceCanvas.toDataURL('image/png');
        const sliceHeightMm = slice.heightPx * mmPerPx;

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
      });
    }
  }

  const safeName = options.fileName.endsWith('.pdf')
    ? options.fileName
    : `${options.fileName}.pdf`;
  pdf.save(safeName);
  return safeName;
}

export interface MultiPagePdfSection {
  element: HTMLElement;
  fitSinglePage?: boolean;
  avoidBreakSelector?: string;
}

/**
 * Exports multiple DOM sections sequentially into a single clean A4 PDF deck.
 * Each section starts on its own page, preventing dashboard squishing or table clipping.
 */
export async function exportMultiPageElementsToA4Pdf(
  sections: MultiPagePdfSection[],
  options: { fileName: string; orientation: 'landscape' | 'portrait' }
): Promise<string> {
  if (sections.length === 0) {
    throw new Error('هیچ بخشی برای تولید PDF انتخاب نشده است.');
  }

  if (typeof document !== 'undefined' && 'fonts' in document) {
    try {
      await document.fonts.ready;
    } catch {
      // Ignore font readiness rejections
    }
  }

  const pdf = new jsPDF({
    orientation: options.orientation,
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidthMm = pdf.internal.pageSize.getWidth();
  const pageHeightMm = pdf.internal.pageSize.getHeight();
  const marginMm = 6;
  const usableWidthMm = pageWidthMm - marginMm * 2;
  const usableHeightMm = pageHeightMm - marginMm * 2;
  let hasWrittenPage = false;

  for (const section of sections) {
    const el = section.element;
    const containerRect = el.getBoundingClientRect();
    const rawDomBlocks: PdfBlockBound[] = section.avoidBreakSelector
      ? Array.from(el.querySelectorAll<HTMLElement>(section.avoidBreakSelector)).map((node) => {
          const r = node.getBoundingClientRect();
          return {
            top: Math.max(0, r.top - containerRect.top),
            bottom: Math.max(0, r.bottom - containerRect.top),
          };
        })
      : [];

    const dataUrl = await toPng(el, {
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

    const addNewPageIfNeeded = () => {
      if (hasWrittenPage) {
        pdf.addPage('a4', options.orientation);
      }
      hasWrittenPage = true;
    };

    if (section.fitSinglePage) {
      addNewPageIfNeeded();
      const scale = Math.min(usableWidthMm / imgWidthPx, usableHeightMm / imgHeightPx);
      const drawW = imgWidthPx * scale;
      const drawH = imgHeightPx * scale;
      const offsetX = marginMm + (usableWidthMm - drawW) / 2;
      const offsetY = marginMm + (usableHeightMm - drawH) / 2;
      pdf.addImage(dataUrl, 'PNG', offsetX, offsetY, drawW, drawH, undefined, 'FAST');
    } else {
      const mmPerPx = usableWidthMm / imgWidthPx;
      const totalHeightMm = imgHeightPx * mmPerPx;
      if (totalHeightMm <= usableHeightMm) {
        addNewPageIfNeeded();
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
        const scaleDomToImg = containerRect.height > 0 ? imgHeightPx / containerRect.height : 2;
        const scaledBlocks: PdfBlockBound[] = rawDomBlocks.map((b) => ({
          top: b.top * scaleDomToImg,
          bottom: b.bottom * scaleDomToImg,
        }));
        const slices = computeSmartPdfPageSlices(imgHeightPx, sliceHeightPx, scaledBlocks);

        for (const slice of slices) {
          addNewPageIfNeeded();
          const sliceCanvas = document.createElement('canvas');
          sliceCanvas.width = imgWidthPx;
          sliceCanvas.height = slice.heightPx;
          const ctx = sliceCanvas.getContext('2d');
          if (!ctx) continue;
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, imgWidthPx, slice.heightPx);
          ctx.drawImage(
            img,
            0,
            slice.startY,
            imgWidthPx,
            slice.heightPx,
            0,
            0,
            imgWidthPx,
            slice.heightPx
          );
          const sliceDataUrl = sliceCanvas.toDataURL('image/png');
          const sliceHeightMm = slice.heightPx * mmPerPx;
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
        }
      }
    }
  }

  const safeName = options.fileName.endsWith('.pdf')
    ? options.fileName
    : `${options.fileName}.pdf`;
  pdf.save(safeName);
  return safeName;
}

