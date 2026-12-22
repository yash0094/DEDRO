// The 50 made-up people of test batch T50 and everything they own. Nobody here is real: names, companies, addresses and numbers are invented.
// E-mails use example.com (reserved, never delivered). Websites use .example (can never exist). Phone numbers are not used at all.
const table = (cols, text) => text.trim().split('\n').map((l) => { const v = l.split('|').map((x) => x.trim()); if (v.length !== cols.length) throw new Error(`${cols.length} parts expected: ${l}`); return Object.fromEntries(cols.map((c, i) => [c, v[i]])); });
export const BATCH = 'T50';

// 20 Members, 15 Investors (10 plus the 5 "multi", who also switched on Founder), 15 Founders.
// kind: user, founder, investor, multi · plan: free, pro, business · badge: verified, waiting, refused, none · face: full, part (unfinished profile)
export const PEOPLE = table(['key', 'name', 'kind', 'plan', 'badge', 'face', 'city', 'headline', 'bio', 'skills', 'open', 'school', 'work'], `
asha | Asha Nambiar | user | free | verified | full | Bengaluru | Chartered accountant for small shops | I help shop owners keep clean books and sleep well in March. | Accounting, GST filing, Tally | Freelance, Mentoring | B.Com, Test College of Commerce | Accountant, Nambiar Books (test)
bharat | Bharat Hegde | user | free | none | full | Bengaluru | Runs weekend tech meetups | Community person. I book the hall, order the chai and make sure quiet people get to speak. | Event planning, Public speaking | Partnerships, Mentoring | BCA, Test City College | Community lead, Weekend Build Club (test)
chitra | Chitra Balan | user | pro | verified | full | Chennai | Brand designer | Logos, packaging and menus for food brands. I like limits and strong coffee. | Branding, Figma, Packaging | Freelance | B.Des, Test School of Design | Senior designer, Studio Kolam (test)
dinesh | Dinesh Pawar | user | free | none | part | Pune | Delivery fleet supervisor | | Logistics | Jobs | |
esha | Esha Kulkarni | user | free | none | full | Pune | Final year student, computer science | Learning to build useful things. Currently teaching my mother's tailoring shop to take online orders. | Python, SQL | Jobs, Mentoring | B.E. Computer Science, Test Institute of Technology | Intern, Paper Boats Lab (test)
faizan | Faizan Qureshi | user | pro | none | full | Hyderabad | Performance marketer | Ads that pay for themselves, or we stop them. | Google Ads, Analytics, Copywriting | Freelance, Partnerships | MBA Marketing, Test Business School | Growth lead, Charminar Snacks (test)
gauri | Gauri Deshmukh | user | free | verified | full | Mumbai | HR partner for growing teams | I write job posts people understand and interviews people do not fear. | Hiring, Payroll, Policy writing | Mentoring | MA Psychology, Test University | HR manager, Harbour Retail (test)
harish | Harish Bhat | user | free | none | part | Mysuru | Retired bank manager | Happy to explain loans to first-time owners. | Lending | Mentoring | |
indu | Indu Sekhar | user | free | none | full | Bengaluru | Content writer | I turn founder notes into pages customers finish reading. | Writing, Editing, SEO | Freelance, Jobs | BA English, Test Women's College | Writer, self-employed
jatin | Jatin Arora | user | business | none | full | Delhi | Event host and moderator | Panels, product launches and the occasional quiz night. | Hosting, Event planning | Partnerships | BBA, Test Capital College | Host, Red Mic Events (test)
kavya | Kavya Rao | user | free | none | full | Bengaluru | Product manager | Fewer features, better ones. Seven years in payments and logistics. | Product, Research, SQL | Co-founding, Mentoring | B.Tech, Test Engineering College | Product manager, Metro Parcel (test)
lalit | Lalit Choudhary | user | free | refused | full | Jaipur | Handicraft exporter's son, learning the trade | Block prints, blue pottery and a lot of customs paperwork. | Export papers, Sales | Partnerships | B.Com, Test Rajputana College | Assistant, Choudhary Crafts (test)
mehul | Mehul Trivedi | user | pro | none | full | Ahmedabad | Freelance web developer | Small, fast websites for clinics, cafés and tutors. | React, WordPress, Hosting | Freelance | Diploma in IT, Test Polytechnic | Developer, self-employed
nadia | Nadia Fernandes | user | free | none | full | Goa | Café owner in planning | Saving for my first café and learning everything the hard way in someone else's. | Cooking, Rostering | Co-founding | Hotel management, Test Coastal Institute | Shift manager, Shore Café (test)
omkar | Omkar Jadhav | user | free | none | part | Nashik | Farm produce trader | | Procurement | Partnerships | |
pallavi | Pallavi Iyer | user | free | none | full | Coimbatore | Supply chain analyst | I count things in warehouses so nobody else has to. | Excel, Forecasting, Power BI | Jobs | M.Sc Statistics, Test Science College | Analyst, Kovai Textiles Hub (test)
qadir | Qadir Ansari | user | free | none | full | Lucknow | Second year student, commerce | I run a tiny resale store from my hostel room. Boxes everywhere. | Selling, Photography | Jobs, Mentoring | B.Com (studying), Test Awadh College | Owner, Hostel Finds (test)
ritika | Ritika Sood | user | pro | verified | full | Chandigarh | Company secretary | Filings, board papers and calm answers. | Compliance, Drafting | Freelance, Mentoring | CS, Test Institute | Partner, Sood and Sood (test)
sameer | Sameer Gill | user | free | none | full | Bengaluru | Physiotherapist opening a second clinic | Backs, knees and business plans. | Healthcare, Team training | Partnerships | BPT, Test Medical College | Owner, Gill Physio Room (test)
tanvi | Tanvi Joshi | user | free | none | full | Indore | Career coach for early graduates | I answer the questions college forgets to. | Coaching, Interview prep | Mentoring | MBA HR, Test Malwa Institute | Coach, self-employed
arjun | Arjun Menon | founder | business | verified | full | Bengaluru | Founder, LeafLoop Packaging | Making boxes from farm waste. Ex packaging engineer. | Manufacturing, Materials, Sales | Partnerships, Mentoring | B.Tech Polymer, Test Engineering College | Packaging engineer, Test Industries
bhavna | Bhavna Reddy | founder | business | verified | full | Bengaluru | Founder, TiffinTrail | Home cooks, office lunches, one route map. | Operations, Food safety | Partnerships | MBA, Test Business School | Operations manager, Lunchline (test)
chirag | Chirag Bansal | founder | pro | verified | full | Bengaluru | Founder, Minutes to Do | We turn long meetings into short lists. | Machine learning, Python, Product | Co-founding, Investing | M.Tech, Test Institute of Science | ML engineer, Orbit Labs (test)
divya | Divya Prakash | founder | business | verified | full | Bengaluru | Founder, Boxful Lessons | Offline-first lessons for schools with weak internet. | Teaching, Curriculum, Android | Partnerships | B.Ed, Test Teachers College | Teacher, Hill View School (test)
eklavya | Eklavya Singh | founder | free | waiting | full | Bengaluru | Founder, TokenTime Clinics | Queue tokens and reminders for small clinics. | Healthcare, Software | Investing | B.Tech, Test Institute of Technology | Developer, CareStack Demo (test)
farida | Farida Shaikh | founder | pro | verified | full | Mysuru | Founder, Mitti Meter | Low-cost soil testing for small farms. | Agriculture, Electronics | Investing, Partnerships | M.Sc Agriculture, Test Farm University | Field officer, Green Acre Trust (test)
gopal | Gopal Krishnan | founder | pro | none | full | Bengaluru | Founder, Swapnest Mobility | Battery swap points for delivery scooters. | Electronics, Fleet operations | Co-founding, Investing | B.E. Electrical, Test College of Engineering | Fleet lead, Rapid Wheels (test)
hema | Hema Subramanian | founder | free | verified | full | Bengaluru | Founder, Precision Pins | A small machine shop that ships on Fridays, always. | CNC, Quality control | Partnerships | Diploma Mechanical, Test Polytechnic | Shop floor supervisor, Deccan Tools (test)
irfan | Irfan Pasha | founder | business | verified | full | Bengaluru | Founder, PaisaPath | Money lessons in Kannada, Urdu and Hindi. | Teaching, Finance, Video | Partnerships, Mentoring | M.Com, Test University | Lecturer, Test Evening College
jaya | Jaya Thomas | founder | free | none | part | Kochi | Founder, ShelfLight | Stock counting by phone camera for kirana shops. | Retail, Android | Investing | |
kiran | Kiran Shetty | founder | pro | verified | full | Bengaluru | Founder, Tuesday Roast Company and Beanline | Two coffee companies, one roasting machine, no weekends. | Coffee, Retail, Hiring | Partnerships | Hotel management, Test Coastal Institute | Café manager, Corner Cup (test)
leela | Leela Dsouza | founder | free | none | full | Bengaluru | Founder, Harbour and Pine | Furniture that fits flats, not farmhouses. | Carpentry, Design, Sales | Freelance | B.Arch, Test School of Architecture | Architect, Plan Nine (test)
manoj | Manoj Yadav | founder | free | refused | full | Bengaluru | Founder, Rackshare Hub | Shared mini-warehouses for online sellers. | Warehousing, Sales | Investing | BBA, Test College | Hub manager, Parcel Point (test)
neha | Neha Kapoor | founder | pro | verified | full | Bengaluru | Founder, Fifthday Books | Bookkeeping by subscription for agencies. | Accounting, Hiring | Partnerships, Mentoring | CA, Test Institute | Audit associate, N and Co (test)
om | Om Prakash Tiwari | founder | free | none | full | Bengaluru | Founder, RainRight | Rainwater harvesting for apartment blocks. | Civil engineering, Water | Partnerships | B.E. Civil, Test Engineering College | Site engineer, Stonebridge (test)
aditi | Aditi Bose | investor | business | verified | full | Bengaluru | Angel investor, food and climate | Former operator. I answer every founder, even when it is a no. | Operations, Finance | Investing, Mentoring | MBA, Test Institute of Management | COO, Fresh Fields (test)
bikram | Bikram Sethi | investor | business | verified | full | Delhi | Partner, Northgate Seed (test fund) | First cheques in software. Short memos, quick decisions. | Venture capital, SaaS | Investing | MBA, Test Business School | Partner, Northgate Seed (test)
celine | Celine Dias | investor | pro | verified | full | Mumbai | Family office analyst | I read the notes to the accounts first. | Valuation, Research | Investing | CFA (studying) | Analyst, Dias Family Office (test)
devendra | Devendra Rathore | investor | pro | none | full | Jaipur | Angel investor, manufacturing | Thirty years in factories. I invest in things you can drop on your foot. | Manufacturing, Exports | Investing, Mentoring | B.E. Mechanical, Test Engineering College | Director, Rathore Castings (test)
elina | Elina Khan | investor | free | verified | full | Hyderabad | Doctor and health-tech angel | Clinics by day, pitch decks by night. | Medicine, Health-tech | Investing | MBBS, Test Medical College | Consultant, City Care (test)
gautam | Gautam Mirchandani | investor | business | verified | full | Mumbai | Growth investor (test firm) | Later rounds, long holding periods. | Private equity, Governance | Investing | CA and MBA, Test Institutes | Principal, Longview Growth (test)
hansa | Hansa Patel | investor | free | none | full | Ahmedabad | Retail investor learning private markets | Small tickets, many questions. | Research | Investing | M.Com, Test University | Teacher, Test School
ishita | Ishita Ghosh | investor | pro | waiting | full | Kolkata | Climate-tech scout | Looking for boring climate companies. | Climate, Research | Investing, Partnerships | M.Sc Environment, Test University | Scout, Blue River Climate (test)
jeevan | Jeevan Pillai | investor | free | none | part | Kochi | Angel investor | | Finance | Investing | |
komal | Komal Agarwal | investor | pro | verified | full | Bengaluru | Corporate venture lead | I match start-ups with a retail group that moves slowly but pays on time. | Retail, Partnerships | Investing, Partnerships | MBA, Test Institute of Management | Venture lead, Harbour Retail (test)
rohan | Rohan Kamath | multi | business | verified | full | Bengaluru | Founder of Kettle Labs, angel on the side | Sold one company, building the next, backing a few others. | Software, Hiring, Angel investing | Investing, Mentoring | B.Tech, Test Institute of Technology | Founder, Kettle Labs (test)
sneha | Sneha Pai | multi | business | verified | full | Bengaluru | Founder, Medley Care, and healthcare investor | Nurse turned founder. I invest in what I wish my ward had. | Healthcare, Operations | Investing, Partnerships | B.Sc Nursing, Test Medical College | Ward manager, Lakeside (test)
tarun | Tarun Malhotra | multi | pro | verified | full | Bengaluru | Freight founder and small-ticket angel | Trucks, spreadsheets and the odd cheque. | Logistics, Finance | Investing | B.Com, Test College | Founder, Halfload Freight (test)
uma | Uma Raman | multi | pro | none | full | Bengaluru | Product person, investor, founder in waiting | Trying all three seats before I pick one. | Product, Research | Co-founding, Investing | MBA, Test Business School | Product lead, Kaveri Apps (test)
varun | Varun Desai | multi | free | none | full | Bengaluru | Student founder and club treasurer | I run a campus store and our student investing club. | Selling, Research | Mentoring, Co-founding | BBA (studying), Test College | Treasurer, Campus Investing Club (test)
`);
const by = Object.fromEntries(PEOPLE.map((p) => [p.key, p])); export const person = (k) => { if (!by[k]) throw new Error('unknown person ' + k); return by[k]; };
export const email = (k) => `${person(k).name.toLowerCase().replace(/[^a-z]+/g, '.')}.t50@example.com`; export const handle = (k) => person(k).name.toLowerCase().replace(/[^a-z]+/g, '_') + '_t50';

