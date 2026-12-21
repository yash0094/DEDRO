export const SUPPORT_EMAIL = 'mdq793@gmail.com';
export const UPDATED = '22 December 2026';
export type Section = { title: string; body: string[] };
export const PRIVACY: Section[] = [
  { title: 'Who we are', body: [`DEDRO (company registration in progress) runs this app. We decide why and how your data is used. Contact and grievance address: ${SUPPORT_EMAIL}.`] },
  { title: 'Who can use DEDRO', body: ['DEDRO is for people aged 18 or older. You confirm this when you sign up. We do not knowingly keep data of anyone under 18, and we do not track or advertise to anyone. If you think a child is using DEDRO, tell us and we will delete the account.'] },
  { title: 'What we collect, and why', body: ['Account: your name and email, or a guest session. We use it to sign you in and run your account. Passwords are handled by our sign-in provider and are never readable by us.',
    'What you add: profile details, posts, comments, messages, companies, roles, applications, events, investments you record, goals and watchlists. We use them to give you the features you chose.',
    'Resume (optional): a PDF or Word file you attach to a job application. The hiring company can open it only while your application is open. It is deleted when the application is closed (hired, not selected or withdrawn).',
    'Identity check (optional): the name, date of birth and a photo of your ID, only if you choose KYC. Used only to review your request. We never ask you to type an Aadhaar, PAN, bank or card number, and you may cover the number on the photo.',
    'Test data: the app also holds made-up members and companies so it can be tried at realistic size. They are not real people, carry no real personal data, and are kept apart from your data.',
    'Demo wallet: the name on the wallet and your simulated transactions. All money is demo money.',
    'Location (optional): your phone asks first. It is used while the app is open to show businesses near you, and is not stored.',
    'Screen time (optional, off by default): if you switch on "share my screen time" in Security, the app sends how long it is open each day to the DEDRO admin. Only the time is sent, never what you do. Switch it off any time and your saved time is deleted.',
    'Problems in the app: if a screen breaks, the app sends a short technical line (which screen, what kind of problem, phone or website). It holds no names and nothing you typed; e-mail addresses, ids and long numbers are blanked out. Admins use it to fix faults. It is deleted after 30 days.',
    'On your device only: AI chats, recent searches, appearance settings, and the app lock choice. The app lock uses your phone\u2019s own fingerprint or PIN; DEDRO never sees them.'] },
  { title: 'Your yes for each purpose', body: ['You agree to these Terms and this Policy when you sign up. Optional things (resume, KYC, location, screen time sharing, app lock) each ask separately, and you can withdraw each one: remove the resume or withdraw the application, switch off screen time sharing in Security, turn off location in your phone settings, or delete your account.'] },
  { title: 'Cookies and tracking', body: ['DEDRO uses no advertising or analytics cookies and does not track you across other websites. The website keeps a few items in your own browser so it can work: your sign-in, your chosen view, and settings such as reduced motion. Signing out or clearing your browser data removes them. Cloudflare may set a short-lived item when it checks that you are not a bot, and Google does so if you choose Google sign-in.'] },
  { title: 'Who sees what', body: ['Signed-in members see profiles, posts and approved companies. Messages are visible only to the two people in them. Your wallet, investments, goals and applications are visible only to you (and, for applications, to the company you applied to). Admins can see what they need to run DEDRO, such as reports, support tickets and KYC requests.',
    'Every rule is enforced by the database itself (row-level security), not only by the app.'] },
  { title: 'Our service providers', body: ['We use Supabase (database, sign-in and files), Render (the website), Cloudflare (bot check at sign-in) and Google (Google sign-in and the AI answers). They process data for us under their own security terms, on servers that may be outside India (the database is in Southeast Asia today). Questions you send to DEDRO AI go to Google Gemini through our server, so do not paste personal or confidential information. We do not sell your data and do not show ads based on it.'] },
  { title: 'How we protect it', body: ['Data is encrypted in transit and stored by our providers with encryption at rest. Every table has access rules, private files sit in private folders, and admin wallet actions are recorded in a log. No system is perfectly safe.'] },
  { title: 'If something goes wrong', body: ['If a data breach affects you, we will tell you and the Data Protection Board of India without delay, and send the Board a full report within 72 hours.'] },
  { title: 'How long we keep it', body: ['We keep your data while your account is open. Resumes are deleted when the application closes. Guest accounts unused for 30 days, read notifications older than 180 days, closed support tickets older than a year, and screen time older than 60 days and technical problem lines older than 30 days are deleted. When you delete your account, your profile and everything that belongs to it is deleted.'] },
  { title: 'Your rights', body: ['You can see your data: Security > Download my data gives you a copy. You can correct it in Settings. You can delete it: Security > Delete account. You can withdraw any consent as described above. You can name someone to act for you by writing to us.',
    `To ask anything or to complain, email ${SUPPORT_EMAIL}. We aim to reply within 7 days. If you are not satisfied, you can complain to the Data Protection Board of India.`] },
  { title: 'Changes', body: ['If this Policy changes in a way that matters, we will show the new date here and ask you to agree again.'] },
];
export const TERMS: Section[] = [
  { title: 'A demo product', body: ['DEDRO is a demo. Money in the wallet is simulated, market prices are simulated, and some pages use fictional data labelled as such.',
    'Test data: to try DEDRO at realistic size, it also holds made-up members, companies, posts, events and wallet entries. They are not real people or businesses and cannot sign in. Prices and quarterly results shown for listed companies come from public sources and are for testing only. Photos of people are illustrated avatars, and company logos are generated letters. Test data is kept apart from real data and can be removed in one step.'] },
  { title: 'No advice, no investment service', body: ['Nothing on DEDRO is financial, legal or tax advice. DEDRO is not a regulated intermediary; a pledge in a fundraising round uses demo money only. It is not an investment, gives no shares, loan, interest or return, and no real money moves through DEDRO.'] },
  { title: 'Who can use DEDRO', body: ['You must be 18 or older. By signing up you confirm that you are. We may close accounts that are not.'] },
  { title: 'Your account', body: ['Use your real name. Keep your sign-in safe. You are responsible for what you post.'] },
  { title: 'Community rules', body: ['Be respectful. No scams, spam, harassment, hate, impersonation, or illegal content. Do not post other people\u2019s personal information.',
    'Companies must describe themselves honestly. Admins can remove content that breaks these rules and can pause an account. If yours is paused you are told why, and you can still look around, download your data, write to Support and delete your account.',
    'Community owners and the moderators they choose can remove discussions in their community.'] },
  { title: 'Complaints', body: [`To report a post or a person, use the report button or Support in the app, or write to ${SUPPORT_EMAIL}. See Contact and complaints for how we handle it.`] },
  { title: 'Changes', body: ['We may update these terms. We will show the date of the latest version here.'] },
];

