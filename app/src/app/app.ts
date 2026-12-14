import {
  Component, ElementRef, ViewChild, OnInit, AfterViewInit, OnDestroy
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, FormArray, ReactiveFormsModule } from '@angular/forms';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App implements OnInit, AfterViewInit, OnDestroy {
  jobCardForm!: FormGroup;

  @ViewChild('techCanvas') techCanvas!: ElementRef<HTMLCanvasElement>;
  @ViewChild('supCanvas') supCanvas!: ElementRef<HTMLCanvasElement>;

  private techCtx!: CanvasRenderingContext2D;
  private supCtx!: CanvasRenderingContext2D;
  private techDrawing = false;
  private supDrawing = false;
  private techHasInk = false;
  private supHasInk = false;
  private resizeObserver?: ResizeObserver;

  constructor(private fb: FormBuilder) {}

  ngOnInit(): void {
    this.initForm();
  }

  ngAfterViewInit(): void {
    setTimeout(() => {
      this.initSignatures();
      this.resizeObserver = new ResizeObserver(() => this.resizeCanvases());
      this.resizeObserver.observe(this.techCanvas.nativeElement);
      this.resizeObserver.observe(this.supCanvas.nativeElement);
    }, 50);
  }

  ngOnDestroy(): void {
    this.resizeObserver?.disconnect();
  }

  private initForm(): void {
    this.jobCardForm = this.fb.group({
      taskId: ['PPM-2026-001245'],
      date: [new Date().toISOString().split('T')[0]],
      time: [new Date().toTimeString().slice(0, 5)],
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
      focParts: this.fb.array([this.createPart()]),
      chargeableParts: this.fb.array([this.createPart()])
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
    this.preserveAndResize(this.techCanvas.nativeElement, this.techCtx, this.techHasInk);
    this.preserveAndResize(this.supCanvas.nativeElement, this.supCtx, this.supHasInk);
  }

  private preserveAndResize(
    canvas: HTMLCanvasElement,
    ctx: CanvasRenderingContext2D,
    hasInk: boolean
  ): void {
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const dpr = Math.max(window.devicePixelRatio || 1, 1);
    const snapshot = hasInk ? canvas.toDataURL('image/png') : null;

    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#1a1a1a';

    if (snapshot) {
      const img = new Image();
      img.onload = () => ctx.drawImage(img, 0, 0, rect.width, rect.height);
      img.src = snapshot;
    }
  }

  private bindPointerEvents(canvas: HTMLCanvasElement, isTech: boolean): void {
    const ctx = isTech ? this.techCtx : this.supCtx;

    const start = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      e.preventDefault();

      if (isTech) this.techDrawing = true;
      else this.supDrawing = true;

      if (isTech) this.techHasInk = true;
      else this.supHasInk = true;

      const hint = canvas.parentElement?.querySelector('.sign-hint') as HTMLElement | null;
      if (hint) hint.style.display = 'none';

      const rect = canvas.getBoundingClientRect();
      ctx.beginPath();
      ctx.moveTo(e.clientX - rect.left, e.clientY - rect.top);

      try { canvas.setPointerCapture(e.pointerId); } catch {}
    };

    const move = (e: PointerEvent) => {
      const isDrawing = isTech ? this.techDrawing : this.supDrawing;
      if (!isDrawing) return;
      e.preventDefault();

      const rect = canvas.getBoundingClientRect();
      ctx.lineTo(e.clientX - rect.left, e.clientY - rect.top);
      ctx.stroke();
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

  clearSignature(type: 'tech' | 'sup'): void {
    const canvas = type === 'tech'
      ? this.techCanvas.nativeElement
      : this.supCanvas.nativeElement;
    const ctx = type === 'tech' ? this.techCtx : this.supCtx;

    const dpr = Math.max(window.devicePixelRatio || 1, 1);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (type === 'tech') this.techHasInk = false;
    else this.supHasInk = false;

    const hint = canvas.parentElement?.querySelector('.sign-hint') as HTMLElement | null;
    if (hint) hint.style.display = 'block';
  }

  async onSubmit(): Promise<void> {
    const formValue = this.jobCardForm.value;

    // Safe dynamic imports for both jsPDF and jspdf-autotable
    const jspdfModule = await import('jspdf');
    const jsPDFCtor = jspdfModule.jsPDF || (jspdfModule as any).default;
    const doc = new jsPDFCtor('p', 'mm', 'a4');

    const autoTableModule = await import('jspdf-autotable');
    const autoTable = (autoTableModule as any).autoTable || (autoTableModule as any).default;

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

    doc.text(`Asset Details: ${formValue.assetDetails || ''}`, 15, 64);

    doc.text('Action Taken:', 15, 78);
    const actionLines = doc.splitTextToSize(formValue.actionTaken || '', 180);
    doc.text(actionLines, 15, 84);

    let yPos = 84 + Math.max(actionLines.length, 1) * 5 + 6;
    doc.text(`Start Time: ${formValue.startTime || ''}`, 15, yPos);
    doc.text(`End Time: ${formValue.endTime || ''}`, 85, yPos);

    yPos += 12;
    doc.text('Further Action Required:', 15, yPos);
    const furtherLines = doc.splitTextToSize(formValue.furtherAction || '', 180);
    doc.text(furtherLines, 15, yPos + 6);
    yPos += 6 + Math.max(furtherLines.length, 1) * 5 + 10;

    autoTable(doc, {
      startY: yPos,
      head: [['FOC Parts / Consumables', 'Unit', 'Quantity']],
      body: formValue.focParts.map((p: any) => [
        p.description || '',
        p.unit || '',
        p.quantity || ''
      ]),
      theme: 'grid',
      headStyles: { fillColor: [51, 51, 51] }
    });

    yPos = (doc as any).lastAutoTable.finalY + 12;

    autoTable(doc, {
      startY: yPos,
      head: [['Chargeable Parts', 'Unit', 'Quantity']],
      body: formValue.chargeableParts.map((p: any) => [
        p.description || '',
        p.unit || '',
        p.quantity || ''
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
    if (this.techHasInk) {
      const techImg = this.techCanvas.nativeElement.toDataURL('image/png');
      doc.addImage(techImg, 'PNG', 15, yPos + 4, 65, 30);
    }

    doc.text('Supervisor Signature:', 110, yPos);
    if (this.supHasInk) {
      const supImg = this.supCanvas.nativeElement.toDataURL('image/png');
      doc.addImage(supImg, 'PNG', 110, yPos + 4, 65, 30);
    }

    doc.save(`PPM-JobCard-${formValue.taskId || 'Draft'}.pdf`);
  }
}