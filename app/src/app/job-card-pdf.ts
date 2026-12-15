import type { jsPDF } from 'jspdf';
import type { UserOptions } from 'jspdf-autotable';
import { JobCardValue, PartValue, READING_FIELDS, ReadingValue, Signatures } from './job-card.model';

const LEFT = 15;
const COLUMNS = [LEFT, 85, 150];
const RIGHT = 195;
const PAGE_TOP = 20;
const PAGE_BOTTOM = 280;
const LINE_HEIGHT = 5;
const SIGNATURE_WIDTH = 80;
const SIGNATURE_HEIGHT = 30;

const DARK: [number, number, number] = [51, 51, 51];
const LIGHT: [number, number, number] = [230, 230, 230];

/** Characters the PDF's built-in Helvetica can print; anything else comes out garbled. */
const HELVETICA_TEXT = /^[\x00-\xFF–—‘’“”•…€™]*$/;

const ARABIC_TEXT = /[\u0600-\u06FF]/;

/**
 * Picks the font for what the user typed. Text such as "Ω" or Arabic needs an embedded
 * font, which is only downloaded when a card actually contains it.
 */
async function chooseFont(doc: jsPDF, card: JobCardValue): Promise<string> {
  if (HELVETICA_TEXT.test(JSON.stringify(card))) return 'helvetica';

  const response = await fetch(new URL('fonts/DejaVuSans.ttf', document.baseURI));
  if (!response.ok) throw new Error(`Loading the PDF font failed: ${response.status}`);

  const bytes = new Uint8Array(await response.arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  doc.addFileToVFS('DejaVuSans.ttf', btoa(binary));
  doc.addFont('DejaVuSans.ttf', 'DejaVuSans', 'normal');
  return 'DejaVuSans';
}

/** Builds the job card PDF and downloads it. */
export async function downloadJobCardPdf(
  card: JobCardValue,
  signatures: Signatures
): Promise<void> {
  const [{ jsPDF }, { autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable')
  ]);
  const doc = new jsPDF('p', 'mm', 'a4');
  const font = await chooseFont(doc, card);

  const useBodyFont = (): void => {
    doc.setFont(font, 'normal');
    doc.setFontSize(11);
    doc.setTextColor(0, 0, 0);
  };

  const ensureSpace = (y: number, needed = 0): number => {
    if (y + needed <= PAGE_BOTTOM) return y;
    doc.addPage();
    return PAGE_TOP;
  };

  // Writes a dark title bar, as on the form, and returns where its content starts.
  const writeSection = (title: string, y: number): number => {
    y = ensureSpace(y, 25);
    doc.setFillColor(...DARK);
    doc.rect(LEFT, y, RIGHT - LEFT, 7, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(255, 255, 255);
    doc.text(title, LEFT + 3, y + 4.9);
    useBodyFont();
    return y + 7;
  };

  // Writes cells side by side, each wrapped within its own column.
  const writeRow = (cells: [label: string, value: string][], y: number): number => {
    const wrapped = cells.map(([label, value], i) => {
      const end = cells.length === 1 ? RIGHT : (COLUMNS[i + 1] ?? RIGHT);
      return doc.splitTextToSize(`${label}: ${value || ''}`, end - COLUMNS[i] - 3) as string[];
    });
    const height = (Math.max(...wrapped.map((lines) => lines.length)) - 1) * LINE_HEIGHT;
    y = ensureSpace(y, height);
    wrapped.forEach((lines, i) =>
      lines.forEach((line, n) => doc.text(line, COLUMNS[i], y + n * LINE_HEIGHT))
    );
    return y + height + 8;
  };

  // Writes a grid table (long cells and tables continue on the next page); returns its bottom.
  const writeTable = (options: UserOptions, y: number): number => {
    let arabicLines: string[] = [];
    autoTable(doc, {
      startY: y,
      margin: { left: LEFT, right: 210 - RIGHT, top: PAGE_TOP, bottom: 297 - PAGE_BOTTOM },
      theme: 'grid',
      styles: { font, textColor: 20 },
      headStyles: { font: 'helvetica', fontStyle: 'bold', fillColor: LIGHT, textColor: 20 },
      // jsPDF reverses Arabic when given a whole cell at once, so take such text out of the
      // cell and draw it line by line once the cell's background has been painted.
      willDrawCell: ({ cell }) => {
        const hasArabic = cell.text.some((line) => ARABIC_TEXT.test(line));
        arabicLines = hasArabic ? cell.text : [];
        if (hasArabic) cell.text = [];
      },
      didDrawCell: ({ cell }) => {
        const { x, y: top } = cell.getTextPos();
        const size = cell.styles.fontSize / doc.internal.scaleFactor;
        arabicLines.forEach((line, i) => doc.text(line, x, top + size * (0.85 + i * 1.15)));
      },
      ...options
    });
    useBodyFont();
    return (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
  };

  const writeParts = (title: string, parts: PartValue[], y: number): number =>
    writeTable(
      {
        head: [[title, 'Unit', 'Quantity']],
        body: parts.length
          ? parts.map((p) => [p.description, p.unit, p.quantity ?? ''])
          : [['None', '', '']],
        columnStyles: { 1: { cellWidth: 30 }, 2: { cellWidth: 30 } }
      },
      y
    );

  const writeReadings = (readings: ReadingValue[], y: number): number => {
    if (!readings.length) return writeTable({ body: [['None']] }, y);
    return writeTable(
      {
        head: [
          [
            { content: 'Panel', rowSpan: 2 },
            { content: 'Reference', rowSpan: 2 },
            { content: 'Voltage (V)', colSpan: 7, styles: { halign: 'center' } },
            { content: 'Current (A)', colSpan: 4, styles: { halign: 'center' } },
            // Spelled out because the heading font has no ohm sign.
            { content: 'IR\n(Mohm)', rowSpan: 2 },
            { content: 'Earth\n(ohm)', rowSpan: 2 }
          ],
          READING_FIELDS.filter(({ unit }) => unit === 'V' || unit === 'A').map((f) => f.label)
        ],
        body: readings.map((r) => [
          r.panel,
          r.reference,
          ...READING_FIELDS.map((field) => r[field.key] ?? '')
        ]),
        styles: { font, textColor: 20, fontSize: 8, cellPadding: 1.2 },
        columnStyles: { 0: { cellWidth: 12 }, 13: { cellWidth: 14 }, 14: { cellWidth: 13 } }
      },
      y
    );
  };

  const writeSignature = (
    title: string,
    image: string | null,
    nameLabel: string,
    name: string,
    x: number,
    y: number
  ): void => {
    doc.text(`${title}:`, x, y);
    if (image) {
      // Fit inside the box without stretching the signature.
      const { width, height } = doc.getImageProperties(image);
      const scale = Math.min(SIGNATURE_WIDTH / width, SIGNATURE_HEIGHT / height);
      doc.addImage(image, 'PNG', x, y + 4, width * scale, height * scale);
    }
    const lines = doc.splitTextToSize(`${nameLabel}: ${name || ''}`, SIGNATURE_WIDTH);
    doc.text(lines, x, y + SIGNATURE_HEIGHT + 10);
  };

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('PPM Job Card', LEFT, 18);

  let y = writeSection('JOB INFORMATION', 23) + 7;
  y = writeRow([['Task ID', card.taskId], ['Date', card.date], ['Time', card.time]], y);
  y = writeRow([['Client', card.client], ['Location', card.location], ['Area', card.area]], y);
  y = writeRow(
    [
      ['Reported by', card.reportedBy],
      ['Discipline', card.discipline],
      ['Service Type', card.serviceType]
    ],
    y
  );
  y = writeRow([['Asset Details', card.assetDetails]], y);

  y = writeSection('WORK EXECUTION', y);
  y = writeTable(
    {
      body: [
        ['Action Taken', card.actionTaken],
        ['Start Time', card.startTime],
        ['End Time', card.endTime],
        ['Further Action Required', card.furtherAction]
      ],
      columnStyles: {
        0: { cellWidth: 45, font: 'helvetica', fontStyle: 'bold', fillColor: LIGHT }
      }
    },
    y
  );

  y = writeSection('SPARE PARTS', y + 6);
  y = writeParts('FOC Parts / Consumables', card.focParts, y);
  y = writeParts('Chargeable Parts', card.chargeableParts, y + 4);

  y = writeSection('READINGS', y + 6);
  y = writeReadings(card.readings, y);

  y = ensureSpace(y + 10, SIGNATURE_HEIGHT + 20);
  writeSignature(
    'Technician Signature', signatures.technician, 'Reported by', card.reportedBy, LEFT, y
  );
  writeSignature(
    'Supervisor Signature', signatures.supervisor, 'Supervised by', card.supervisedBy, 110, y
  );

  doc.save(`PPM-JobCard-${card.taskId || 'Draft'}.pdf`);
}
