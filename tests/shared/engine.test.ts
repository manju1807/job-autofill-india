/** Engine unit tests (ported from the vanilla extension's 24 node:test cases). */
import { expect, test } from 'vitest';
import * as F from '@/shared/format';
import * as M from '@/shared/matching';
import * as Pr from '@/shared/profile';
import { pageKey } from '@/shared/url';
import type { QaEntry } from '@/shared/types';

const J = { ...M, ...F, ...Pr, pageKey };
const expectEq = (a: unknown, b: unknown): void => expect(a).toBe(b);
const expectNot = (a: unknown, b: unknown): void => expect(a).not.toBe(b);
const expectDeep = (a: unknown, b: unknown): void => expect(a).toEqual(b);
const expectOk = (v: unknown): void => expect(v).toBeTruthy();
/** value of an 'ok' decision */
const okCand = (d: M.Decision): M.Candidate => {
  if (d.status !== 'ok') throw new Error(`expected ok, got ${d.status}`);
  return d.cand;
};

const P = J.mergeProfile({
  personal: { first_name: 'Asha', middle_name: 'K', last_name: 'Rao', date_of_birth: '1996-04-09', gender: 'Female' },
  contact: { email: 'asha@example.com', phone: '9876543210', phone_country_code: '+91', current_city: 'Bengaluru' },
  experience: { current_company: 'Acme', current_designation: 'SDE 2', total_experience_years: '4.5' },
  education: [
    { level: '10th', degree: 'SSC', board_university: 'CBSE', year_of_passing: '2012', score_type: 'Percentage', score_value: '91.2' },
    { level: "Bachelor's", degree: 'B.Tech', specialization: 'CSE', institution: 'NIT Trichy', year_of_passing: '2018', score_type: 'CGPA', score_value: '8.4', cgpa_scale: '10' },
  ],
  compensation: { current_ctc_lpa: '12.5', current_fixed_lpa: '11', current_variable_lpa: '1.5', expected_ctc_lpa: '18' },
  notice: { notice_period: '30' },
  preferences: { willing_to_relocate: 'Yes', preferred_locations: ['Bengaluru', 'Hyderabad'] },
  screening: { how_heard: 'LinkedIn' },
});

test('normalize lowercases and strips punctuation/asterisks', () => {
  expectEq(J.normalize('  Current CTC (in LPA)*: '), 'current ctc in lpa');
  expectEq(J.normalize('E-mail Address *'), 'e mail address');
});

test('core applies synonyms and drops filler words', () => {
  expectEq(J.core(J.normalize('What is your Mobile Number?')), J.core(J.normalize('Phone number')));
  expectEq(J.core(J.normalize('Present salary')), J.core(J.normalize('current CTC')));
});

test('levenshtein ratio', () => {
  expectEq(J.levRatio('abc', 'abc'), 1);
  expectOk(J.levRatio('notice period', 'notice periood') >= 0.9);
  expectOk(J.levRatio('first name', 'last name') < 0.8);
});

test('similarity: exact > synonym > containment-with-hints > fuzzy', () => {
  const s = (a: string, b: string) => J.similarity(J.normalize(a), J.normalize(b));
  expectEq(s('Notice Period', 'notice period'), 1);
  expectOk(s('Mobile No', 'Phone Number') >= 0.95);
  expectOk(s('Current CTC in lakhs', 'Current CTC') >= 0.85);
  expectOk(s('Years of experience with React', 'Total years of experience') < 0.8);
  expectOk(s('First name', 'Last name') < 0.8);
});

test('label matching resolves profile values', () => {
  const m = (label: string) => J.decide(J.candidatesFor(label, P, []));
  expectEq(okCand(m('First Name')).value, 'Asha');
  expectEq(okCand(m('Last name *')).value, 'Rao');
  expectEq(okCand(m('Full Name')).value, 'Asha K Rao');
  expectEq(okCand(m('Email address')).value, 'asha@example.com');
  expectEq(okCand(m('What is your current CTC?')).key, 'current_ctc');
  expectEq(okCand(m('Expected CTC (in LPA)')).key, 'expected_ctc');
  expectEq(okCand(m('Notice period (in days)')).key, 'notice_period');
  expectEq(okCand(m('Total years of experience')).key, 'total_experience_years');
  expectEq(okCand(m('Are you willing to relocate?')).value, 'Yes');
  expectEq(okCand(m('How did you hear about us?')).value, 'LinkedIn');
  expectEq(m('Why do you want to join us?').status, 'none');
});

test('qa bank answers are used and beat fuzzy profile matches', () => {
  const qa = [{ id: 'q1', label_variants: ['Are you comfortable working from office 5 days a week?'], answer: 'Yes', type: 'radio' }];
  const d = J.decide(J.candidatesFor('Are you comfortable working from office 5 days a week', P, qa as QaEntry[]));
  expectEq(d.status, 'ok');
  expectEq(okCand(d).value, 'Yes');
});

