import {
  Component, ElementRef, Injector, OnInit, ViewChild, afterNextRender, inject, signal
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import {
  AbstractControl, FormArray, FormBuilder, FormGroup, ReactiveFormsModule, ValidationErrors
} from '@angular/forms';
import { downloadJobCardPdf } from './job-card-pdf';
import { SignaturePad } from './signature-pad';

const DRAFT_KEY = 'ppm-job-card-draft';
const INITIAL_PART_ROWS = 2;

type PartsKey = 'focParts' | 'chargeableParts';

const REQUIRED_MESSAGES: Record<string, string> = {
  taskId: 'Enter the task ID',
  date: 'Date is required',
  time: 'Time is required',
  reportedBy: 'Enter the name of the person reporting',
  client: 'Enter the client',
  location: 'Enter the location',
  area: 'Enter the area',
  discipline: 'Select a discipline',
  serviceType: 'Select a service type',
  assetDetails: 'Enter the asset details',
  actionTaken: 'Describe the action taken',
  startTime: 'Start time is required',
  endTime: 'Enter the end time',
  furtherAction: 'Enter any further action, or "None"',
  supervisedBy: 'Enter the name of the supervisor'
};

/** Like Validators.required, but text made only of spaces also counts as empty. */
function required(control: AbstractControl): ValidationErrors | null {
  return String(control.value ?? '').trim() ? null : { required: true };
}

function positive(control: AbstractControl): ValidationErrors | null {
  return Number(control.value) > 0 ? null : { positive: true };
}

@Component({
  selector: 'app-root',
  imports: [NgTemplateOutlet, ReactiveFormsModule, SignaturePad],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly serviceTypes = ['PM', 'CM', 'Others'];
  readonly disciplines = ['Electrical', 'Plumbing', 'HVAC'];
  readonly units = ['pcs', 'm', 'set'];
  readonly partSections: { key: PartsKey; title: string }[] = [
    { key: 'focParts', title: 'FOC Parts / Consumables' },
    { key: 'chargeableParts', title: 'Chargeable Parts' }
  ];

  readonly draftStatus = signal('Draft • Not saved');
  readonly errorMessage = signal('');
  readonly submitting = signal(false);
  /** Set once a submit is attempted, so missing signatures are flagged too. */
  readonly submitted = signal(false);

  jobCardForm!: FormGroup;

  @ViewChild('techPad') private techPad!: SignaturePad;
  @ViewChild('supPad') private supPad!: SignaturePad;

  ngOnInit(): void {
    this.initForm();
    this.restoreDraft();
    this.jobCardForm.valueChanges.subscribe(() => this.draftStatus.set('Draft • Not saved'));

    // This name has two inputs, and typing in one doesn't refresh the other by itself.
    const reportedBy = this.jobCardForm.get('reportedBy');
    reportedBy?.valueChanges.subscribe((name) => reportedBy.setValue(name, { emitEvent: false }));
  }

  partsOf(key: PartsKey): FormArray<FormGroup> {
    return this.jobCardForm.get(key) as FormArray<FormGroup>;
  }

  /** Error text for a form field, or '' while it is valid or not yet visited. */
  errorOf(name: string): string {
    const control = this.jobCardForm.get(name);
    return control?.touched && control.invalid ? REQUIRED_MESSAGES[name] : '';
  }

  /** Error text for a spare part row, naming the fields still to be completed. */
  partErrorOf(part: FormGroup): string {
    const missing = Object.entries(part.controls)
      .filter(([, control]) => control.touched && control.invalid)
      .map(([name]) => name);
    return missing.length ? `Enter ${missing.join(', ')}, or remove this item` : '';
  }

  isIncomplete(): boolean {
    return this.jobCardForm.invalid || !this.techPad.hasInk() || !this.supPad.hasInk();
  }

  /** Adds a row and scrolls its fixed-height list to the bottom so the row is visible. */
  addPart(key: PartsKey, list: HTMLElement): void {
    this.partsOf(key).push(this.createPart());
    afterNextRender(
      () => {
        list.scrollTop = list.scrollHeight;
        list.querySelector<HTMLInputElement>('.part-row:last-child input')
          ?.focus({ preventScroll: true });
      },
      { injector: this.injector }
    );
  }

  removePart(key: PartsKey, index: number): void {
    this.partsOf(key).removeAt(index);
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

  async onSubmit(): Promise<void> {
    if (this.submitting()) return;
    this.errorMessage.set('');
    this.submitted.set(true);

    if (this.isIncomplete()) {
      this.jobCardForm.markAllAsTouched();
      this.showFirstError();
      return;
    }

    this.submitting.set(true);

    try {
      await downloadJobCardPdf(this.jobCardForm.value, {
        technician: this.techPad.toImage(),
        supervisor: this.supPad.toImage()
      });
      this.discardDraft();
    } catch (err) {
      console.error('PDF generation failed', err);
      this.errorMessage.set('Could not generate the PDF. Please try again.');
    } finally {
      this.submitting.set(false);
    }
  }

  private showFirstError(): void {
    afterNextRender(
      () => {
        const first = this.host.nativeElement.querySelector<HTMLElement>(
          'input.ng-invalid, select.ng-invalid, textarea.ng-invalid, .sig-error'
        );
        first?.scrollIntoView({ block: 'center' });
        first?.focus({ preventScroll: true });
      },
      { injector: this.injector }
    );
  }

  private initForm(): void {
    const { date, time } = this.currentStamp();

    this.jobCardForm = this.fb.group({
      taskId: ['PPM-2026-001245', required],
      date: [date, required],
      time: [time, required],
      reportedBy: ['', required],
      client: ['', required],
      location: ['', required],
      area: ['', required],
      discipline: ['', required],
      serviceType: ['PM', required],
      assetDetails: ['', required],
      actionTaken: ['', required],
      startTime: [time, required],
      endTime: ['', required],
      furtherAction: ['', required],
      supervisedBy: ['', required],
      focParts: this.createParts(),
      chargeableParts: this.createParts()
    });
  }

  private createPart(): FormGroup {
    return this.fb.group({
      description: ['', required],
      unit: ['', required],
      quantity: ['', positive]
    });
  }

  private createParts(count = INITIAL_PART_ROWS): FormArray<FormGroup> {
    return this.fb.array(Array.from({ length: count }, () => this.createPart()));
  }

  /** Current date and time on the user's device, in the format date/time inputs use. */
  private currentStamp(): { date: string; time: string } {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    // Local parts: toISOString() is UTC and gives the wrong day around midnight.
    return {
      date: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`,
      time: `${pad(now.getHours())}:${pad(now.getMinutes())}`
    };
  }

  /** A submitted card is finished, so the next visit should start a new one. */
  private discardDraft(): void {
    try {
      localStorage.removeItem(DRAFT_KEY);
    } catch (err) {
      console.error('Discarding draft failed', err);
    }
    this.draftStatus.set('Submitted');
  }

  private restoreDraft(): void {
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (!raw) return;

      const draft = JSON.parse(raw);
      // Older drafts were saved before the start time was stamped.
      draft.startTime ||= draft.time;
      // patchValue ignores missing rows, so first match the saved row counts.
      for (const { key } of this.partSections) {
        if (Array.isArray(draft[key])) {
          this.jobCardForm.setControl(key, this.createParts(draft[key].length));
        }
      }
      this.jobCardForm.patchValue(draft);
      this.draftStatus.set('Draft • Saved');
    } catch (err) {
      console.error('Restoring draft failed', err);
      this.errorMessage.set('The saved draft could not be loaded.');
    }
  }
}
