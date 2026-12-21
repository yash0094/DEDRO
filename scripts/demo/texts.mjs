// Text templates for FAKE posts, comments, pitches, jobs, events. Slots in {braces} are filled by gen.mjs.
// Rules: never name a real company or real person; finance posts are general experience, never tips.
export const POSTS = {
  general: [
    'Third week of {month} and I finally have a routine that works: deep work till 1 pm, calls after lunch. Wish I had tried this a year ago.',
    'Attended a small meetup in {city} yesterday. Best conversation was with a founder who has been bootstrapping for {n} years and still answers every customer call himself.',
    'Unpopular opinion: your first {n} customers matter more than your first {n}0 investors.',
    'Coffee, a whiteboard and two co-founders arguing about pricing. That was our {month} Sunday.',
    'Moved to {city} six months ago for work. The startup scene here is smaller than I expected but far friendlier.',
    'Small win today: a customer who had stopped using our product came back and said the new onboarding finally made sense.',
    'Reminder to myself: shipping something imperfect on Friday beats polishing it till the next Friday.',
    'Anyone else find that the best ideas come on the commute back from {city} airport and not in the meeting room?',
    'Hiring is slow when you care about fit. We have spoken to {n}0 people and made one offer. I think that is okay.',
    'Spent the weekend reading annual reports for fun. Yes, I know. It is surprisingly relaxing.',
    'Our team of {n} just completed one year. No grand party, just samosas and a retro. Honestly perfect.',
    'Learned the hard way that "we will fix it later" usually means "someone else will curse us later".',
    'Looking for a good accountant in {city} who understands early-stage companies. Recommendations welcome.',
    'Shout-out to everyone who replied to my cold message last week. You do not know how much that helps a first-time founder.',
    'Rained the whole day in {city}. Power cut at the co-working space. We held the sprint review on a phone torch.',
    'Day {n}0 of building in public: {pct}% more sign-ups than last month, but support emails doubled too. Growth has a price.',
  ],
  business: [
    'We crossed ₹{n}.{m} lakh in monthly revenue this {month}. Six months ago it was a third of that. Biggest lever: calling every churned customer.',
    'Question for {sector} founders: how are you pricing annual plans? We are testing a {pct}% discount and early signs are mixed.',
    'Opened our second {sector} unit in {city}. Hiring a local lead first, tools second. That order has worked for us before.',
    'Lesson from {n} supplier negotiations this quarter: a small advance payment buys a much better delivery date than a big discount does.',
    'Our CAC dropped {pct}% after we moved from paid ads to referrals from existing customers. Not scalable forever, but great for now.',
    'Launching a pilot with {n} small merchants in {city} next month. If you run a shop and want to try it free, drop a comment.',
    'Unit economics check for {sector}: contribution margin turned positive in {month} after we renegotiated shipping. Still thin, but real.',
    'Three things we got wrong in year one: hiring ahead of revenue, ignoring GST early, and building features nobody asked for.',
    'We are a team of {n} serving customers across {m} cities. Looking for a good intro to a CA firm that handles startups.',
    'The hardest part of selling to small businesses in {city}: trust. We now do a free first week and collect payment only after.',
    'Quarterly review: runway {n} months, burn flat, pipeline up {pct}%. Fundraising can wait one more quarter.',
    'Customer interview #{n}0 today. Same complaint again. Time to stop adding features and fix the one thing everyone hates.',
    'Just got our first export order from a buyer abroad. Paperwork took longer than the product. Anyone who has done this before, I would love to talk.',
    'Why we kept the team in {city} instead of moving to a bigger hub: lower rent, lower churn, and people who stay.',
  ],
  finance: [
    'Started a monthly SIP of ₹{n}00 into a broad index fund {n} years ago. Not exciting, but the habit is the real asset.',
    'Note to self: emergency fund first, investing second. Six months of expenses sitting in a liquid fund lets me sleep.',
    'Tracking every rupee for 90 days showed me I was spending {pct}% on small subscriptions I forgot about. Cancelled five today.',
    'Reading about how small-company valuations work. One thing that stands out: revenue multiples change faster than the business does.',
    'Diversifying is boring until the one thing you were sure about falls {pct}%. Then it feels clever.',
    'For first-time investors: write down why you bought something. Six months later, check if that reason still holds. This alone saves a lot of regret.',
    'Do not borrow to invest in something you cannot explain to a ten-year-old. That is my rule, not advice for anyone else.',
    'The difference between saving and investing clicked for me when I compared a fixed deposit with inflation. Real returns matter.',
    'Q: how do you all keep records of angel cheques? I use a spreadsheet and I already feel it breaking at {n} entries.',
    'Paid advance tax for the first time as a freelancer. Highly recommend setting aside a fixed {pct}% of every invoice the day it arrives.',
    'Compared three mutual fund categories over a {n}-year window today. Past numbers are not a promise, but the cost difference was eye-opening.',
    'Budgeting tip that stuck: pay yourself first, on salary day, before anything else leaves the account.',
    'Learning to read a balance sheet properly this month. Started with a small private company I know. Cash flow tells a different story than profit.',
    'Thinking about how much of my net worth sits in one city\'s property. Too much. Time to rebalance slowly.',
  ],
  opportunity: [
    'We are hiring a {role} in {city}. Small team, real ownership, honest pay band. Comment or message for the details.',
    'Looking for a part-time designer to help with a {sector} landing page. Paid, 2 weeks, remote is fine.',
    'Our {sector} startup is looking for a co-founder with sales experience. Must be in or near {city}. Equity plus modest salary.',
    'Open to intern applications for {month}. Pick any one project from our list, send a short note on what you would build.',
    'Need an introduction to a logistics partner covering {city} to the surrounding districts. Happy to share volume numbers.',
    'Running a free workshop on pitching for first-time founders in {city} next month. Limited to {n}0 seats.',
    'Seeking beta users for our new {sector} tool. If you manage a team of {n} or more, we would love your feedback.',
    'Looking for a mentor in the {sector} space. Even a 30-minute call every month would mean a lot.',
    'We just opened a gig for translating our app into Tamil and Telugu. Fixed fee, quick turnaround.',
    'Selling a well-maintained commercial space in {city}, ideal for a small office or clinic. Serious enquiries only.',
  ],
  network: [
    'New to {city} and keen to meet people working in {sector}. Coffee on me if you are free this weekend.',
    'Joined the founders community last month and already made three genuinely useful connections. Highly recommend showing up.',
    'Who else from the {city} startup crowd is going to the next pitch night? Would love to meet before the event.',
    'Thank you to everyone who connected after my last post. I read every message and will reply to all this week.',
    'Starting a small monthly dinner for {sector} founders in {city}. No pitches, just honest stories. Message me if you want in.',
    'Quick favour: if you know anyone building in {sector} who is hiring freshers, please tag them below.',
    'Great talk today on how to get your first {n}0 users. The speaker\'s best advice: go where they already are and be useful first.',
    'Looking to connect with angel investors who back early {sector} teams in tier-2 cities. Happy to share our traction first.',
    'Reached {n}00 connections here. Strangely, the best ones came from comments and not from cold requests.',
  ],
};
export const ROLES = ['backend engineer','product designer','sales lead','operations associate','content writer','data analyst','customer support lead','growth marketer','finance executive','android developer'];
export const COMMENTS = [
  'Well said. Saving this.', 'Congratulations! Keep going.', 'This matches what we saw too, especially the second point.', 'Interesting, how long did that take to see results?',
  'Would love to hear more about this. Dropping you a message.', 'Thanks for sharing the honest numbers, most people never do.', 'We tried something similar in {city} and ran into the same issue.',
  'Great reminder.', 'Following along. All the best!', 'Can you share the template you used?', 'This is the kind of post I come to this app for.',
  'Agree completely. Fundamentals first.', 'Just connected with you. Let us catch up soon.', 'Good luck with the pilot!', 'Very useful, forwarding to my team.',
  'Curious what your churn looks like after the first month.', 'Happy to make an intro, message me.', 'Respect for staying consistent.', 'Hard to do, easy to say. Well done.',
  'Anyone else seeing this in {sector}?', 'Same experience here. Slow start, then it compounds.',
];
export const BIOS = [
  'Building quietly in {sector}. Learning something new every week.', 'Ex-corporate, now trying to make small businesses a little less stressful.', 'Early-stage investor who prefers backing people over decks.',
  'Product person with a soft spot for boring problems that need fixing.', 'First-generation entrepreneur. Chai, spreadsheets and long walks.', 'Helping founders with finance basics and fundraising prep.',
  'Engineer turned founder. Strong opinions, loosely held.', 'Angel cheques of small size, big curiosity. Based in {city}.', 'Student building side projects on weekends.',
  'Operations nerd. If it can be a checklist, I will make it one.', 'Writing about money and business in plain language.', 'Hiring the first ten people at a {sector} startup.',
];
export const HEADLINES = {
  user: ['Student at a college in {city}', 'Software engineer in {city}', 'Marketing associate, {city}', 'Freelance designer', 'Chartered accountant', 'Product analyst', 'Operations executive', 'Content creator', 'MBA aspirant', 'Data analyst'],
  investor: ['Angel investor, {city}', 'Early-stage investor in {sector}', 'Syndicate lead, {city}', 'Part-time investor, full-time operator', 'Family office associate', 'Backing first-time founders'],
  founder: ['Founder, {company}', 'Co-founder at {company}', 'CEO at {company}', 'Building {company} in {city}', 'Founder & CEO, {company}'],
};
export const COMPANY_DESC = [
  'We started in {city} in {year} with a small team and a simple idea: {tag}. Today we work with customers across {n} cities and keep growing carefully.',
  '{name} is a {stage_word} company in {sector}. Our focus is {tag}. We believe in slow, honest growth and long customer relationships.',
  'Based in {city}, {name} builds for {sector}. In short: {tag}. Our team of {team} is hiring selectively.',
];
export const IDEA = {
  problem: [
    'Small {sector} businesses in {city} lose hours every week on manual follow-ups and paperwork, and most tools are built for much larger companies.',
    'Most people in tier-2 cities still depend on word of mouth to find a trustworthy {sector} provider, which is slow and unreliable.',
    'Prices in {sector} change daily but buyers and sellers rarely see the same numbers, so both sides lose money to middlemen.',
    'Teams in {sector} keep their data in scattered spreadsheets and chat groups, so decisions are made on guesses.',
  ],
  solution: [
    'A simple mobile-first product with local-language support and a pay-as-you-go plan, tested first with {n}0 businesses in {city}.',
    'A verified marketplace with transparent prices and ratings, starting with {city} and expanding district by district.',
    'A lightweight dashboard that pulls data from tools people already use and sends a clear weekly summary on WhatsApp.',
    'An assisted service where our team handles the first month for free, then the customer moves to self-serve.',
  ],
  needs: ['Co-founder', 'Mentor', 'Seed funding', 'Technical help', 'Design help', 'First customers', 'Legal advice', 'Distribution partner'],
};
export const CAMPAIGN = [
  'We are raising to expand into {n} more cities and double our support team. Funds are held until the round closes.',
  'This round funds inventory for the festive season and a new warehouse in {city}.',
  'Proceeds go to product development for the next {n} months and two key hires.',
];
export const JOB_DESC = [
  'You will join a small team in {city} and own a real part of the product from day one. We value clear communication, curiosity and follow-through. Fresh perspectives are welcome.',
  'We are looking for someone who enjoys solving practical problems for customers. Training is provided; attitude matters more than the exact background.',
  'This role works closely with the founders. Expect varied work, fast feedback and a say in how we grow. Location: {city}.',
];
export const GIG_DESC = ['A clearly scoped task for a freelancer. Share a short sample of past work and your quote. Payment is released after approval of the work.', 'One-off project with a fixed fee and a deadline of {n} days. Brief provided after you accept.'];
export const EVENT_DESC = [
  'An evening for founders, operators and curious people to meet, share what is working and what is not, and leave with at least two new contacts. Light snacks included.',
  'A hands-on session with short talks, Q&A and open networking. Bring one question about your own business.',
  'Small-group event with {n}0 seats. Come ready to introduce yourself in 30 seconds.',
];
export const COMMUNITY_DESC = ['A friendly place to ask questions, share wins and find collaborators.', 'Weekly threads, honest discussions and occasional meetups.', 'Open to beginners and experienced members alike. Be kind, stay on topic.'];
export const THREAD_TITLES = ['What is one mistake you made early on?', 'Introduce yourself and what you are building', 'Weekly wins thread', 'Best resources for getting started?', 'Looking for feedback on my pitch'];
export const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