// status: approved, pending, rejected · tick: company badge · area gives the map point
export const COMPANIES = table(['key', 'owner', 'name', 'industry', 'stage', 'team', 'area', 'status', 'tick', 'tagline', 'about', 'offer', 'price'], `
leafloop | arjun | LeafLoop Packaging | Manufacturing | seed | 14 | Peenya | approved | yes | Food boxes made from farm waste | We press sugarcane and rice waste into food boxes that hold hot curry for four hours. Two lines running, 60,000 boxes a month in our test numbers. | Compostable food box, 500 ml | ₹4.20 each
tiffintrail | bhavna | TiffinTrail | Food and beverage | seed | 22 | Koramangala | approved | yes | Home-cooked lunch for offices | Forty home cooks, one shared kitchen check every week, and lunch at your desk before 12:45. | Office lunch plan, 22 days | ₹2,640 a month
minutes | chirag | Minutes to Do | Technology | pre-seed | 6 | HSR Layout | approved | yes | Long meetings, short lists | Upload a recording and get decisions, owners and dates. Works offline for teams that cannot use the cloud. | Team plan, 10 people | ₹1,500 a month
boxful | divya | Boxful Lessons | Education | seed | 11 | Jayanagar | approved | yes | Lessons that work without internet | A box with a year of lessons that schools open on any cheap tablet. Teachers update it once a month. | School box, 1 year | ₹18,000
tokentime | eklavya | TokenTime Clinics | Healthcare | idea | 3 | Banashankari | pending | no | No more waiting-room guesswork | Token numbers and reminders for clinics with one or two doctors. | Clinic starter plan | ₹900 a month
mitti | farida | Mitti Meter | Agriculture | pre-seed | 5 | Hebbal | approved | yes | A soil test for the price of a meal | A hand-held probe reads moisture and salts, and a phone explains what to do next in Kannada. | Soil probe | ₹2,900
swapnest | gopal | Swapnest Mobility | Transport | seed | 17 | Whitefield | approved | no | Swap, do not wait | Battery swap points at tea stalls and petrol pumps for delivery riders. | Swap pass, 30 swaps | ₹1,650
precision | hema | Precision Pins | Manufacturing | operating | 28 | Bommasandra | approved | yes | Small steel parts, on time | CNC turned pins and bushes for pump and tractor makers. Minimum order 200 pieces. | Turned steel pin, 12 mm | From ₹9 each
paisapath | irfan | PaisaPath | Finance | pre-seed | 7 | Shivajinagar | approved | yes | Money lessons in your language | Five-minute lessons on saving, loans and scams. We teach only: no selling of products and no advice. | Workshop for staff, half day | ₹12,000
shelflight | jaya | ShelfLight | Retail | idea | 2 | Indiranagar | pending | no | Count stock with a photo | Point the phone at the shelf and get tomorrow's order list. | Pilot for 5 shops | Free pilot
roasters | kiran | Tuesday Roast Company | Food and beverage | growth | 34 | Indiranagar | approved | yes | Fresh coffee, roasted on Tuesdays | We roast for forty cafés and offices. Beans leave the building within three days. | House blend, 1 kg | ₹980
beanline | kiran | Beanline Kiosks | Retail | seed | 9 | MG Road | approved | no | A coffee bar in six square metres | Ready-made kiosks for lobbies, run by the building or by us. | Kiosk, monthly rent | ₹42,000
harbourpine | leela | Harbour and Pine | Retail | operating | 12 | Yelahanka | approved | no | Furniture that fits | Fold-down desks and storage beds built for two-bedroom flats. | Fold-down desk | ₹11,500
rackshare | manoj | Rackshare Hub | Logistics | idea | 4 | Hosur Road | rejected | no | Mini-warehouses to share | Rent a rack, not a building. | Rack, monthly | ₹1,200
fifthday | neha | Fifthday Books | Professional services | growth | 19 | Malleshwaram | approved | yes | Your books, closed by the 5th | Monthly bookkeeping, filing reminders and a person who picks up the phone. | Monthly books, small agency | ₹7,500 a month
rainright | om | RainRight | Sustainability | pre-seed | 8 | JP Nagar | approved | no | Keep the rain you already get | We design and fit rainwater tanks and recharge wells for apartment blocks. | Site survey and plan | ₹6,000
kettle | rohan | Kettle Labs | Technology | growth | 41 | Domlur | approved | yes | Quiet software for busy shops | Billing, stock and staff rota in one small app used by 900 test shops. | Shop plan | ₹799 a month
medley | sneha | Medley Care | Healthcare | seed | 26 | Basavanagudi | approved | yes | Nursing visits at home | Trained nurses for dressings, injections and old-age care, with a report after each visit. | Home nurse visit | ₹650
halfload | tarun | Halfload Freight | Logistics | operating | 33 | Yeshwanthpur | approved | yes | Part loads, whole answers | Shared trucks between Bengaluru, Chennai and Hyderabad with one honest tracking page. | Part load, per tonne | From ₹3,400
campuscart | varun | Campus Cart | Education | idea | 3 | Kengeri | approved | no | The campus store run by students | Used books, lab coats and late-night noodles. | Used textbook bundle | ₹600
`);
export const AREAS = { Peenya: [13.0285, 77.5197], Koramangala: [12.9352, 77.6245], 'HSR Layout': [12.9116, 77.6474], Jayanagar: [12.925, 77.5938], Banashankari: [12.9255, 77.5468], Hebbal: [13.0354, 77.5988], Whitefield: [12.9698, 77.75], Bommasandra: [12.8168, 77.6973], Shivajinagar: [12.9857, 77.6057], Indiranagar: [12.9784, 77.6408], 'MG Road': [12.9756, 77.606], Yelahanka: [13.1007, 77.5963], 'Hosur Road': [12.905, 77.63], Malleshwaram: [13.0031, 77.5643], 'JP Nagar': [12.9063, 77.5857], Domlur: [12.9609, 77.6387], Basavanagudi: [12.9421, 77.5754], Yeshwanthpur: [13.0285, 77.5409], Kengeri: [12.9177, 77.4838] };

