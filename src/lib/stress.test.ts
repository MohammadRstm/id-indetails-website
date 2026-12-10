import { describe, expect, it } from 'vitest';
import { plainText, stressParts } from './stress';

describe('stressParts', () => {
  it('stresses the words between two stars on each side', () => {
    expect(stressParts('**38 private villas** in Medyar, **with pools**.')).toEqual([
      { text: '38 private villas', stressed: true },
      { text: ' in Medyar, ', stressed: false },
      { text: 'with pools', stressed: true },
      { text: '.', stressed: false },
    ]);
  });

  it('leaves a text without stress as it is', () => {
    expect(stressParts('A family villa.\n\nBuilt in stone.')).toEqual([{ text: 'A family villa.\n\nBuilt in stone.', stressed: false }]);
  });

  it('keeps unpaired stars as typed', () => {
    expect(stressParts('5** stars')).toEqual([{ text: '5** stars', stressed: false }]);
  });
});

describe('plainText', () => {
  it('drops the stress marks', () => {
    expect(plainText('**38 private villas** in Medyar')).toBe('38 private villas in Medyar');
  });
});
