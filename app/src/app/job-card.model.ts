/** Field names of one electrical panel's readings, in display order. */
export const READING_FIELDS = [
  { key: 'voltageRN', label: 'R-N', unit: 'V' },
  { key: 'voltageYN', label: 'Y-N', unit: 'V' },
  { key: 'voltageBN', label: 'B-N', unit: 'V' },
  { key: 'voltageRY', label: 'R-Y', unit: 'V' },
  { key: 'voltageYB', label: 'Y-B', unit: 'V' },
  { key: 'voltageBR', label: 'B-R', unit: 'V' },
  { key: 'voltageNE', label: 'N-E', unit: 'V' },
  { key: 'currentR', label: 'R', unit: 'A' },
  { key: 'currentY', label: 'Y', unit: 'A' },
  { key: 'currentB', label: 'B', unit: 'A' },
  { key: 'currentN', label: 'N', unit: 'A' },
  { key: 'insulation', label: 'IR', unit: 'MΩ' },
  { key: 'earth', label: 'Earth', unit: 'Ω' }
] as const;

type ReadingKey = (typeof READING_FIELDS)[number]['key'];
type NumberInput = number | string | null;

export interface PartValue {
  description: string;
  unit: string;
  quantity: NumberInput;
}

export type ReadingValue = { panel: string; reference: string } & Record<ReadingKey, NumberInput>;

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
  readings: ReadingValue[];
}

export interface Signatures {
  technician: string | null;
  supervisor: string | null;
}