export const REFUNDS: Section[] = [
  { title: 'Only demo money today', body: ['Every amount in DEDRO is demo money. No card, bank account or UPI is ever charged, so there is no real money to refund. The rules below show how the demo works.'] },
  { title: 'Event tickets', body: ['If the host cancels an event before it starts, everyone who bought a ticket gets the full demo amount back in their wallet, by itself.', 'A buyer cannot cancel a paid ticket. Ask the host, or write to Support. A free booking can be cancelled any time.'] },
  { title: 'Funding pledges', body: ['Your demo money is held while the round is open. You can withdraw the pledge and get all of it back at any time until the round closes.', 'If the round closes below its target, or the company leaves DEDRO, everyone is refunded in full by itself.'] },
  { title: 'Work payments and transfers', body: ['Demo money you send to another person cannot be pulled back. Ask the person, or write to Support.'] },
  { title: 'Membership', body: ['Plans cost \u20b90 in the demo. A plan runs for 30 days, does not renew by itself, and you can go back to Member at any time.'] },
  { title: 'Before real payments start', body: ['Real payments are switched off. Before they start, this page will be replaced by a full refund and cancellation policy, checked by a professional, and you will be asked to agree to it.'] },
];
export const CONTACT: Section[] = [
  { title: 'Write to us', body: [`Email ${SUPPORT_EMAIL}, or use Contact and Support in the app. In the app you can see our answer under your message.`] },
  { title: 'Complaints', body: [`Tell us what happened, where (a link or the name of the post, person or company) and when. Send it to ${SUPPORT_EMAIL} with the word Complaint in the subject.`, 'We look at safety complaints first (threats, private information, somebody pretending to be you). We aim to reply to every complaint within 7 days.', 'The name of the grievance officer will be published here when the company is registered, before the public launch.'] },
  { title: 'Your data', body: ['To see or delete your data, open Security in the app: Download my data, or Delete account. If you cannot sign in, write to us from the email address of the account.', 'If you are not satisfied with our answer about your personal data, you can complain to the Data Protection Board of India.'] },
  { title: 'Security problems', body: [`If you find a weakness in DEDRO, write to ${SUPPORT_EMAIL} with the word Security in the subject. Please do not look at other people\u2019s data or share the problem in public before it is fixed.`] },
];

/** Bump this when Terms or Privacy change in a way people must agree to again. The app asks everyone to accept the new version. */
export const TERMS_VERSION = '2026-12b';
