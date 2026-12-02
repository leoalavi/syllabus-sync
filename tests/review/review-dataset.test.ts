/**
 * The review dataset must be entirely synthetic: no real unit codes or
 * titles, no real people, and internally consistent.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  REVIEW_EMAIL_DOMAIN,
  REVIEW_PERSONAS,
  REVIEW_PUBLIC_EVENTS,
  buildPersonaRows,
  buildPublicEvents,
  sydneyAt,
} from '../../scripts/review/review-dataset.mjs';
import { buildings as BUILDINGS } from '@/features/map/lib/buildings';

const realUnits = readFileSync('data/mqUnitsData.ts', 'utf8');
const realCodes = new Set([...realUnits.matchAll(/\b([A-Z]{4}\d{4})\b/g)].map((m) => m[1]));
const realPrefixes = new Set([...realCodes].map((c) => c.slice(0, 4)));

describe('review dataset', () => {
  const units = REVIEW_PERSONAS.flatMap((p) => p.units);

  it('uses unit codes and prefixes that do not exist at the University', () => {
    expect(realCodes.size).toBeGreaterThan(1000);
    for (const unit of units) {
      expect(realCodes.has(unit.code), unit.code).toBe(false);
      expect(realPrefixes.has(unit.code.slice(0, 4)), unit.code).toBe(false);
    }
  });

  it('uses unit titles that are not University unit titles', () => {
    for (const unit of units) {
      expect(realUnits.includes(`'${unit.name}'`), unit.name).toBe(false);
      expect(realUnits.includes(`"${unit.name}"`), unit.name).toBe(false);
      expect(unit.description.startsWith('Fictional unit:'), unit.code).toBe(true);
    }
  });

  it('has three reviewer accounts on the review domain', () => {
    expect(REVIEW_PERSONAS.map((p) => p.email)).toEqual([
      `reviewer1@${REVIEW_EMAIL_DOMAIN}`,
      `reviewer2@${REVIEW_EMAIL_DOMAIN}`,
      `reviewer3@${REVIEW_EMAIL_DOMAIN}`,
    ]);
  });

  it('only uses building codes the app knows, so "Show location" works', () => {
    const known = new Set(BUILDINGS.map((b: { id: string }) => b.id));
    const used = [
      ...units.map((u) => u.building),
      ...REVIEW_PERSONAS.flatMap((p) => p.events.map((e) => e[3])),
      ...REVIEW_PUBLIC_EVENTS.map((e) => e[3]),
    ];
    for (const id of used.map(String)) expect(known.has(id), id).toBe(true);
  });

  it('builds rows that satisfy the database constraints', () => {
    const now = new Date('2026-12-07T01:00:00Z');
    for (const persona of REVIEW_PERSONAS) {
      const rows = buildPersonaRows(persona, '00000000-0000-4000-8000-000000000001', now);
      const codes = new Set(persona.units.map((u) => u.code));
      for (const d of rows.deadlines) {
        expect(codes.has(d.unit_code)).toBe(true);
        expect(['Assignment', 'Exam', 'Quiz', 'Presentation']).toContain(d.type);
        expect(['Low', 'Medium', 'High', 'Urgent']).toContain(d.priority);
      }
      for (const t of rows.todos) expect(['Low', 'Medium', 'High']).toContain(t.priority);
      for (const e of rows.events) {
        expect(['Career', 'Social', 'Academic', 'Free Food']).toContain(e.category);
        expect(e.end_at >= e.start_at).toBe(true);
      }
      for (const u of rows.units) expect(u.color).toMatch(/^#[0-9A-F]{6}$/i);
      for (const u of persona.units)
        for (const [day, s, e] of u.classes) {
          expect(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']).toContain(day);
          expect(s < e).toBe(true);
        }
      // Something to look at now: upcoming work within the next fortnight.
      const soon = rows.deadlines.filter(
        (d: { completed: boolean; due_date: string }) =>
          !d.completed && Date.parse(d.due_date) - now.getTime() < 14 * 86_400_000,
      );
      expect(soon.length).toBeGreaterThanOrEqual(2);
    }
    expect(buildPublicEvents(now)).toHaveLength(12);
  });

  it('places times in Sydney local time', () => {
    // 7 Dec 2026 is AEDT (UTC+11): 09:00 Sydney = 22:00 UTC the day before.
    expect(sydneyAt(new Date('2026-12-07T01:00:00Z'), 0, '09:00')).toBe('2026-12-06T22:00:00.000Z');
    // 1 Jul 2027 is AEST (UTC+10).
    expect(sydneyAt(new Date('2027-07-01T01:00:00Z'), 0, '09:00')).toBe('2027-06-30T23:00:00.000Z');
  });
});