export const COMMUNITIES = table(['key', 'owner', 'mods', 'name', 'about'], `
founders | rohan | arjun, neha | Startup Founders Network | For people who sign the salary sheet. Rule: share a number or a lesson, not a slogan.
blr | bharat | kavya, indu | Bengaluru Business Community | Local owners, local problems. Rule: be kind, no cold selling.
techai | chirag | mehul, esha | Technology & AI | Tools, code and honest demos. Rule: say what did not work.
finance | celine | asha, irfan | Finance & Investing | Learning how money works. Rule: no tips, no "sure" returns, no paid groups.
small | hema | sameer, nadia | Small Business Owners | Shops, clinics, workshops. Rule: ask anything, answer patiently.
growth | faizan | chitra, indu | Marketing & Growth | What brought customers this month. Rule: show the cost too.
young | varun | qadir, esha | Young Entrepreneurs | Students and first jobs. Rule: no question is too small.
women | sneha | bhavna, gauri | Women in Business | Peer support and real introductions. Rule: what is said here stays here.
careers | tanvi | gauri, pallavi | Career Opportunities | Open roles and interview help. Rule: every role must show pay.
builders | kavya | chirag, mehul | Product Builders | Designers, developers and product people. Rule: critique the work, never the person.
`);

// people join these on top of their own: joined in populate.mjs
export const THREADS = table(['c', 'who', 'title', 'body', 'replies'], `
founders | arjun | How do you decide your first ten hires? | We are at fourteen people and I still interview everyone. When did you stop? | rohan: Around twenty-five. I kept the last chat, only to answer their questions.; neha: Write down what the job must produce in 90 days first. Half the hiring doubts vanish.; bhavna: For kitchens I hire on a paid trial day. It is fair to both sides.
founders | gopal | Founder salary in year one | Did you pay yourself? How much was enough to stop worrying about rent? | tarun: Rent plus groceries plus one bill. Anything less and I made scared decisions.; rohan: Same. Put it in the plan so investors see it early.
founders | farida | What do you send investors each month? | Mine is a page. Is that too short? | aditi: One page is perfect. Cash, sales, one problem, one ask.; arjun: I copy that format every month.
blr | bharat | Good halls under ₹5,000 for 40 people? | Looking around Koramangala or Indiranagar for a Saturday. | kavya: Ask co-working places on weekends, many are empty.; jatin: Check the sound system before you pay. Always.
blr | om | Water tanker prices this week | Our block paid more than last month. What did yours pay? | leela: Same here in Yelahanka, up a little.; sameer: Ours is flat. We signed for three months.
blr | sameer | Second clinic: same street or new area? | The first one is full by 6 pm. | hema: New area. Same street only splits your own customers.; sneha: Try two evenings a week in a rented room first.
techai | chirag | Small models on a laptop | We got good meeting notes from a model that runs without internet. Happy to share the test method. | esha: Yes please. Which laptop?; mehul: How long for a one-hour recording?; chirag: Eleven minutes on an ordinary office laptop in our test.
techai | mehul | What is your backup plan? | A client lost a website this week because the backup was on the same server. | rohan: Two places, and restore it once a month. A backup you never opened is a hope.
finance | celine | Reading a cash flow statement in ten minutes | Start at the bottom, then ask where the money came from. | hansa: This finally made sense to me. Thank you.; asha: Then compare it with profit. The gap is the story.
finance | irfan | How do you explain interest to a beginner? | I use a glass of water and a dripping tap. | harish: I use rent. You are renting money.; hansa: Rent is the one that worked for me.
small | hema | Customers who pay late | Three of mine are over 60 days. What works? | asha: Call before the due date, not after.; neha: Two percent off for paying in seven days worked for two of our clients.
small | nadia | First café: lease questions to ask | I read mine twice and still feel nervous. | ritika: Ask who pays for repairs, and what happens if the owner sells.; kiran: Ask for the power load in writing.
growth | faizan | Our cheapest customers came from a printed card | ₹1.10 a card in tiffin boxes beat every ad this month. | bhavna: The card was ours. Happy to see it here.; chitra: Good paper helps. People keep it on the fridge.
growth | indu | One headline, two versions | Which one makes you click: "Books closed by the 5th" or "Stop chasing receipts"? | neha: The first. It is a promise.; kavya: The second made me smile, the first made me trust you.
young | varun | Starting with ₹2,000 | What would you sell on campus? | qadir: Second-hand calculators before exams.; esha: Printed notes, with permission from whoever wrote them.
young | qadir | Balancing exams and orders | I missed two deliveries this week. | tanvi: Close the shop for exam week and say so early. People respect it.
women | bhavna | Saying no to a big order | It was good money and the wrong month. | sneha: Proud of you. A late big order costs more than a polite no.; gauri: Keep the contact warm. Offer them a date that works.
women | leela | Workshop safety for a mostly women team | What did you change first? | hema: Lights in the lane outside, then lockers.
careers | tanvi | Three lines that fix most résumés | What you did, for whom, and what changed because of it. | pallavi: I rewrote mine this way and got a call.; indu: Cut the word "passionate" too.
careers | pallavi | Analyst interviews: what to expect | Mine had a spreadsheet test with missing data. | gauri: They want to see you ask about the gaps.
builders | kavya | What did you delete this month? | We removed a dashboard nobody opened in 90 days. | chirag: We deleted sign-up questions four and five. Sign-ups rose.; uma: I need this courage.
builders | uma | Testing with five people is enough? | My manager wants fifty. | kavya: Five find most problems. Fifty tell you how common they are. Two different questions.
`);

