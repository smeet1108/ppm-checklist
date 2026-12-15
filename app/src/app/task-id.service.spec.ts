import { TaskIdService } from './task-id.service';

describe('TaskIdService', () => {
  const DATE = '2026-12-15';
  let service: TaskIdService;

  beforeEach(() => {
    localStorage.clear();
    service = new TaskIdService();
  });

  it('builds type, date, time, sequence and code', () => {
    const id = service.create('PM', DATE, '12:41');
    expect(id).toMatch(/^PM-20261215-1241\d\d-001-[0-9A-Z]{4}$/);
    expect(service.isValid(id)).toBe(true);
  });

  it('counts up within a day and restarts the next day', () => {
    const sequence = (date: string) => service.create('PM', date, '12:41').split('-')[3];
    expect([sequence(DATE), sequence(DATE), sequence('2026-12-16')]).toEqual(['001', '002', '001']);
  });

  it('changes only the prefix with the service type', () => {
    const id = service.create('PM', DATE, '12:41');
    expect(service.withServiceType(id, 'CM')).toBe(id.replace('PM', 'CM'));
    expect(service.withServiceType(id, 'Others')).toBe(id.replace('PM', 'OT'));
  });

  it('gives different IDs to devices opening a card in the same second', () => {
    const ids = Array.from({ length: 20 }, () => {
      localStorage.clear(); // a new device starts its own sequence
      return service.create('PM', DATE, '12:41');
    });
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('rejects the old fixed ID', () => {
    expect(service.isValid('PPM-2026-001245')).toBe(false);
  });
});
