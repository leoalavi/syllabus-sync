import { describe, expect, it } from 'vitest';
import { campusMapAttribution } from '@/features/map/lib/constants';

describe('campusMapAttribution', () => {
  it('is hidden until wording is configured', () => {
    expect(campusMapAttribution(undefined)).toBeUndefined();
    expect(campusMapAttribution('   ')).toBeUndefined();
  });

  it('shows the configured wording', () => {
    expect(campusMapAttribution('Campus map © Macquarie University')).toBe(
      'Campus map © Macquarie University',
    );
  });

  it('escapes HTML so the setting cannot inject markup into the map', () => {
    expect(campusMapAttribution('<img src=x onerror=alert(1)> & "q"')).toBe(
      '&lt;img src=x onerror=alert(1)&gt; &amp; &quot;q&quot;',
    );
  });
});
