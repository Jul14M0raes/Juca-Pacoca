import { describe, expect, it } from 'vitest';
import { todayISO } from '../dates';
import { setServerTimeZone, TIME_ZONE } from './tz';

describe('fuso do servidor', () => {
  it('21h em Porto Velho (01h UTC do dia seguinte) ainda é hoje', () => {
    process.env.TZ = 'UTC';
    setServerTimeZone();
    expect(process.env.TZ).toBe(TIME_ZONE);
    expect(todayISO(new Date('2026-12-14T01:00:00Z'))).toBe('2026-12-13');
  });
});
