/** One place for legal details. Change these two lines when the company is registered and the email exists. */
export const SUPPORT_EMAIL = 'support@your-domain.example';
export const COMPANY_NAME = 'DEDRO (company registration in progress)';
export const LEGAL_UPDATED = '13 December 2026';

export type Section = { title: string; body: string[] };

export const PRIVACY: Section[] = [
  { title: 'Who we are', body: [`${COMPANY_NAME} runs the DEDRO app. Contact: ${SUPPORT_EMAIL}.`] },
  { title: 'What we collect', body: [
    'Account: your name, email and password (stored hashed by our login provider, never readable by us).',
    'Profile and activity: username, photo, college or work details you add, posts, ideas, comments, messages, follows, applications, portfolio records.',
    'Wallet (demo): your full name for demo KYC and your practice transactions. DEDRO never asks for or stores bank account numbers, card numbers, Aadhaar, PAN or other ID numbers.',
    'Location: only when you tap "near me". It is used on the spot to sort nearby businesses and is not stored.',
    'Camera: only on the Scan QR screen, to read a code. Nothing is recorded or saved.',
    'Support: messages you send us.',
  ] },
  { title: 'Why we use it', body: [
    'To run the app: show your profile, posts and messages, match you with businesses and jobs, and keep your demo wallet balance correct.',
    'To keep people safe: detect spam, handle reports, and enforce the community rules.',
    'We do not sell your data and we do not show third-party ads based on it.',
  ] },
  { title: 'Who else handles your data', body: [
    'Supabase hosts our database, login and file storage.',
    'Render hosts the website version.',
    'Google Gemini receives the text you type into AI Mode or AI Poster to produce an answer. Do not type private details there.',
    'Cloudflare Turnstile checks that sign-ups are not bots.',
  ] },
  { title: 'How long we keep it', body: ['While your account exists. When you use Delete account, your profile, posts, messages, applications, portfolio records and company listings are deleted. Some safety or legal records may be kept for a limited time where the law requires.'] },
  { title: 'Your choices and rights', body: [
    'You can edit your profile, delete your posts, and delete your account from Settings.',
    `You can ask us what we hold about you, or ask for a correction or deletion, by writing to ${SUPPORT_EMAIL}. We aim to reply within 30 days.`,
  ] },
  { title: 'Children', body: ['DEDRO is for people aged 18 and above. Wallet, investing and payments are only for adults.'] },
  { title: 'Security', body: ['Data travels over encrypted connections. Access to data is controlled in the database itself, so one user cannot read another user\'s private data. No system is perfectly secure; if we learn of a breach affecting you we will tell you.'] },
  { title: 'Changes', body: ['If we change this policy in a way that matters, we will tell you in the app. The date at the top shows the latest version.'] },
];

export const TERMS: Section[] = [
  { title: 'Using DEDRO', body: ['You must be 18 or older. Give true information and keep your login private. You are responsible for what you post.'] },
  { title: 'What DEDRO is', body: [
    'DEDRO helps students and people discover companies, find work, share ideas and build a portfolio.',
    'Right now the wallet uses DEMO money for practice. Demo money has no value and cannot be withdrawn.',
    'Nothing on DEDRO is financial, legal or investment advice. Investing in small businesses is risky and you can lose all of it.',
  ] },
  { title: 'Rules', body: [
    'No harassment, hate, threats, scams, fake offers or misleading claims.',
    'No sharing of private details such as phone numbers, bank or ID details.',
    'No attempts to break, overload or get around the app or its limits.',
    'We can remove content, freeze a wallet or close an account that breaks these rules.',
  ] },
  { title: 'Your content', body: ['You keep ownership of what you post. You allow DEDRO to show it inside the app to run the service. Do not post what you do not have the right to share.'] },
  { title: 'Businesses and jobs', body: ['Businesses and job posts are made by users. DEDRO does not guarantee them, and is not the employer or a party to any deal between users. Check before you pay or share anything.'] },
  { title: 'The real wallet (future)', body: ['When real money is added, it will be provided with a licensed partner, require identity checks (KYC), and follow RBI limits. Separate wallet terms will be shown and you must accept them before use.'] },
  { title: 'Availability and liability', body: ['We work to keep DEDRO running but it is provided "as is" and may be unavailable at times. To the extent the law allows, DEDRO is not liable for losses from your dealings with other users or from using the app.'] },
  { title: 'Ending', body: ['You can stop using DEDRO and delete your account any time. We may suspend accounts that break these terms.'] },
  { title: 'Law and contact', body: [`These terms follow the laws of India. Contact: ${SUPPORT_EMAIL}.`] },
];
