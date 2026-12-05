/**
 * Shared data model. Everything here is persisted in chrome.storage.local
 * (resume file bytes live in IndexedDB, see resumes.ts).
 */

export type NoticePeriod = '' | 'immediate' | '15' | '30' | '45' | '60' | '90' | '120' | 'serving';
export type YesNo = '' | 'Yes' | 'No';

export interface Personal {
  first_name: string;
  middle_name: string;
  last_name: string;
  /** Optional override; when empty the engine composes first + middle + last. */
  full_name: string;
  preferred_name: string;
  date_of_birth: string; // YYYY-MM-DD
  gender: string;
  marital_status: string;
  nationality: string;
  fathers_name: string;
}

export interface Contact {
  email: string;
  phone_country_code: string;
  phone: string;
  alternate_phone: string;
  current_city: string;
  current_state: string;
  country: string;
  address_line1: string;
  address_line2: string;
  pincode: string;
  hometown: string;
  permanent_address: string;
  linkedin_url: string;
  github_url: string;
  portfolio_url: string;
}

export interface Experience {
  current_company: string;
  current_designation: string;
  total_experience_years: string;
  relevant_experience_years: string;
  current_industry: string;
  skills: string;
}

export const EDU_LEVELS = ['10th', '12th', 'Diploma', "Bachelor's", "Master's", 'PhD', 'Other'] as const;
export type EduLevel = (typeof EDU_LEVELS)[number];

export interface Education {
  level: EduLevel | string;
  degree: string;
  specialization: string;
  institution: string;
  board_university: string;
  year_of_passing: string;
  score_type: 'Percentage' | 'CGPA' | string;
  /** "marks": percentage or CGPA value */
  score_value: string;
  cgpa_scale: string;
}

export interface Compensation {
  /** All amounts in lakhs per annum (LPA); the engine converts per field. */
  current_ctc_lpa: string;
  current_fixed_lpa: string;
  current_variable_lpa: string;
  expected_ctc_lpa: string;
  expected_ctc_negotiable: YesNo;
}

export interface Notice {
  notice_period: NoticePeriod;
  last_working_day: string;
  notice_negotiable: YesNo;
  offer_in_hand: YesNo;
}

export interface Preferences {
  willing_to_relocate: YesNo;
  preferred_locations: string[];
  work_mode: string;
  office_ok: YesNo;
  shift_ok: YesNo;
  night_shift_ok: YesNo;
  travel_ok: YesNo;
  contract_ok: YesNo;
}

export interface Screening {
  work_authorized_india: YesNo;
  requires_sponsorship: YesNo;
  how_heard: string;
  disability: string;
  over_18: YesNo;
  background_check_ok: YesNo;
  previously_employed_here: YesNo;
  relatives_at_company: YesNo;
}

export interface Profile {
  personal: Personal;
  contact: Contact;
  experience: Experience;
  education: Education[];
  compensation: Compensation;
  notice: Notice;
  preferences: Preferences;
  screening: Screening;
  /** Default text for cover-letter boxes; always shown amber for review. */
  default_cover_letter: string;
  /** Catalog key → answer, for anything not covered above (pan_number, ...). */
  extra: Record<string, string>;
}

export const QA_TYPES = ['text', 'textarea', 'select', 'radio', 'checkbox', 'combobox', 'number', 'date'] as const;
export type QaType = (typeof QA_TYPES)[number];

export interface QaEntry {
  id: string;
  label_variants: string[];
  answer: string;
  type: QaType;
}

export interface LogEntry {
  id: string;
  /** origin + path (+ job-id params), no tracking query, no hash */
  url: string;
  domain: string;
  title: string;
  date: string; // ISO timestamp
  filled: number;
}

/** Metadata only; the file bytes are in IndexedDB under the same id. */
export interface ResumeMeta {
  id: string;
  name: string;
  fileName: string;
  size: number;
  type: string;
  addedAt: string;
}

export const MAX_RESUMES = 3;
export const DAILY_PACE_LIMIT = 35;

/** chrome.storage.local keys */
export const STORE = {
  profile: 'jaf_profile',
  qa: 'jaf_qa_bank',
  log: 'jaf_log',
  resumes: 'jaf_resumes',
  /** domain → resume id last chosen there */
  resumeByDomain: 'jaf_resume_by_domain',
} as const;

/** Export file format (Backup). Resume bytes are not included. */
export interface BackupFile {
  format: 'job-autofill-india';
  version: 2;
  exported_at: string;
  profile: Profile;
  qa_bank: QaEntry[];
}
