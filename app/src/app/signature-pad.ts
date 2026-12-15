import {
  AfterViewInit, Component, ElementRef, OnDestroy, ViewChild, computed, input, signal
} from '@angular/core';

/** One pen stroke; points are fractions of the canvas size so they survive resizing. */
type Point = { x: number; y: number };
type Stroke = Point[];

@Component({
  selector: 'app-signature-pad',
  template: `
    <div class="sig-header">{{ label() }}</div>
    <div class="sig-body">
      <div class="canvas-box" [class.sig-error]="showError()">
        <canvas
          #canvas
          (pointerdown)="start($event)"
          (pointermove)="move($event)"
          (pointerup)="end()"
          (pointercancel)="end()"
          (lostpointercapture)="end()"
        ></canvas>
        @if (!hasInk()) {
          <div class="sign-hint">
            <span class="pencil-icon">✎</span>
            <span>Sign here</span>
          </div>
        }
        <button type="button" class="clear-btn" (click)="clear()">Clear</button>
      </div>
      @if (showError()) {
        <p class="sig-message">Signature is required</p>
      }
      <ng-content />
    </div>
  `,
  styleUrl: './signature-pad.css'
})
export class SignaturePad implements AfterViewInit, OnDestroy {
  readonly label = input.required<string>();
  /** When true, an empty pad is flagged as an error. */
  readonly required = input(false);
  readonly hasInk = signal(false);
  protected readonly showError = computed(() => this.required() && !this.hasInk());

  @ViewChild('canvas') private canvasRef!: ElementRef<HTMLCanvasElement>;

  private strokes: Stroke[] = [];
  private drawing = false;
  /** Where the canvas was when the stroke began, so a page shift can't distort the stroke. */
  private strokeRect = new DOMRect();
  private resizeObserver?: ResizeObserver;

  ngAfterViewInit(): void {
    this.redraw();
    this.resizeObserver = new ResizeObserver(() => this.redraw());
    this.resizeObserver.observe(this.canvasRef.nativeElement);
  }

  ngOnDestroy(): void {
    this.resizeObserver?.disconnect();
  }

  clear(): void {
    this.strokes = [];
    this.drawing = false;
    this.hasInk.set(false);
    this.redraw();
  }

  /** PNG data URL of the signature, or null when nothing has been drawn. */
  toImage(): string | null {
    return this.hasInk() ? this.canvasRef.nativeElement.toDataURL('image/png') : null;
  }

  protected start(e: PointerEvent): void {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();

    this.drawing = true;
    this.strokeRect = this.canvasRef.nativeElement.getBoundingClientRect();
    this.strokes.push([this.toPoint(e)]);
    this.hasInk.set(true);
    this.redraw();

    try {
      this.canvasRef.nativeElement.setPointerCapture(e.pointerId);
    } catch {
      // Capture only helps when the pen leaves the box; drawing works without it.
    }
  }

  protected move(e: PointerEvent): void {
    if (!this.drawing) return;
    e.preventDefault();
    this.strokes[this.strokes.length - 1].push(this.toPoint(e));
    this.redraw();
  }

  protected end(): void {
    this.drawing = false;
  }

  private toPoint(e: PointerEvent): Point {
    const rect = this.strokeRect;
    return { x: (e.clientX - rect.left) / rect.width, y: (e.clientY - rect.top) / rect.height };
  }

  /** Sizes the canvas to its box and repaints every stroke. */
  private redraw(): void {
    const canvas = this.canvasRef.nativeElement;
    const { width, height } = canvas.getBoundingClientRect();
    const ctx = canvas.getContext('2d');
    if (!ctx || !width || !height) return;

    const dpr = Math.max(window.devicePixelRatio || 1, 1);
    const pixelWidth = Math.round(width * dpr);
    const pixelHeight = Math.round(height * dpr);
    if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#1a1a1a';

    for (const stroke of this.strokes) {
      ctx.beginPath();
      ctx.moveTo(stroke[0].x * width, stroke[0].y * height);
      // Starting with the first point again makes a single tap draw a dot.
      for (const point of stroke) ctx.lineTo(point.x * width, point.y * height);
      ctx.stroke();
    }
  }
}