test('two different saved answers with high scores => ambiguous, not filled', () => {
  const qa = [
    { id: 'p1', label_variants: ['Preferred location'], answer: 'Pune', type: 'text' },
    { id: 'p2', label_variants: ['Preferred location'], answer: 'Chennai', type: 'text' },
  ];
  expectEq(J.decide(J.candidatesFor('Preferred location', P, qa as QaEntry[])).status, 'ambiguous');
});

test('CTC rendering follows label/placeholder hints', () => {
  expectEq(J.formatCtc(12.5, 'current ctc in lpa', 'text'), '12.5');
  expectEq(J.formatCtc(12.5, 'current ctc in lakhs', 'text'), '12.5');
  expectEq(J.formatCtc(12.5, 'monthly salary', 'text'), '104167');
  expectEq(J.formatCtc(12.5, 'current ctc per annum inr', 'text'), '1250000');
  expectEq(J.formatCtc(12.5, 'current ctc', 'number'), '1250000');
  expectEq(J.formatCtc(12.5, 'current ctc e g 1500000', 'text'), '1250000');
  expectEq(J.formatCtc(12.5, 'current ctc e g 15', 'text'), '12.5');
  expectEq(J.formatCtc(12.5, 'current ctc', 'text'), '12.5 LPA');
});

test('notice period text rendering', () => {
  expectEq(J.renderNotice({ days: 30, serving: false, lwd: '' }, 'notice period in days', 'text'), '30');
  expectEq(J.renderNotice({ days: 60, serving: false, lwd: '' }, 'notice period months', 'text'), '2');
  expectEq(J.renderNotice({ days: 30, serving: false, lwd: '' }, 'notice period', 'text'), '30 days');
  expectEq(J.renderNotice({ days: 0, serving: false, lwd: '' }, 'notice period', 'text'), 'Immediate');
});

test('notice period snaps UP to the nearest option bucket', () => {
  const o1 = ['Immediate', '15 days', '30 days', '45 days', '60 days', '90 days', 'Already Serving Notice'];
  expectEq(o1[J.pickNotice({ days: 20, serving: false }, o1)], '30 days');
  expectEq(o1[J.pickNotice({ days: 0, serving: false }, o1)], 'Immediate');
  expectEq(o1[J.pickNotice({ days: 25, serving: true }, o1)], 'Already Serving Notice');
  const o2 = ['Immediate Joiner', 'Within 30 days', '30-60 Days', '60-90 Days'];
  expectEq(o2[J.pickNotice({ days: 45, serving: false }, o2)], '30-60 Days');
  const o3 = ['15 Days or less', '1 Month', '2 Months', '3 Months', 'More than 3 Months'];
  expectEq(o3[J.pickNotice({ days: 60, serving: false }, o3)], '2 Months');
  expectEq(o3[J.pickNotice({ days: 120, serving: false }, o3)], 'More than 3 Months');
});

test('experience buckets', () => {
  const o = ['0-2', '2-3', '3-4', '5-7', '7+'];
  expectEq(o[J.pickRange(4.5, o)], '3-4');
  expectEq(o[J.pickRange(8, o)], '7+');
  const o2 = ['Fresher', '1-3 years', '3-5 years', '5+ years'];
  expectEq(o2[J.pickRange(4.5, o2)], '3-5 years');
});

test('generic option picking', () => {
  expectEq(J.pickOption('30', ['Select', '15 days', '30 days']), 2);
  expectEq(J.pickOption('Yes', ['No', 'Yes, I am willing']), 1);
  expectEq(J.pickOption('Male', ['Female', 'Male', 'Prefer not to say']), 1);
  expectEq(J.pickOption('LinkedIn', ['Naukri', 'LinkedIn (Job Posting)', 'Referral']), 1);
  expectEq(J.pickOption('+91', ['United States (+1)', 'India (+91)']), 1);
  expectEq(J.pickOption('Bengaluru', ['Chennai', 'Pune']), -1);
  expectEq(J.pickOption('B.Tech', ['Currently pursuing or Completed M.Tech/M.S./Ph.D. in AI/ML/CS', 'Currently pursuing or completed Bachelor’s in AI/ML/CS', 'Other']), 1);
  expectEq(J.pickOption('MBA', ["Bachelor's degree", "Master's degree"]), 1);
});

test('date formatting by hint', () => {
  expectEq(J.formatDate('1996-04-09', '', 'date'), '1996-04-09');
  expectEq(J.formatDate('1996-04-09', 'DD/MM/YYYY', 'text'), '09/04/1996');
  expectEq(J.formatDate('1996-04-09', 'mm-dd-yyyy', 'text'), '04-09-1996');
  expectEq(J.formatDate('1996-04-09', 'date of birth', 'text'), '09/04/1996');
});

test('phone formatting', () => {
  expectEq(J.formatPhone('+91', '9876543210', 'phone number', ''), '9876543210');
  expectEq(J.formatPhone('+91', '9876543210', 'phone number with country code', ''), '+91 9876543210');
  expectEq(J.formatPhone('+91', '9876543210', 'phone', '+91 98xxxxxxxx'), '+91 9876543210');
});