export const EVENTS = table(['key', 'host', 'title', 'day', 'hour', 'kind', 'venue', 'seats', 'price', 'about'], `
meetup | bharat | Startup networking meetup (test) | 5 | 18 | event | Test Hall 1, Koramangala, Bengaluru | 60 | 0 | Name tags, chai and three questions to break the ice. No pitching on stage.
roundtable | rohan | Founder roundtable: hiring your first ten | 9 | 17 | event | Test Room, Domlur, Bengaluru | 8 | 500 | Eight founders, one table, two hours. Bring one hiring mistake.
investornight | aditi | Investor networking session | 12 | 19 | event | Test Lounge, Indiranagar, Bengaluru | 40 | 750 | Founders meet investors in short, timed chats. Practice event with demo money.
workshop | neha | Workshop: read your own books | 7 | 11 | event | Online | 100 | 299 | Bring last month's sheet. Leave knowing what each line means.
marketing | faizan | Marketing seminar: cards, ads and word of mouth | 16 | 16 | event | Test Auditorium, Jayanagar, Bengaluru | 120 | 399 | What it cost, what it brought. Three small brands show their numbers.
aiconf | chirag | AI and technology conference (test) | 25 | 10 | event | Test Convention Centre, Whitefield, Bengaluru | 300 | 1499 | Talks and hands-on tables. Every demo must run live.
smallbiz | hema | Small business meetup | 3 | 18 | event | Test Workshop, Bommasandra, Bengaluru | 3 | 0 | A factory floor walk, then dinner. Only three places.
launch | chitra | Product launch rehearsal | 6 | 15 | event | Test Studio, Chennai | 25 | 0 | We rehearse a product launch end to end and take notes.
seminar | divya | Entrepreneurship seminar for teachers | 20 | 14 | event | Online | 200 | 0 | How a classroom idea becomes a small company.
pronet | gauri | Professional networking evening | 14 | 18 | event | Test Terrace, Lower Parel, Mumbai | 50 | 250 | For HR, finance and operations people.
special | jatin | DEDRO Special: the year in business (test) | 10 | 19 | event | Test Theatre, MG Road, Bengaluru | 150 | 999 | A stage show about the year, with a quiz at the end.
community | nadia | Community breakfast | -12 | 9 | event | Test Café, Panaji, Goa | 30 | 0 | We cooked, we talked, we washed up together.
`);

