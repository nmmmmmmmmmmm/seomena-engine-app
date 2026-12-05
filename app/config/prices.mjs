// Price list v3.1. Frozen until 14 Jan 2027: change the numbers here (and only here) after that date.
export const PRICES = {
  version: '3.1',
  frozenUntil: '2027-01-14',
  currency: 'JOD',
  setup: { label: 'Google profile setup', once: 39, days: 3 },
  plans: [
    { id: 'local', label: 'Local', monthly: 200, intro: 160, introMonths: 3 },
    { id: 'growth', label: 'Growth', monthly: 350 },
    { id: 'complete', label: 'Complete', monthly: 500 },
  ],
  yearlyContract: false,
};
