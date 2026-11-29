export type Role = string;

export type FieldState = 'empty' | 'filled' | 'chosen' | 'not chosen';

export interface PageElement {
  id: number;
  role: Role;
  label: string;
  href?: string;
  state?: FieldState;
  form?: number;
  inside?: number;
}

export interface GuideAnswer {
  element_id: number;
  label: string;
  say: string;
  sure: number;
  finished: boolean;
}

export type Source = 'on_device' | 'in_cloud' | 'family' | 'name_match';

export type EscalationReason = 'unsure' | 'label_mismatch' | 'not_found' | 'user_rejected' | 'no_device_model' | 'cloud_disagreed';

export interface Step {
  finished?: boolean;
  element: PageElement;
  say: string;
  source: Source;
  escalation?: EscalationReason;
  ms: number;
}

export function clickableOnly(page: PageSnapshot): PageSnapshot {
  return { ...page, elements: page.elements.filter((e) => e.role !== 'heading') };
}

export interface PageSnapshot {
  title: string;
  url: string;
  heading?: string;
  text?: string;
  elements: PageElement[];
}