// rounds: state open, closed (reached), missed (closed without reaching), done by populate.mjs
export const ROUNDS = table(['co', 'title', 'goal', 'min', 'days', 'state', 'about', 'pledges'], `
leafloop | A third pressing line | 1500000 | 10000 | 32 | open | One more machine takes us from 60,000 to 110,000 boxes a month. Money goes to the machine, moulds and wiring. | aditi 100000, devendra 75000, ishita 40000, komal 90000
tiffintrail | Second kitchen, Whitefield | 900000 | 5000 | 21 | open | Rent deposit, two stoves and cold storage for a kitchen near the offices that already asked us. | aditi 50000, hansa 5000, komal 60000, uma 15000
minutes | Offline version for hospitals and courts | 2000000 | 25000 | 45 | open | Pay two engineers for eight months to finish the version that never sends data out. | bikram 150000, rohan 50000, celine 25000
boxful | 500 school boxes | 1200000 | 5000 | 28 | open | Buy hardware in one batch, which cuts the price per box by a fifth. | elina 30000, hansa 5000, gautam 100000
mitti | Field trial with 200 farms | 200000 | 5000 | 5 | closed | Probes and travel for one growing season across four taluks. | ishita 80000, aditi 70000, devendra 50000
swapnest | 40 more swap points | 5000000 | 50000 | 38 | open | Batteries are most of the cost. We would start with the ten busiest lanes. | gautam 150000, tarun 60000
paisapath | Lessons in three more languages | 400000 | 1000 | 18 | open | Writers, voice artists and a year of hosting. | hansa 3000, jeevan 10000, elina 15000, varun 1000
harbourpine | A showroom | 800000 | 10000 | 4 | missed | A small showroom so people can try the desks. | komal 30000, devendra 20000
rainright | Survey team for the monsoon | 300000 | 2000 | 25 | open | Two survey teams for the season when every block calls at once. | ishita 45000, jeevan 5000
medley | Nurse training room | 1000000 | 10000 | 30 | open | A practice room with beds and dummies, so nurses train before they visit homes. | elina 60000, rohan 40000, gautam 80000
`);
// What a founder also has to write before a round can be sent in. use | who pays | risks
export const ROUND_TEXT = Object.fromEntries(table(['co', 'use', 'pays', 'risks'], `
leafloop | ₹9 lakh for the press, ₹4 lakh for moulds, ₹2 lakh for wiring and permits. | Food brands and caterers pay per box, every month, in advance of delivery. | A wet season raises the price of dry waste. One customer is a third of our sales.
tiffintrail | ₹4 lakh deposit, ₹3 lakh stoves and cold room, ₹2 lakh for two months of wages. | Offices pay per desk per month. Cooks are paid weekly from that. | Offices can switch to remote work. A kitchen can fail an inspection.
minutes | Two engineers for eight months, and a security check by an outside firm. | Teams pay per seat each month. Hospitals would pay by the year. | Bigger companies may add the same feature. Courts decide slowly.
boxful | 500 tablets, cases and memory cards, bought together. | Schools pay once a year per box, trusts often pay for them. | Tablets can break in transit. School budgets come late.
mitti | Probes, travel and a season of field staff in four talukas. | Farmer groups pay per test, shops pay for a probe. | One bad monsoon can hide the result of the trial.
swapnest | Batteries for 40 points, cabinets and insurance. | Riders buy a pass of 30 swaps. Shops get a share of each swap. | Battery prices move. Rules for swap points may change.
paisapath | Three writers, voice artists and one year of hosting. | Employers pay for half-day workshops. Lessons stay free. | People may not finish lessons. Workshops depend on a few employers.
harbourpine | Rent and fittings for a small showroom, for one year. | People pay when they order, the rest on delivery. | Rent stays when sales are slow.
rainright | Two survey teams, one van and tools for five months. | Housing societies pay for a survey, then for the work. | Work stops when it rains hard. Societies decide in yearly meetings.
medley | Beds, dummies, a trainer and six months of rent. | Families pay per visit, hospitals pay per month. | Trained nurses may leave for hospitals.
precision | A second CNC lathe, tooling and three months of steel. | Pump and tractor makers pay in 45 days, by the piece. | Steel prices. Two customers are half of our orders.
kettle | Six people for a year and a move to a bigger server. | Shops pay ₹799 a month. | Shops close often, so we must keep finding new ones.
beanline | Three kiosks and their first stock. | Offices pay rent for a kiosk, visitors pay for coffee. | If a building empties, the kiosk earns nothing.
halfload | Two used trucks and tracking devices. | Senders pay per tonne, half before loading. | Fuel prices and empty return trips.
fifthday | A tax lead and new office for ten people. | Agencies pay every month for closed books. | People trust an accountant they know, so growth is slow.
`).map((x) => [x.co, x]));
// Rounds that are not open yet: one for every answer DEDRO can give. state: submitted, under_review, more_info, rejected, draft
export const REVIEWS = table(['co', 'title', 'goal', 'min', 'days', 'state', 'about', 'note'], `
precision | A second lathe | 1800000 | 10000 | 40 | submitted | Our one lathe runs two shifts. A second one lets us say yes to the orders we send away. |
kettle | Shops outside the metros | 4000000 | 25000 | 50 | under_review | We want to open in twelve smaller cities, with one trainer in each. |
beanline | Three kiosks in tech parks | 1200000 | 10000 | 35 | more_info | Three parks have asked for a kiosk. We need the first three built. | Please say which three parks, and add one line about the rent agreement.
halfload | Two trucks, money back in a year | 2500000 | 20000 | 30 | rejected | Everybody who joins gets their money back in twelve months, plus a third on top. | A round cannot promise a return. Remove the promise and explain the risks, then send it again.
fifthday | A tax team | 900000 | 5000 | 60 | draft | Two more people who only do tax, so the bookkeeping team can finish on time. |
`);
export const IDEAS = table(['who', 'title', 'category', 'problem', 'solution', 'details', 'needs', 'fans'], `
nadia | Café kitchen for hire at night | Food and beverage | Café kitchens sit empty from 10 pm, while home bakers have no legal kitchen to use. | Rent the kitchen by the hour at night, with a checklist and a cleaner included. | Customers: home bakers and caterers. Money: hourly rent, shared with the café. Stage: talking to two cafés. | Co-founder, Legal help | kiran, aditi
esha | Tailor orders on a map | Technology | Small tailors lose measurements and forget dates. | A free order book on the phone that keeps measurements and reminds both sides. | Customers: tailoring shops. Money: a small fee for reminders. Stage: tested with one shop. | Designer, Mentor | chirag, uma, chitra
omkar | Onion sheds with a thermometer | Agriculture | A fifth of stored onions rot because nobody notices the heat. | A cheap sensor that calls the farmer when the shed gets too hot. | Customers: storage sheds. Money: yearly fee. Stage: idea. | Hardware help, Funding | farida, ishita
qadir | Hostel laundry that comes back | Services | Clothes go missing in shared hostel laundry. | Tagged bags, pick-up on Tuesday, back on Thursday. | Customers: students. Money: per bag. Stage: 30 test orders. | Co-founder | varun, hansa
sameer | Exercise videos from your own physio | Healthcare | Patients forget their exercises by the second day. | The physio records three short clips and the phone reminds the patient. | Customers: clinics. Money: monthly fee. Stage: used in my clinic. | Developer, Investor | elina, sneha
tanvi | Mock interviews with working people | Education | Graduates practise interviews with friends who also never had one. | Thirty minutes with someone from the trade, for the price of a movie. | Customers: graduates. Money: per session. Stage: 12 sessions run. | Mentors, Marketing | gauri, divya
kavya | Returns counter shared by online shops | Logistics | Returning a parcel takes three calls and a day at home. | One counter in the neighbourhood that takes returns for every shop. | Customers: online shops. Money: fee per return. Stage: survey done. | Partner shops, Funding | tarun, komal
leela | Repair passport for furniture | Sustainability | People throw away good furniture because nobody knows how it was built. | A code on each piece opens the plan, the parts and nearby repairers. | Customers: furniture makers. Money: per code. Stage: drawing. | Developer | chitra, ishita
lalit | Shared stall at export fairs | Retail | One small workshop cannot pay for a stall abroad. | Ten workshops share one stall and one trained seller. | Customers: craft workshops. Money: share of stall plus commission. Stage: five workshops said yes. | Partners, Funding | devendra
varun | Campus club accounts that anyone can check | Education | Club money is a notebook and a lot of trust. | A shared book where every student can see each expense. | Customers: colleges. Money: yearly plan. Stage: used by our club. | Mentor, Designer | asha, irfan, uma
`);

