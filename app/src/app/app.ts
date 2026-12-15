import {
  Component, ElementRef, ViewChild, OnInit, AfterViewInit, OnDestroy, signal
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, FormArray, ReactiveFormsModule } from '@angular/forms';

const DRAFT_KEY = 'ppm-job-card-draft';

interface PartValue {
  description: string | null;
  unit: string | null;
  quantity: number | string | null;
}

/** One pen stroke; points are fractions of the canvas size so they survive resizing. */
type Stroke = { x: number; y: number }[];

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App implements OnInit, AfterViewInit, OnDestroy {
  jobCardForm!: FormGroup;

  readonly draftStatus = signal('Draft • Not saved');
  readonly errorMessage = signal('');
  readonly submitting = signal(false);

  @ViewChild('techCanvas') techCanvas!: ElementRef<HTMLCanvasElement>;
  @ViewChild('supCanvas') supCanvas!: ElementRef<HTMLCanvasElement>;

  private techCtx!: CanvasRenderingContext2D;
  private supCtx!: CanvasRenderingContext2D;
  private techDrawing = false;
  private supDrawing = false;
  private techStrokes: Stroke[] = [];
  private supStrokes: Stroke[] = [];
  private resizeObserver?: ResizeObserver;

  constructor(private fb: FormBuilder) {}

  ngOnInit(): void {
    this.initForm();
    this.restoreDraft();
    this.jobCardForm.valueChanges.subscribe(() => this.draftStatus.set('Draft • Not saved'));
  }

  ngAfterViewInit(): void {
    this.initSignatures();
    this.resizeObserver = new ResizeObserver(() => this.resizeCanvases());
    this.resizeObserver.observe(this.techCanvas.nativeElement);
    this.resizeObserver.observe(this.supCanvas.nativeElement);
  }

  ngOnDestroy(): void {
    this.resizeObserver?.disconnect();
  }

  private initForm(): void {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    // Local date: toISOString() is UTC and gives the wrong day around midnight.
    const localDate = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

    this.jobCardForm = this.fb.group({
      taskId: ['PPM-2026-001245'],
      date: [localDate],
      time: [now.toTimeString().slice(0, 5)],
      reportedBy: [''],
      client: [''],
      location: [''],
      area: [''],
      discipline: [''],
      serviceType: ['PM'],
      assetDetails: [''],
      actionTaken: [''],
      startTime: [''],
      endTime: [''],
      furtherAction: [''],
      focParts: this.fb.array([this.createPart(), this.createPart()]),
      chargeableParts: this.fb.array([this.createPart(), this.createPart()])
    });
  }

  private createPart(): FormGroup {
    return this.fb.group({
      description: [''],
      unit: [''],
      quantity: ['']
    });
  }

  get focParts(): FormArray {
    return this.jobCardForm.get('focParts') as FormArray;
  }

  get chargeableParts(): FormArray {
    return this.jobCardForm.get('chargeableParts') as FormArray;
  }

  addPart(type: 'foc' | 'chargeable'): void {
    if (type === 'foc') this.focParts.push(this.createPart());
    else this.chargeableParts.push(this.createPart());
  }

  saveDraft(): void {
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(this.jobCardForm.value));
      this.draftStatus.set('Draft • Saved');
      this.errorMessage.set('');
    } catch (err) {
      console.error('Saving draft failed', err);
      this.errorMessage.set('Could not save the draft in this browser.');
    }
  }

  private restoreDraft(): void {
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (!raw) return;

      const draft = JSON.parse(raw);
      // patchValue ignores rows that don't exist yet, so add them first.
      while (this.focParts.length < (draft.focParts?.length ?? 0)) this.addPart('foc');
      while (this.chargeableParts.length < (draft.chargeableParts?.length ?? 0)) {
        this.addPart('chargeable');
      }
      this.jobCardForm.patchValue(draft);
      this.draftStatus.set('Draft • Saved');
    } catch (err) {
      console.error('Restoring draft failed', err);
      this.errorMessage.set('The saved draft could not be loaded.');
    }
  }

  private initSignatures(): void {
    const techCanvas = this.techCanvas.nativeElement;
    const supCanvas = this.supCanvas.nativeElement;

    this.techCtx = this.prepareCanvas(techCanvas);
    this.supCtx = this.prepareCanvas(supCanvas);

    this.bindPointerEvents(techCanvas, true);
    this.bindPointerEvents(supCanvas, false);
  }

  private prepareCanvas(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.max(window.devicePixelRatio || 1, 1);

    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));

    const ctx = canvas.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#1a1a1a';

    return ctx;
  }

  private resizeCanvases(): void {
    this.resizeAndRedraw(this.techCanvas.nativeElement, this.techCtx, this.techStrokes);
    this.resizeAndRedraw(this.supCanvas.nativeElement, this.supCtx, this.supStrokes);
  }

  private resizeAndRedraw(
    canvas: HTMLCanvasElement,
    ctx: CanvasRenderingContext2D,
    strokes: Stroke[]
  ): void {
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const dpr = Math.max(window.devicePixelRatio || 1, 1);
    const width = Math.max(1, Math.round(rect.width * dpr));
    const height = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width === width && canvas.height === height) return;

    canvas.width = width;
    canvas.height = height;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#1a1a1a';

    this.drawStrokes(ctx, strokes, rect.width, rect.height);
  }

  private drawStrokes(
    ctx: CanvasRenderingContext2D,
    strokes: Stroke[],
    width: number,
    height: number
  ): void {
    for (const stroke of strokes) {
      ctx.beginPath();
      ctx.moveTo(stroke[0].x * width, stroke[0].y * height);
      for (const point of stroke) ctx.lineTo(point.x * width, point.y * height);
      ctx.stroke();
    }
  }

  private bindPointerEvents(canvas: HTMLCanvasElement, isTech: boolean): void {
    const ctx = isTech ? this.techCtx : this.supCtx;
    const strokes = isTech ? this.techStrokes : this.supStrokes;

    const start = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      e.preventDefault();

      if (isTech) this.techDrawing = true;
      else this.supDrawing = true;

      const hint = canvas.parentElement?.querySelector('.sign-hint') as HTMLElement | null;
      if (hint) hint.style.display = 'none';

      const rect = canvas.getBoundingClientRect();
      ctx.beginPath();
      ctx.moveTo(e.clientX - rect.left, e.clientY - rect.top);
      // Draw a dot so a tap leaves visible ink.
      ctx.lineTo(e.clientX - rect.left, e.clientY - rect.top);
      ctx.stroke();
      strokes.push([this.toPoint(e, rect)]);

      try { canvas.setPointerCapture(e.pointerId); } catch {}
    };

    const move = (e: PointerEvent) => {
      const isDrawing = isTech ? this.techDrawing : this.supDrawing;
      if (!isDrawing) return;
      e.preventDefault();

      const rect = canvas.getBoundingClientRect();
      ctx.lineTo(e.clientX - rect.left, e.clientY - rect.top);
      ctx.stroke();
      strokes[strokes.length - 1]?.push(this.toPoint(e, rect));
    };

    const end = (e: PointerEvent) => {
      if (isTech) this.techDrawing = false;
      else this.supDrawing = false;

      try {
        if (canvas.hasPointerCapture(e.pointerId)) {
          canvas.releasePointerCapture(e.pointerId);
        }
      } catch {}
    };

    canvas.addEventListener('pointerdown', start);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('lostpointercapture', end);
  }

  private toPoint(e: PointerEvent, rect: DOMRect): { x: number; y: number } {
    return { x: (e.clientX - rect.left) / rect.width, y: (e.clientY - rect.top) / rect.height };
  }

  clearSignature(type: 'tech' | 'sup'): void {
    const canvas = type === 'tech'
      ? this.techCanvas.nativeElement
      : this.supCanvas.nativeElement;
    const ctx = type === 'tech' ? this.techCtx : this.supCtx;

    const dpr = Math.max(window.devicePixelRatio || 1, 1);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Empty in place: the pointer handlers hold a reference to this array.
    (type === 'tech' ? this.techStrokes : this.supStrokes).length = 0;

    const hint = canvas.parentElement?.querySelector('.sign-hint') as HTMLElement | null;
    if (hint) hint.style.display = '';
  }

  async onSubmit(): Promise<void> {
    if (this.submitting()) return;
    this.submitting.set(true);
    this.errorMessage.set('');

    try {
      await this.generatePdf();
    } catch (err) {
      console.error('PDF generation failed', err);
      this.errorMessage.set('Could not generate the PDF. Please try again.');
    } finally {
      this.submitting.set(false);
    }
  }

  private async generatePdf(): Promise<void> {
    const formValue = this.jobCardForm.value;

    const [{ jsPDF }, { autoTable }] = await Promise.all([
      import('jspdf'),
      import('jspdf-autotable')
    ]);
    const doc = new jsPDF('p', 'mm', 'a4');

    // Writes wrapped text, continuing on a new page when the current one is full.
    const writeLines = (text: string, y: number): number => {
      const lines: string[] = doc.splitTextToSize(text, 180);
      for (const line of lines) {
        if (y > 280) {
          doc.addPage();
          y = 20;
        }
        doc.text(line, 15, y);
        y += 5;
      }
      return y;
    };

    doc.setFontSize(18);
    doc.setFont('helvetica', 'bold');
    doc.text('PPM Job Card', 15, 20);
    doc.setLineWidth(0.5);
    doc.line(15, 23, 195, 23);

    doc.setFontSize(11);
    doc.setFont('helvetica', 'normal');

    doc.text(`Task ID: ${formValue.taskId || ''}`, 15, 34);
    doc.text(`Date: ${formValue.date || ''}`, 85, 34);
    doc.text(`Time: ${formValue.time || ''}`, 150, 34);

    doc.text(`Client: ${formValue.client || ''}`, 15, 44);
    doc.text(`Location: ${formValue.location || ''}`, 85, 44);
    doc.text(`Area: ${formValue.area || ''}`, 150, 44);

    doc.text(`Reported by: ${formValue.reportedBy || ''}`, 15, 54);
    doc.text(`Discipline: ${formValue.discipline || ''}`, 85, 54);
    doc.text(`Service Type: ${formValue.serviceType || ''}`, 150, 54);

    let yPos = writeLines(`Asset Details: ${formValue.assetDetails || ''}`, 64) + 9;
    yPos = writeLines('Action Taken:', yPos) + 1;
    yPos = writeLines(formValue.actionTaken || '', yPos) + 6;

    if (yPos > 280) {
      doc.addPage();
      yPos = 20;
    }
    doc.text(`Start Time: ${formValue.startTime || ''}`, 15, yPos);
    doc.text(`End Time: ${formValue.endTime || ''}`, 85, yPos);

    yPos = writeLines('Further Action Required:', yPos + 12) + 1;
    yPos = writeLines(formValue.furtherAction || '', yPos) + 10;

    autoTable(doc, {
      startY: yPos,
      head: [['FOC Parts / Consumables', 'Unit', 'Quantity']],
      body: formValue.focParts.map((p: PartValue) => [
        p.description || '',
        p.unit || '',
        p.quantity ?? ''
      ]),
      theme: 'grid',
      headStyles: { fillColor: [51, 51, 51] }
    });

    yPos = (doc as any).lastAutoTable.finalY + 12;

    autoTable(doc, {
      startY: yPos,
      head: [['Chargeable Parts', 'Unit', 'Quantity']],
      body: formValue.chargeableParts.map((p: PartValue) => [
        p.description || '',
        p.unit || '',
        p.quantity ?? ''
      ]),
      theme: 'grid',
      headStyles: { fillColor: [51, 51, 51] }
    });

    yPos = (doc as any).lastAutoTable.finalY + 20;

    if (yPos > 240) {
      doc.addPage();
      yPos = 30;
    }

    doc.text('Technician Signature:', 15, yPos);
    if (this.techStrokes.length) {
      const techImg = this.techCanvas.nativeElement.toDataURL('image/png');
      doc.addImage(techImg, 'PNG', 15, yPos + 4, 65, 30);
    }

    doc.text('Supervisor Signature:', 110, yPos);
    if (this.supStrokes.length) {
      const supImg = this.supCanvas.nativeElement.toDataURL('image/png');
      doc.addImage(supImg, 'PNG', 110, yPos + 4, 65, 30);
    }

    doc.save(`PPM-JobCard-${formValue.taskId || 'Draft'}.pdf`);
  }
}
