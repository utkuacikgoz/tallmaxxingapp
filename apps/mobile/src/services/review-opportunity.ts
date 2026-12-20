/** Only a newly saved measurement advances the engagement milestone. */
export function shouldRequestMeasurementReview(input: {
  measurementCount: number;
  reviewRequested: boolean;
  isNewMeasurement: boolean;
}): boolean {
  return input.measurementCount >= 2 && !input.reviewRequested && input.isNewMeasurement;
}

/**
 * Free users never log a second measurement, so the measurement milestone never reaches them.
 * Coming back on a later day to look at the estimate again is their success moment. Never on the
 * first reveal, where the soft paywall may follow.
 */
export function shouldRequestReturnVisitReview(input: {
  firstOpenedOn: string | null;
  today: string;
  reviewRequested: boolean;
  isFirstReveal: boolean;
}): boolean {
  if (input.reviewRequested || input.isFirstReveal || !input.firstOpenedOn) return false;
  return input.today > input.firstOpenedOn;
}
