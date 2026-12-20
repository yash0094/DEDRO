export const SUPPORT_EMAIL = 'mdq793@gmail.com';
export const UPDATED = '20 December 2026';
export type Section = { title: string; body: string[] };
export const PRIVACY: Section[] = [
  { title: 'Who we are', body: [`DEDRO (company registration in progress) runs this demo app. Contact: ${SUPPORT_EMAIL}.`] },
  { title: 'What we collect', body: ['Account: your name and email, or a guest session. Passwords are handled by our sign-in provider and never readable by us.',
    'What you add: profile details, posts, comments, messages, companies, roles, applications, events, investments you record, goals and watchlists.',
    'Demo wallet: the name on the wallet and your simulated transactions. We never ask for bank, card, Aadhaar or PAN numbers.',
    'On your device only: AI chats, recent searches, appearance settings and simulated verification results.'] },
  { title: 'Why', body: ['To run the app, keep accounts safe, stop spam and handle reports. We do not sell your data or show ads based on it.'] },
  { title: 'Who sees what', body: ['Signed-in members see profiles, posts and approved companies. Messages are visible only to the two people in them. Your wallet, investments, goals and applications are visible only to you (and, for applications, to the company you applied to).',
    'Every rule is enforced by the database itself (row-level security), not only by the app.'] },
  { title: 'AI', body: ['Questions you send to DEDRO AI go to Google Gemini through our server to get an answer. Do not paste personal or confidential information.'] },
  { title: 'Your choices', body: ['Edit or delete what you posted at any time. Delete your whole account from Settings › Security. Email us for a copy of your data.'] },
];
export const TERMS: Section[] = [
  { title: 'A demo product', body: ['DEDRO is a demo. Money in the wallet is simulated, market prices are simulated, and some pages use fictional data labelled as such.'] },
  { title: 'No advice, no investment service', body: ['Nothing on DEDRO is financial, legal or tax advice. DEDRO is not a regulated intermediary; registering interest in a fundraising round is not an investment and no money moves through DEDRO.'] },
  { title: 'Your account', body: ['Use your real name. Keep your sign-in safe. You are responsible for what you post.'] },
  { title: 'Community rules', body: ['Be respectful. No scams, spam, harassment, hate, impersonation, or illegal content. Do not post other people\u2019s personal information.',
    'Companies must describe themselves honestly. Admins can remove content and accounts that break these rules.'] },
  { title: 'Changes', body: ['We may update these terms. We will show the date of the latest version here.'] },
];

/** Bump this when Terms or Privacy change in a way people must agree to again. The app asks everyone to accept the new version. */
export const TERMS_VERSION = '2026-12';
