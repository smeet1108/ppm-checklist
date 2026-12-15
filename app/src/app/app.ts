import {
  Component, Injector, OnInit, ViewChild, afterNextRender, inject, signal
} from '@angular/core';
import { FormArray, FormBuilder, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { downloadJobCardPdf } from './job-card-pdf';
import { SignaturePad } from './signature-pad';

const DRAFT_KEY = 'ppm-job-card-draft';
const INITIAL_PART_ROWS = 2;

type PartsKey = 'focParts' | 'chargeableParts';

@Component({
  selector: 'app-root',
  imports: [ReactiveFormsModule, SignaturePad],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly injector = inject(Injector);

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

  jobCardForm!: FormGroup;

  @ViewChild('techPad') private techPad!: SignaturePad;
  @ViewChild('supPad') private supPad!: SignaturePad;

  ngOnInit(): void {
    this.initForm();
    this.restoreDraft();
    this.stampDateTime();
    this.jobCardForm.valueChanges.subscribe(() => this.draftStatus.set('Draft • Not saved'));
  }

  partsOf(key: PartsKey): FormArray<FormGroup> {
    return this.jobCardForm.get(key) as FormArray<FormGroup>;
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
    this.submitting.set(true);
    this.errorMessage.set('');

    try {
      this.stampDateTime();
      await downloadJobCardPdf(this.jobCardForm.value, {
        technician: this.techPad.toImage(),
        supervisor: this.supPad.toImage()
      });
    } catch (err) {
      console.error('PDF generation failed', err);
      this.errorMessage.set('Could not generate the PDF. Please try again.');
    } finally {
      this.submitting.set(false);
    }
  }

  private initForm(): void {
    this.jobCardForm = this.fb.group({
      taskId: ['PPM-2026-001245'],
      date: [''],
      time: [''],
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
      focParts: this.createParts(),
      chargeableParts: this.createParts()
    });
  }

  private createPart(): FormGroup {
    return this.fb.group({ description: [''], unit: [''], quantity: [''] });
  }

  private createParts(count = INITIAL_PART_ROWS): FormArray<FormGroup> {
    return this.fb.array(Array.from({ length: count }, () => this.createPart()));
  }

  /** Stamps the form with the current date and time from the user's device. */
  private stampDateTime(): void {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    // Local parts: toISOString() is UTC and gives the wrong day around midnight.
    this.jobCardForm.patchValue(
      {
        date: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`,
        time: `${pad(now.getHours())}:${pad(now.getMinutes())}`
      },
      { emitEvent: false }
    );
  }

  private restoreDraft(): void {
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (!raw) return;

      const draft = JSON.parse(raw);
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
