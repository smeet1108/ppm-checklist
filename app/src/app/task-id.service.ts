import { Injectable } from '@angular/core';

const SEQUENCE_KEY = 'ppm-task-sequence';
const PREFIXES: Record<string, string> = { PM: 'PM', CM: 'CM', Others: 'OT' };
/** 32 characters without the look-alikes I, L, O and U. */
const CODE_CHARS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const CODE_LENGTH = 4;
const TASK_ID = /^[A-Z]{2}(-\d{8}-\d{6}-\d{3,}-[0-9A-Z]{4})$/;

/**
 * Creates task IDs such as PM-20261215-124130-001-K7QF: service type, date, time,
 * this device's sequence for the day, and a random code.
 *
 * Devices can't see each other's sequence without a server, so the sequence alone could
 * repeat. The random code keeps IDs apart when two cards are opened in the same second.
 */
@Injectable({ providedIn: 'root' })
export class TaskIdService {
  /** @param date yyyy-mm-dd @param time hh:mm, as stamped on the card */
  create(serviceType: string, date: string, time: string): string {
    const day = date.replaceAll('-', '');
    const seconds = String(new Date().getSeconds()).padStart(2, '0');
    const sequence = String(this.nextSequence(day)).padStart(3, '0');
    return [
      this.prefixOf(serviceType), day, time.replace(':', '') + seconds, sequence, this.randomCode()
    ].join('-');
  }

  /** The same ID under another service type, so changing the type doesn't use up a number. */
  withServiceType(taskId: string, serviceType: string): string {
    return taskId.replace(TASK_ID, `${this.prefixOf(serviceType)}$1`);
  }

  isValid(taskId: unknown): boolean {
    return typeof taskId === 'string' && TASK_ID.test(taskId);
  }

  private prefixOf(serviceType: string): string {
    return PREFIXES[serviceType] ?? PREFIXES['Others'];
  }

  private nextSequence(day: string): number {
    try {
      const saved = JSON.parse(localStorage.getItem(SEQUENCE_KEY) ?? '{}');
      const next = saved.day === day ? saved.last + 1 : 1;
      localStorage.setItem(SEQUENCE_KEY, JSON.stringify({ day, last: next }));
      return next;
    } catch (err) {
      // Storage can be blocked; the random code still keeps the ID unique.
      console.error('Reading the task sequence failed', err);
      return 1;
    }
  }

  private randomCode(): string {
    const bytes = crypto.getRandomValues(new Uint8Array(CODE_LENGTH));
    return Array.from(bytes, (byte) => CODE_CHARS[byte % CODE_CHARS.length]).join('');
  }
}
