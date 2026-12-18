import { describe, it, expect } from 'vitest';
import { getTierProgress } from './useTierProgress';

describe('getTierProgress', () => {
  it('computes MEMBER progress toward INSIDER (0..100)', () => {
    expect(getTierProgress(0, 'MEMBER')).toEqual({ percentage: 0, nextTier: 'INSIDER' });
    expect(getTierProgress(50, 'MEMBER')).toEqual({ percentage: 50, nextTier: 'INSIDER' });
    expect(getTierProgress(100, 'MEMBER')).toEqual({ percentage: 100, nextTier: 'INSIDER' });
  });

  it('computes INSIDER progress toward ARTISAN (100..350)', () => {
    expect(getTierProgress(100, 'INSIDER')).toEqual({ percentage: 0, nextTier: 'ARTISAN' });
    expect(getTierProgress(225, 'INSIDER')).toEqual({ percentage: 50, nextTier: 'ARTISAN' });
    expect(getTierProgress(350, 'INSIDER')).toEqual({ percentage: 100, nextTier: 'ARTISAN' });
  });

  it('computes ARTISAN progress toward CONNOISSEUR (350..750)', () => {
    expect(getTierProgress(350, 'ARTISAN')).toEqual({ percentage: 0, nextTier: 'CONNOISSEUR' });
    expect(getTierProgress(550, 'ARTISAN')).toEqual({ percentage: 50, nextTier: 'CONNOISSEUR' });
  });

  it('computes CONNOISSEUR progress toward PATRON (750..1500)', () => {
    expect(getTierProgress(750, 'CONNOISSEUR')).toEqual({ percentage: 0, nextTier: 'PATRON' });
    expect(getTierProgress(1125, 'CONNOISSEUR')).toEqual({ percentage: 50, nextTier: 'PATRON' });
  });

  it('returns 100% and null nextTier for PATRON', () => {
    expect(getTierProgress(1500, 'PATRON')).toEqual({ percentage: 100, nextTier: null });
    expect(getTierProgress(99999, 'PATRON')).toEqual({ percentage: 100, nextTier: null });
  });

  it('clamps below-floor and above-ceiling values to [0, 100]', () => {
    expect(getTierProgress(50, 'INSIDER').percentage).toBe(0);
    expect(getTierProgress(500, 'INSIDER').percentage).toBe(100);
    expect(getTierProgress(-10, 'MEMBER').percentage).toBe(0);
  });

  it('defaults unknown tier names to MEMBER bounds', () => {
    expect(getTierProgress(25, 'UNKNOWN')).toEqual({ percentage: 25, nextTier: 'INSIDER' });
  });
});
