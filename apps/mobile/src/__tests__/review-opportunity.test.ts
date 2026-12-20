import { describe, expect, it } from '@jest/globals';

import { shouldRequestMeasurementReview, shouldRequestReturnVisitReview } from '@/services/review-opportunity';

describe('measurement review opportunity', () => {
  it('waits until the second newly saved measurement and asks at most once', () => {
    expect(shouldRequestMeasurementReview({ measurementCount: 1, reviewRequested: false, isNewMeasurement: true })).toBe(false);
    expect(shouldRequestMeasurementReview({ measurementCount: 2, reviewRequested: false, isNewMeasurement: true })).toBe(true);
    expect(shouldRequestMeasurementReview({ measurementCount: 3, reviewRequested: true, isNewMeasurement: true })).toBe(false);
  });

  it('does not treat edits or free-row replacements as a newly logged measurement', () => {
    expect(shouldRequestMeasurementReview({ measurementCount: 2, reviewRequested: false, isNewMeasurement: false })).toBe(false);
  });
});

describe('return visit review opportunity', () => {
  const base = { firstOpenedOn: '2026-12-01', today: '2026-12-03', reviewRequested: false, isFirstReveal: false };

  it('asks when the estimate is opened again on a later day', () => {
    expect(shouldRequestReturnVisitReview(base)).toBe(true);
  });

  it('never asks on the first day, on the first reveal, or twice', () => {
    expect(shouldRequestReturnVisitReview({ ...base, today: '2026-12-01' })).toBe(false);
    expect(shouldRequestReturnVisitReview({ ...base, isFirstReveal: true })).toBe(false);
    expect(shouldRequestReturnVisitReview({ ...base, reviewRequested: true })).toBe(false);
    expect(shouldRequestReturnVisitReview({ ...base, firstOpenedOn: null })).toBe(false);
  });
});
