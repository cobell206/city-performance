const EPSILON = 1e-9;
const STEPS = [1, 2, 5, 10];
export const STEPS_WITH_HALVES = [1, 2, 2.5, 5, 10];

export function scale(min, max, intervals, steps = STEPS) {
  const target = Math.max(max - min, EPSILON) / intervals;
  const power = 10 ** Math.floor(Math.log10(target));
  const step = steps.find((unit) => unit * power >= target * 0.999) * power;
  return {
    min: Math.floor(min / step + EPSILON) * step,
    max: Math.ceil(max / step - EPSILON) * step,
    step,
  };
}

export function zeroBasedScale(peak, intervals) {
  const target = peak / intervals;
  const power = Math.pow(10, Math.floor(Math.log10(target)));
  const ratio = target / power;
  const step = STEPS.find((unit) => ratio <= unit) * power;
  return { step, maximum: Math.ceil(peak / step) * step };
}

export function ticks({ min, max, step }) {
  const values = [];
  for (let value = min; value <= max + step * 1e-6; value += step) {
    values.push(Math.round(value * 1e6) / 1e6);
  }
  return values;
}

const SALARY_TICKS = [100, 300, 1000, 3000, 10000, 30000];
const SPENDING_TICKS = [1e3, 1e4, 1e5, 1e6, 1e7];

export function salaryTicks(logMaximum) {
  return SALARY_TICKS.filter((value) => Math.log10(value) < logMaximum);
}

export function spendingTicks(logMaximum) {
  return SPENDING_TICKS.filter((value) => Math.log10(value) < logMaximum);
}
