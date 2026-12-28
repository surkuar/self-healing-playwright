export type Treatment = 'T0' | 'T1' | 'T2' | 'T3' | 'T4';

/** What the test intends to do with the element. Drives the T4 governance rule. */
export type Purpose = 'action' | 'assert';

/** A locator as written in the page object. Legacy suites usually only have a CSS selector. */
export interface LocatorSpec {
  key: string;          // logical name, e.g. "placeOrder"
  css: string;          // primary (brittle) selector
  purpose: Purpose;     // 'assert' = the element is the subject of an expect()
}

/** Element fingerprint captured in the browser (see in-page.ts). Never contains input values. */
export interface Fingerprint {
  tag: string;
  id: string;
  name: string;
  type: string;
  classes: string[];
  testid: string;
  role: string;
  accName: string;
  text: string;
  placeholder: string;
  neighbor: string;
  x: number; y: number; w: number; h: number;
  css: string;          // unique CSS path to this element in the page it was captured from
}

export type Outcome = 'primary' | 'healed' | 'abstained' | 'failed';

export interface HealEvent {
  ts: string;
  treatment: Treatment;
  variant: string;
  test: string;
  key: string;
  purpose: Purpose;
  oldCss: string;
  outcome: Exclude<Outcome, 'primary'>;
  strategy?: string;     // e.g. "T1:testid", "T2:similarity", "T3:llm"
  newCss?: string;
  confidence?: number;
  detail?: string;
}
