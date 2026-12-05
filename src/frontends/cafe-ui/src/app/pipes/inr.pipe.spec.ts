import { InrPipe, formatInr } from './inr.pipe';

describe('InrPipe', () => {
  it('hides .00 and keeps real paise', () => {
    expect(formatInr(40)).toBe('₹40');
    expect(formatInr(60.5)).toBe('₹60.50');
    expect(formatInr(1250)).toBe('₹1,250');
  });

  it('treats null as zero', () => {
    expect(new InrPipe().transform(null)).toBe('₹0');
  });
});