test('education resolvers', () => {
  expectEq(J.resolveKey('class_10_score', P)?.value, '91.2');
  expectEq(J.resolveKey('education[].institution', P)?.value, 'NIT Trichy');
  expectEq(J.resolveKey('highest_qualification', P)?.value, 'B.Tech');
});

test('learnAnswer adds a new entry, then a variant, and removes conflicting labels', () => {
  let qa = J.learnAnswer([], 'Are you open to night shifts?', 'No', 'radio');
  expectEq(qa.length, 1);
  qa = J.learnAnswer(qa, 'Are you open to night shift?', 'No', 'radio');
  expectEq(qa.length, 1);
  expectEq(qa[0].label_variants.length, 2);
  qa = J.learnAnswer(qa, 'Are you open to night shifts?', 'Yes', 'radio');
  expectEq(qa.length, 2);
  expectOk(!qa[0].label_variants.map(J.normalize).includes(J.normalize('Are you open to night shifts?')));
  // the learned answer now wins with no ambiguity
  expectEq(okCand(J.decide(J.candidatesFor('Are you open to night shifts?', P, qa))).value, 'Yes');
});

test('"Country" resolves to the country, not ambiguous with phone code', () => {
  const d = J.decide(J.candidatesFor('Country', J.mergeProfile({ contact: { country: 'India', phone_country_code: '+91' } }), []));
  expectEq(d.status, 'ok');
  expectEq(okCand(d).value, 'India');
});

test('long labels match sentence by sentence', () => {
  const label = 'As part of our commitment to creating a diverse and inclusive workplace, we invite you to voluntarily disclose your gender. This information will not be used for hiring decisions.';
  const d = J.decide(J.candidatesFor(label, P, []));
  expectEq(d.status, 'ok');
  expectEq(okCand(d).value, 'Female');
});

test('date-format hints in labels do not block matching', () => {
  expectEq(okCand(J.decide(J.candidatesFor('Date of Birth (DD/MM/YYYY)', P, []))).key, 'date_of_birth');
});

test('pageKey strips query and hash', () => {
  expectEq(J.pageKey('https://jobs.lever.co/acme/123/apply?lever-source=x#top'), 'https://jobs.lever.co/acme/123/apply');
  expectEq(J.pageKey('https://a.com/x/'), 'https://a.com/x');
});

test('profile import validation', () => {
  expectEq(J.validateImport({ profile: {} }).ok, true);
  expectEq(J.validateImport({ foo: 1 }).ok, false);
  expectEq(J.validateImport({ profile: {}, qa_bank: [{ label_variants: 'x' }] }).ok, false);
});

test('pageKey keeps job-identifying params only', () => {
  expectEq(J.pageKey('https://boards.greenhouse.io/embed/job_app?token=123&utm_source=x'), 'https://boards.greenhouse.io/embed/job_app?token=123');
  expectEq(J.pageKey('https://acme.com/careers?gh_jid=42&gh_src=abc'), 'https://acme.com/careers?gh_jid=42');
  expectNot(J.pageKey('https://www.linkedin.com/jobs/search/?currentJobId=1'), J.pageKey('https://www.linkedin.com/jobs/search/?currentJobId=2'));
});

test('mergeProfile drops non-scalar leaves, unknown sections and prototype keys', () => {
  const evil = JSON.parse('{"personal":{"first_name":{"x":1},"last_name":"Rao","bogus":"y"},"extra":{"__proto__":"p","pan_number":"ABCDE1234F","bad key!":"z","obj":{"a":1}},"education":[{"degree":"B.Tech","hack":"x"}],"preferences":{"preferred_locations":["Pune",{"a":1}]}}');
  const m = J.mergeProfile(evil);
  expectEq(m.personal.first_name, '');
  expectEq(m.personal.last_name, 'Rao');
  expectEq('bogus' in m.personal, false);
  expectDeep(Object.keys(m.extra), ['pan_number']);
  expectEq(Object.getPrototypeOf(m.extra), Object.prototype);
  expectEq(m.education[0].degree, 'B.Tech');
  expectEq('hack' in m.education[0], false);
  expectDeep(m.preferences.preferred_locations, ['Pune']);
});

test('sanitizeQaBank caps sizes and coerces types', () => {
  const qa = J.sanitizeQaBank([
    { label_variants: ['Q1', { x: 1 }], answer: 'A', type: 'evil' },
    { label_variants: [], answer: 'B' },
    { label_variants: ['Q3'], answer: 'x'.repeat(9000), type: 'radio' },
  ]);
  expectEq(qa.length, 2);
  expectDeep({ ...qa[0], id: undefined }, { id: undefined, label_variants: ['Q1'], answer: 'A', type: 'text' });
  expectOk(typeof qa[0].id === 'string' && qa[0].id.length > 0);
  expectEq(qa[1].answer.length, 5000);
  expectEq(qa[1].type, 'radio');
  expectEq(J.validateImport({ profile: {}, qa_bank: new Array(2001).fill({ label_variants: ['q'], answer: 'a' }) }).ok, false);
});
