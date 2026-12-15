import {
  Component, ElementRef, Injector, OnInit, ViewChild, afterNextRender, inject, signal
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import {
  AbstractControl, FormArray, FormBuilder, FormGroup, ReactiveFormsModule, ValidationErrors,
  ValidatorFn
} from '@angular/forms';
import { downloadJobCardPdf } from './job-card-pdf';
import { READING_FIELDS } from './job-card.model';
import { SignaturePad } from './signature-pad';
import { TaskIdService } from './task-id.service';

const DRAFT_KEY = 'ppm-job-card-draft';

type PartsKey = 'focParts' | 'chargeableParts';
/** Form arrays the user can add rows to and remove rows from. */
type ListKey = PartsKey | 'readings';

const INITIAL_ROWS: Record<ListKey, number> = { focParts: 2, chargeableParts: 2, readings: 1 };
/** Beyond this many missing fields a row's error stops naming each one. */
const MAX_NAMED_FIELDS = 3;

const REQUIRED_MESSAGES: Record<string, string> = {
  taskId: 'Task ID is required',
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
  supervisedBy: 'Enter the name of the supervisor'
};

function isBlank(value: unknown): boolean {
  return !String(value ?? '').trim();
}

/** Like Validators.required, but text made only of spaces also counts as empty. */
function required(control: AbstractControl): ValidationErrors | null {
  return isBlank(control.value) ? { required: true } : null;
}

function positive(control: AbstractControl): ValidationErrors | null {
  return Number(control.value) > 0 ? null : { positive: true };
}

/** A meter reading: zero is valid, blank or negative is not. */
function reading(control: AbstractControl): ValidationErrors | null {
  return required(control) ?? (Number(control.value) >= 0 ? null : { reading: true });
}

/** Applies a validator only once something in the row is filled in; a blank row is fine. */
function unlessRowBlank(validator: ValidatorFn): ValidatorFn {
  return (control) => {
    const row: Record<string, unknown> = control.parent?.value ?? {};
    const others = Object.keys(row).filter((name) => control.parent?.get(name) !== control);
    const blank = isBlank(control.value) && others.every((name) => isBlank(row[name]));
    return blank ? null : validator(control);
  };
}

/** End time must be the same as or after the start time; "hh:mm" text sorts by time. */
function notBeforeStart(control: AbstractControl): ValidationErrors | null {
  const start = control.parent?.get('startTime')?.value;
  return start && control.value && control.value < start ? { beforeStart: true } : null;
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
  private readonly taskIds = inject(TaskIdService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly serviceTypes = ['PM', 'CM', 'Others'];
  readonly disciplines = ['Electrical', 'Plumbing', 'HVAC'];
  readonly units = ['pcs', 'm', 'set'];
  readonly panels = ['MDB', 'SMDB', 'DB'];
  readonly readingFields = READING_FIELDS;
  readonly partSections: { key: PartsKey; title: string }[] = [
    { key: 'focParts', title: 'FOC Parts / Consumables' },
    { key: 'chargeableParts', title: 'Chargeable Parts' }
  ];

  readonly draftStatus = signal('Draft • Not saved');
  readonly errorMessage = signal('');
  readonly submitting = signal(false);
  /** Set once a submit is attempted, so missing signatures are flagged too. */
  readonly submitted = signal(false);
  readonly completed = signal(false);

  jobCardForm!: FormGroup;

  @ViewChild('techPad') private techPad!: SignaturePad;
  @ViewChild('supPad') private supPad!: SignaturePad;

  ngOnInit(): void {
    this.initForm();
    this.restoreDraft();
    this.keepTaskIdCurrent();
    this.jobCardForm.valueChanges.subscribe(() => this.draftStatus.set('Draft • Not saved'));

    // This name has two inputs, and typing in one doesn't refresh the other by itself.
    const reportedBy = this.jobCardForm.get('reportedBy');
    reportedBy?.valueChanges.subscribe((name) => reportedBy.setValue(name, { emitEvent: false }));
  }

  rowsOf(key: ListKey): FormArray<FormGroup> {
    return this.jobCardForm.get(key) as FormArray<FormGroup>;
  }

  /** Error text for a form field, or '' while it is valid or not yet visited. */
  errorOf(name: string): string {
    const control = this.jobCardForm.get(name);
    if (!control?.touched || control.valid) return '';
    return control.hasError('beforeStart')
      ? 'End time cannot be before the start time'
      : REQUIRED_MESSAGES[name];
  }

  /** Error text for a list row, naming the fields still to be completed. */
  rowErrorOf(row: FormGroup): string {
    const missing = Object.entries(row.controls)
      .filter(([, control]) => control.touched && control.invalid)
      .map(([name]) => READING_FIELDS.find((field) => field.key === name)?.label ?? name);
    if (!missing.length) return '';
    return missing.length > MAX_NAMED_FIELDS
      ? 'Complete the fields marked in red, or remove this item'
      : `Enter ${missing.join(', ')}, or remove this item`;
  }

  isIncomplete(): boolean {
    return this.jobCardForm.invalid || !this.techPad.hasInk() || !this.supPad.hasInk();
  }

  /** Adds a row and scrolls its list to the bottom so the row is visible. */
  addRow(key: ListKey, list: HTMLElement): void {
    this.rowsOf(key).push(this.createRow(key));
    afterNextRender(
      () => {
        list.scrollTop = list.scrollHeight;
        list.querySelector<HTMLElement>('.list-row:last-child :is(input, select)')
          ?.focus({ preventScroll: true });
      },
      { injector: this.injector }
    );
  }

  removeRow(key: ListKey, index: number): void {
    this.rowsOf(key).removeAt(index);
  }

  /** Starts over with a fresh stamp and task ID; the submitted draft is already discarded. */
  startNewCard(): void {
    location.reload();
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
      this.completed.set(true);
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
      taskId: ['', required],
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
      endTime: ['', [required, notBeforeStart]],
      furtherAction: [''],
      supervisedBy: ['', required],
      focParts: this.createRows('focParts'),
      chargeableParts: this.createRows('chargeableParts'),
      readings: this.createRows('readings')
    });
  }

  private createRow(key: ListKey): FormGroup {
    if (key === 'readings') {
      return this.fb.group({
        panel: ['', required],
        reference: ['', required],
        ...Object.fromEntries(READING_FIELDS.map((field) => [field.key, ['', reading]]))
      });
    }
    const row = this.fb.group({
      description: ['', unlessRowBlank(required)],
      unit: ['', unlessRowBlank(required)],
      quantity: ['', unlessRowBlank(positive)]
    });
    // Each field's validity depends on the others, so recheck them all on any change.
    row.valueChanges.subscribe(() => {
      for (const control of Object.values(row.controls)) {
        control.updateValueAndValidity({ onlySelf: true, emitEvent: false });
      }
      row.updateValueAndValidity({ emitEvent: false });
    });
    return row;
  }

  private createRows(key: ListKey, count = INITIAL_ROWS[key]): FormArray<FormGroup> {
    return this.fb.array(Array.from({ length: count }, () => this.createRow(key)));
  }

  /** Gives a new card its task ID and keeps the ID's prefix matching the service type. */
  private keepTaskIdCurrent(): void {
    const { taskId, serviceType, date, time } = this.jobCardForm.value;
    const taskIdControl = this.jobCardForm.get('taskId');
    if (!this.taskIds.isValid(taskId)) {
      taskIdControl?.setValue(this.taskIds.create(serviceType, date, time));
    }
    this.jobCardForm.get('serviceType')?.valueChanges.subscribe((type) =>
      taskIdControl?.setValue(this.taskIds.withServiceType(taskIdControl.value, type))
    );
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
      for (const key of Object.keys(INITIAL_ROWS) as ListKey[]) {
        if (Array.isArray(draft[key])) {
          this.jobCardForm.setControl(key, this.createRows(key, draft[key].length));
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
