import { sites, inventions } from './flight.js';

export const saveKey = 'salvage-planet:1';
export const countPlans = mask => (mask & 1) + ((mask >> 1) & 1) + ((mask >> 2) & 1);

export class Logbook {
  constructor(data) {
    this.plans = sites.map((_, i) => (data?.plans?.[i] ?? 0) & 7);
    this.built = new Set(inventions.flat().filter(name => data?.built?.includes?.(name)));
  }

  get cleared() {
    const first = this.plans.indexOf(0);
    return first < 0 ? sites.length : first;
  }

  get total() {
    return this.plans.reduce((n, mask) => n + countPlans(mask), 0);
  }

  deliver(site, machine, plans) {
    this.plans[site] |= plans;
    this.built.add(machine);
  }

  save() {
    try {
      const saved = Logbook.load();
      saved.plans.forEach((mask, i) => { this.plans[i] |= mask; });
      for (const name of saved.built) this.built.add(name);
      localStorage.setItem(saveKey, JSON.stringify({ plans: this.plans, built: [...this.built] }));
    } catch {
      // Keep the current expedition playable when storage is unavailable.
    }
  }

  static load() {
    try {
      return new Logbook(JSON.parse(localStorage.getItem(saveKey)));
    } catch {
      return new Logbook();
    }
  }
}
