import { describe, expect, it } from 'vitest';
import { mqUnitsData } from '@/data/mqUnitsData';
import { getMQUnitByCode, searchMQUnits } from '@/data/mqUnits';

// The unit list ships to every visitor's browser. It must carry only short,
// publicly listed facts plus a handbook link, never handbook prose such as
// descriptions or prerequisites (see docs/data-sources.md).
const ALLOWED_FIELDS = [
  'code',
  'title',
  'creditPoints',
  'level',
  'school',
  'unitType',
  'handbookUrl',
];

describe('bundled Macquarie unit list', () => {
  it('keeps the full unit list', () => {
    expect(mqUnitsData.length).toBeGreaterThan(2000);
  });

  it('contains only the approved minimal fields', () => {
    const extra = new Set<string>();
    for (const unit of mqUnitsData) {
      for (const key of Object.keys(unit)) if (!ALLOWED_FIELDS.includes(key)) extra.add(key);
    }
    expect([...extra]).toEqual([]);
  });

  it('links every unit to the official Course Handbook', () => {
    const offsite = mqUnitsData.filter(
      (u) => !u.handbookUrl.startsWith('https://coursehandbook.mq.edu.au/'),
    );
    expect(offsite).toEqual([]);
  });

  it('still supports lookup by code and search by code or title', () => {
    const first = mqUnitsData[0];
    expect(getMQUnitByCode(first.code.toLowerCase())?.title).toBe(first.title);
    expect(searchMQUnits(first.code, 5)[0]?.code).toBe(first.code);
    const word = first.title.split(' ').find((w) => w.length > 5)!;
    expect(searchMQUnits(word, 50).some((u) => u.code === first.code)).toBe(true);
  });
});
