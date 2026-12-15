export interface PartValue {
  description: string | null;
  unit: string | null;
  quantity: number | string | null;
}

export interface JobCardValue {
  taskId: string;
  date: string;
  time: string;
  reportedBy: string;
  client: string;
  location: string;
  area: string;
  discipline: string;
  serviceType: string;
  assetDetails: string;
  actionTaken: string;
  startTime: string;
  endTime: string;
  furtherAction: string;
  supervisedBy: string;
  focParts: PartValue[];
  chargeableParts: PartValue[];
}

export interface Signatures {
  technician: string | null;
  supervisor: string | null;
}

const LEFT = 15;
const COLUMNS = [LEFT, 85, 150];
const RIGHT = 195;
const PAGE_TOP = 20;
const PAGE_BOTTOM = 280;
const LINE_HEIGHT = 5;
const SIGNATURE_WIDTH = 80;
const SIGNATURE_HEIGHT = 30;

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

  const ensureSpace = (y: number, needed = 0): number => {
    if (y + needed <= PAGE_BOTTOM) return y;
    doc.addPage();
    return PAGE_TOP;
  };

  // Writes wrapped text, continuing on a new page when the current one is full.
  const writeLines = (text: string, y: number): number => {
    for (const line of doc.splitTextToSize(text || '', RIGHT - LEFT) as string[]) {
      y = ensureSpace(y);
      doc.text(line, LEFT, y);
      y += LINE_HEIGHT;
    }
    return y;
  };

  // Writes cells side by side, each wrapped within its own column.
  const writeRow = (cells: [label: string, value: string][], y: number): number => {
    const wrapped = cells.map(([label, value], i) => {
      const width = (COLUMNS[i + 1] ?? RIGHT) - COLUMNS[i] - 3;
      return doc.splitTextToSize(`${label}: ${value || ''}`, width) as string[];
    });
    const height = (Math.max(...wrapped.map((lines) => lines.length)) - 1) * LINE_HEIGHT;
    y = ensureSpace(y, height);
    wrapped.forEach((lines, i) =>
      lines.forEach((line, n) => doc.text(line, COLUMNS[i], y + n * LINE_HEIGHT))
    );
    return y + height + 10;
  };

  const writeParts = (title: string, parts: PartValue[], y: number): number => {
    autoTable(doc, {
      startY: y,
      head: [[title, 'Unit', 'Quantity']],
      body: parts.length
        ? parts.map((p) => [p.description || '', p.unit || '', p.quantity ?? ''])
        : [['None', '', '']],
      theme: 'grid',
      headStyles: { fillColor: [51, 51, 51] }
    });
    return (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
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

  doc.setFontSize(18);
  doc.setFont('helvetica', 'bold');
  doc.text('PPM Job Card', LEFT, 20);
  doc.setLineWidth(0.5);
  doc.line(LEFT, 23, RIGHT, 23);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'normal');

  let y = writeRow([['Task ID', card.taskId], ['Date', card.date], ['Time', card.time]], 34);
  y = writeRow([['Client', card.client], ['Location', card.location], ['Area', card.area]], y);
  y = writeRow(
    [
      ['Reported by', card.reportedBy],
      ['Discipline', card.discipline],
      ['Service Type', card.serviceType]
    ],
    y
  );
  y = writeLines(`Asset Details: ${card.assetDetails || ''}`, y) + 9;
  y = writeLines('Action Taken:', y) + 1;
  y = writeLines(card.actionTaken, y) + 6;
  y = writeRow([['Start Time', card.startTime], ['End Time', card.endTime]], y) + 2;
  y = writeLines('Further Action Required:', y) + 1;
  y = writeLines(card.furtherAction, y) + 10;

  y = writeParts('FOC Parts / Consumables', card.focParts, y) + 12;
  y = writeParts('Chargeable Parts', card.chargeableParts, y) + 20;

  y = ensureSpace(y, SIGNATURE_HEIGHT + 20);
  writeSignature(
    'Technician Signature', signatures.technician, 'Reported by', card.reportedBy, LEFT, y
  );
  writeSignature(
    'Supervisor Signature', signatures.supervisor, 'Supervised by', card.supervisedBy, 110, y
  );

  doc.save(`PPM-JobCard-${card.taskId || 'Draft'}.pdf`);
}