export const JOBS = table(['co', 'title', 'kind', 'mode', 'pay', 'days', 'about', 'people'], `
leafloop | Machine operator, pressing line | job | onsite | ₹22,000 a month | 25 | Run one pressing line, check box strength every hour and keep the floor safe. Training given. | dinesh screening, omkar applied
leafloop | Sales associate, restaurants | job | hybrid | ₹28,000 a month plus bonus | 18 | Visit restaurants, leave samples, follow up twice. Kannada and English needed. | faizan rejected, qadir applied
tiffintrail | Delivery operations assistant | job | onsite | ₹24,000 a month | 14 | Plan 12 lunch routes each morning and fix problems before noon. | dinesh hired, pallavi interview
tiffintrail | Menu photographer | gig | onsite | ₹6,000 for two days | 9 | Photograph 40 home dishes in daylight. Bring your own camera. | chitra offer, qadir screening
minutes | Python engineer, offline models | job | remote | ₹1,10,000 a month | 30 | Make our models smaller and faster on ordinary laptops. | mehul interview, esha applied
minutes | Research assistant (intern) | internship | hybrid | ₹18,000 a month | 20 | Listen to test recordings and mark mistakes in our notes. Careful ears wanted. | esha offer, pallavi rejected
boxful | Lesson writer, class 6 science | gig | remote | ₹1,200 a lesson | 22 | Write short lessons that a teacher can read aloud. | indu hired, tanvi applied
boxful | School partnerships executive | job | hybrid | ₹35,000 a month | 27 | Visit schools in two districts and train teachers on the box. | tanvi screening
mitti | Field assistant | job | onsite | ₹20,000 a month | 12 | Visit farms, run soil tests and explain results in Kannada. | omkar interview
swapnest | Swap point supervisor | job | onsite | ₹26,000 a month | 16 | Look after ten swap points. Riding licence needed. | dinesh applied
precision | Quality inspector | job | onsite | ₹27,000 a month | 19 | Measure parts, keep records, say stop when something is wrong. | pallavi applied
paisapath | Social media manager | job | remote | ₹32,000 a month | 24 | Turn lessons into short posts in two languages. No promises about returns, ever. | faizan screening, indu interview
roasters | Accounting assistant | job | hybrid | ₹25,000 a month | 15 | Daily sales entry, supplier bills and month-end help. | asha rejected, qadir applied
roasters | Event coordinator, tasting nights | gig | onsite | ₹3,500 a night | 11 | Set up, welcome guests, pack down. Three nights a month. | jatin hired, bharat applied
beanline | Kiosk barista | job | onsite | ₹19,000 a month | 13 | Open the kiosk at 7:30, make good coffee, close the till. | nadia offer
harbourpine | Graphic designer, catalogue | gig | remote | ₹15,000 fixed | 10 | A 24-page catalogue from our photos and sizes. | chitra hired
fifthday | Business development executive | job | hybrid | ₹40,000 a month | 26 | Speak to agencies, understand their books, write simple offers. | kavya applied, faizan interview
kettle | Content writer, help pages | job | remote | ₹45,000 a month | 21 | Rewrite 60 help pages so a new shop owner needs no call. | indu applied, chitra rejected
medley | Digital marketing assistant | internship | hybrid | ₹15,000 a month | 17 | Local ads, simple reports and patient replies to families. | esha rejected, tanvi applied
halfload | Night desk coordinator | job | onsite | ₹29,000 a month | -4 | Closed role: trucks move at night, so do the questions. | dinesh rejected
`);
