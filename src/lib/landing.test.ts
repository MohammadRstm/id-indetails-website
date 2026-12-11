import { describe, expect, it } from 'vitest';
import { landingTags } from './landing';

describe('landingTags', () => {
  it('reads the three campaign tags of the landing address', () => {
    expect(landingTags('?utm_source=instagram&utm_medium=social&utm_campaign=hl-c12')).toEqual({
      source: 'instagram',
      medium: 'social',
      campaign: 'hl-c12',
    });
  });

  it('leaves out a tag that is missing or empty, and everything else of the address', () => {
    expect(landingTags('?utm_source=%20facebook%20&utm_medium=&q=villa&gclid=abc&utm_content=x')).toEqual({ source: 'facebook' });
    expect(landingTags('')).toEqual({});
  });

  it('cuts a tag that is too long', () => {
    expect(landingTags(`?utm_campaign=${'a'.repeat(150)}`).campaign).toHaveLength(100);
  });
});
