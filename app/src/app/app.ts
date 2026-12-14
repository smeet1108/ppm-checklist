import { Component, ElementRef, ViewChild, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, FormArray, ReactiveFormsModule } from '@angular/forms';
import { jsPDF } from 'jspdf';
import { autoTable } from 'jspdf-autotable';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App implements OnInit {
  jobCardForm!: FormGroup;

  @ViewChild('techCanvas') techCanvas!: ElementRef<HTMLCanvasElement>;
  @ViewChild('supCanvas') supCanvas!: ElementRef<HTMLCanvasElement>;
  
  private techCtx!: CanvasRenderingContext2D;
  private supCtx!: CanvasRenderingContext2D;
  private techDrawing = false;
  private supDrawing = false;

  constructor(private fb: FormBuilder) {}

  ngOnInit() {
    this.initForm();
    this.initSignatures();
  }

  initForm() {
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

  createPart(): FormGroup {
    return this.fb.group({ description: [''], unit: [''], quantity: [''] });
  }

  get focParts() { return this.jobCardForm.get('focParts') as FormArray; }
  get chargeableParts() { return this.jobCardForm.get('chargeableParts') as FormArray; }

  addPart(type: 'foc' | 'chargeable') {
    if (type === 'foc') this.focParts.push(this.createPart());
    else this.chargeableParts.push(this.createPart());
  }

  // --- CANVAS LOGIC ---
  initSignatures() {
    this.techCtx = this.setupCanvas(this.techCanvas.nativeElement);
    this.supCtx = this.setupCanvas(this.supCanvas.nativeElement);
    this.bindEvents(this.techCanvas.nativeElement, true);
    this.bindEvents(this.supCanvas.nativeElement, false);
  }

  setupCanvas(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
    const ctx = canvas.getContext('2d')!;
    const ratio = Math.max(window.devicePixelRatio || 1, 1);
    canvas.width = canvas.offsetWidth * ratio;
    canvas.height = canvas.offsetHeight * ratio;
    ctx.scale(ratio, ratio);
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#000000';
    return ctx;
  }

  bindEvents(canvas: HTMLCanvasElement, isTech: boolean) {
    const ctx = isTech ? this.techCtx : this.supCtx;
    
    const start = (e: PointerEvent) => {
      e.preventDefault();
      if (isTech) this.techDrawing = true; else this.supDrawing = true;
      const rect = canvas.getBoundingClientRect();
      ctx.beginPath();
      ctx.moveTo(e.clientX - rect.left, e.clientY - rect.top);
      const hint = canvas.parentElement?.querySelector('.sign-hint') as HTMLElement;
      if (hint) hint.style.display = 'none';
    };

    const move = (e: PointerEvent) => {
      if (!isTech && !this.supDrawing) return;
      if (isTech && !this.techDrawing) return;
      const rect = canvas.getBoundingClientRect();
      ctx.lineTo(e.clientX - rect.left, e.clientY - rect.top);
      ctx.stroke();
    };

    const end = () => { if (isTech) this.techDrawing = false; else this.supDrawing = false; };

    canvas.addEventListener('pointerdown', start);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointerleave', end);
  }

  clearSignature(type: 'tech' | 'sup') {
    const canvas = type === 'tech' ? this.techCanvas.nativeElement : this.supCanvas.nativeElement;
    const ctx = type === 'tech' ? this.techCtx : this.supCtx;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const hint = canvas.parentElement?.querySelector('.sign-hint') as HTMLElement;
    if (hint) hint.style.display = 'block';
  }

  // --- PDF GENERATION ---
  onSubmit() {
    const formValue = this.jobCardForm.value;
    const doc = new jsPDF('p', 'mm', 'a4');
    
    doc.setFontSize(20);
    doc.setFont('helvetica', 'bold');
    doc.text('PPM Job Card', 15, 20);
    doc.setLineWidth(0.5);
    doc.line(15, 23, 195, 23);

    doc.setFontSize(12);
    doc.setFont('helvetica', 'normal');
    doc.text(`Task ID: ${formValue.taskId}`, 15, 35);
    doc.text(`Date: ${formValue.date}`, 80, 35);
    doc.text(`Time: ${formValue.time}`, 150, 35);
    doc.text(`Client: ${formValue.client}`, 15, 45);
    doc.text(`Location: ${formValue.location}`, 80, 45);
    doc.text(`Area: ${formValue.area}`, 150, 45);
    doc.text(`Reported By: ${formValue.reportedBy}`, 15, 55);
    doc.text(`Discipline: ${formValue.discipline}`, 80, 55);
    doc.text(`Service Type: ${formValue.serviceType}`, 150, 55);
    doc.text(`Asset Details: ${formValue.assetDetails}`, 15, 65);

    doc.text('Action Taken:', 15, 80);
    const splitAction = doc.splitTextToSize(formValue.actionTaken, 180);
    doc.text(splitAction, 15, 85);
    
    let yPos = 85 + (splitAction.length * 5);
    doc.text(`Start Time: ${formValue.startTime}`, 15, yPos + 5);
    doc.text(`End Time: ${formValue.endTime}`, 80, yPos + 5);
    yPos += 15;

    doc.text('Further Action Required:', 15, yPos);
    const splitFurther = doc.splitTextToSize(formValue.furtherAction, 180);
    doc.text(splitFurther, 15, yPos + 5);
    yPos += (splitFurther.length * 5) + 15;

    doc.text('Spare Parts (FOC):', 15, yPos);
    autoTable(doc, {
      startY: yPos + 5,
      head: [['Description', 'Unit', 'Quantity']],
      body: formValue.focParts.map((p: any) => [p.description, p.unit, p.quantity]),
      theme: 'grid',
      headStyles: { fillColor: [51, 51, 51] }
    });

    yPos = (doc as any).lastAutoTable.finalY + 15;
    doc.text('Spare Parts (Chargeable):', 15, yPos);
    autoTable(doc, {
      startY: yPos + 5,
      head: [['Description', 'Unit', 'Quantity']],
      body: formValue.chargeableParts.map((p: any) => [p.description, p.unit, p.quantity]),
      theme: 'grid',
      headStyles: { fillColor: [51, 51, 51] }
    });

    yPos = (doc as any).lastAutoTable.finalY + 20;
    
    doc.text('Technician Signature:', 15, yPos);
    const techImg = this.techCanvas.nativeElement.toDataURL('image/png');
    doc.addImage(techImg, 'PNG', 15, yPos + 5, 60, 30);

    doc.text('Supervisor Signature:', 110, yPos);
    const supImg = this.supCanvas.nativeElement.toDataURL('image/png');
    doc.addImage(supImg, 'PNG', 110, yPos + 5, 60, 30);

    doc.save(`PPM-JobCard-${formValue.taskId || 'Draft'}.pdf`);
  }
}