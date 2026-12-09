import { describe, expect, it } from 'vitest';
import { extractDominantLogoColor } from '../storefrontLogoPalette';

function pixels(...colors: number[][]): Uint8ClampedArray {
  return new Uint8ClampedArray(colors.flat());
}

describe('storefront logo palette analysis', () => {
  it('finds a prominent brand color while ignoring a white background', () => {
    const result = extractDominantLogoColor(
      pixels(
        [220, 20, 60, 255],
        [220, 20, 60, 255],
        [220, 20, 60, 255],
        [255, 255, 255, 255],
        [255, 255, 255, 255],
        [255, 255, 255, 255],
      ),
    );

    expect(result).toEqual({ color: '#DC143C', isChromatic: true });
  });

  it('recognizes a monochrome logo and ignores transparent pixels', () => {
    const result = extractDominantLogoColor(
      pixels(
        [20, 20, 20, 255],
        [20, 20, 20, 255],
        [255, 255, 255, 255],
        [0, 0, 0, 0],
      ),
    );

    expect(result).toEqual({ color: '#141414', isChromatic: false });
  });

  it('returns no palette when the image contains no visible brand colors', () => {
    const result = extractDominantLogoColor(
      pixels(
        [255, 255, 255, 255],
        [255, 255, 255, 255],
        [0, 0, 0, 0],
      ),
    );

    expect(result).toBeNull();
  });
});
