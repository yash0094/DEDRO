// Word lists for the FAKE demo data (private companies, people, posts). Nothing here names a real person or a real listed company.
// Regions: names are picked to match the city, so a Chennai user reads like a Chennai user.

export const REGIONS = {
  kannada:  { m: ['Suresh','Manjunath','Prakash','Harish','Naveen','Kiran','Vinay','Chetan','Darshan','Mahesh','Girish','Shashank'], f: ['Lakshmi','Divya','Pooja','Shruthi','Anusha','Deepa','Chaitra','Spoorthi','Rashmi','Bhavya','Meghana','Sneha'], s: ['Gowda','Shetty','Hegde','Rao','Naik','Bhat','Murthy','Reddy','Kulkarni','Patil','Acharya','Nayak','Kamath','Prabhu'] },
  tamil:    { m: ['Karthik','Arun','Vignesh','Senthil','Prakash','Dinesh','Ganesh','Balaji','Murugan','Rajesh','Sathish','Hari'], f: ['Priya','Kavitha','Meena','Divya','Deepika','Lavanya','Janani','Revathi','Swetha','Nandhini','Anitha','Keerthana'], s: ['Iyer','Subramanian','Venkatesan','Krishnan','Narayanan','Pillai','Natarajan','Raman','Sundaram','Chandran','Rajan','Selvam','Balasubramanian','Gopal'] },
  telugu:   { m: ['Srinivas','Ravi','Venkat','Sandeep','Mahesh','Pavan','Naresh','Kishore','Anil','Teja','Rohit','Harsha'], f: ['Sravani','Lakshmi','Swathi','Bhavana','Divya','Harika','Sirisha','Pranavi','Mounika','Keerthi','Sowmya','Anusha'], s: ['Reddy','Naidu','Rao','Chowdary','Varma','Raju','Prasad','Sastry','Goud','Yadav','Murthy','Kumar','Babu','Chary'] },
  malayalam:{ m: ['Anil','Rahul','Vishnu','Arjun','Sreejith','Jithin','Nikhil','Sajeev','Midhun','Abhilash','Praveen','Unni'], f: ['Anjali','Athira','Neethu','Remya','Aswathy','Sruthi','Manju','Reshma','Gayathri','Nimisha','Divya','Anitha'], s: ['Nair','Menon','Pillai','Kurup','Varghese','Thomas','Mathew','Joseph','Panicker','Warrier','Nambiar','George','Philip','Kuruvilla'] },
  hindi:    { m: ['Amit','Rahul','Vikas','Ankit','Rohit','Manish','Pankaj','Sachin','Deepak','Nitin','Gaurav','Ashish'], f: ['Neha','Pooja','Priyanka','Sneha','Ritu','Anjali','Kavita','Swati','Shweta','Nidhi','Komal','Megha'], s: ['Sharma','Verma','Gupta','Singh','Yadav','Mishra','Tiwari','Agarwal','Pandey','Chauhan','Saxena','Srivastava','Joshi','Kapoor'] },
  marathi:  { m: ['Swapnil','Omkar','Rahul','Amol','Sagar','Pratik','Nilesh','Yogesh','Ketan','Tushar','Akash','Siddharth'], f: ['Snehal','Pooja','Rutuja','Aarti','Manasi','Pranali','Shweta','Gauri','Madhuri','Sayali','Namrata','Ketaki'], s: ['Patil','Kulkarni','Deshmukh','Joshi','Jadhav','Shinde','More','Pawar','Gaikwad','Bhosale','Kale','Chavan','Phadke','Deshpande'] },
  gujarati: { m: ['Jignesh','Hardik','Chirag','Nirav','Parth','Dhruv','Mehul','Kunal','Bhavin','Jaydeep','Vishal','Harsh'], f: ['Hetal','Krupa','Dhara','Riddhi','Nidhi','Foram','Jinal','Khushbu','Mansi','Pinal','Bhumi','Disha'], s: ['Patel','Shah','Mehta','Desai','Joshi','Trivedi','Parikh','Thakkar','Modi','Soni','Bhatt','Vyas','Chokshi','Gandhi'] },
  bengali:  { m: ['Subhajit','Arnab','Soumya','Debashish','Sourav','Abhijit','Rajib','Tanmoy','Anirban','Sayan','Partha','Indranil'], f: ['Sreya','Moumita','Ananya','Tanushree','Riya','Sudipta','Debjani','Poulami','Ishita','Madhumita','Payel','Shreya'], s: ['Banerjee','Chatterjee','Mukherjee','Das','Ghosh','Bose','Sen','Dutta','Roy','Chakraborty','Sarkar','Bhattacharya','Mitra','Saha'] },
  punjabi:  { m: ['Harpreet','Gurpreet','Jaspreet','Manpreet','Navdeep','Amandeep','Karanveer','Simranjeet','Rajvir','Tejinder','Balwinder','Inderjit'], f: ['Simran','Harleen','Navneet','Jasleen','Gurleen','Manpreet','Kiran','Rupinder','Amrita','Paramjit','Sukhmani','Tanvi'], s: ['Singh','Kaur','Sidhu','Gill','Bajwa','Dhillon','Sandhu','Grewal','Bhatia','Arora','Malhotra','Chopra','Walia','Sethi'] },
};

// city: [region, [anchor points inside the city: lat, lng, area name]]. Companies get one anchor plus a small random offset (about 1 km), so pins stay on land inside the city.
export const CITIES = {
  Bengaluru: ['kannada', [[12.9352, 77.6245, 'Koramangala'], [12.9784, 77.6408, 'Indiranagar'], [12.9698, 77.7500, 'Whitefield'], [12.9121, 77.6446, 'HSR Layout'], [13.0358, 77.5970, 'Hebbal'], [12.9250, 77.5938, 'Jayanagar']]],
  Mumbai: ['marathi', [[19.0596, 72.8295, 'Bandra'], [19.1136, 72.8697, 'Andheri'], [18.9220, 72.8347, 'Fort'], [19.0176, 72.8562, 'Lower Parel'], [19.1197, 72.9051, 'Powai']]],
  Delhi: ['hindi', [[28.6315, 77.2167, 'Connaught Place'], [28.5494, 77.2001, 'Hauz Khas'], [28.5355, 77.2639, 'Nehru Place'], [28.6692, 77.2300, 'Civil Lines']]],
  'New Delhi': ['hindi', [[28.6315, 77.2167, 'Connaught Place'], [28.5672, 77.2100, 'Safdarjung'], [28.5494, 77.2501, 'Okhla']]],
  Hyderabad: ['telugu', [[17.4435, 78.3772, 'HITEC City'], [17.4239, 78.4738, 'Secunderabad'], [17.4126, 78.4071, 'Jubilee Hills'], [17.4401, 78.3489, 'Gachibowli']]],
  Chennai: ['tamil', [[13.0418, 80.2341, 'T. Nagar'], [13.0067, 80.2206, 'Guindy'], [12.9516, 80.2400, 'Velachery'], [13.0827, 80.2707, 'Egmore']]],
  Kolkata: ['bengali', [[22.5726, 88.3639, 'Park Street'], [22.5800, 88.4300, 'Salt Lake'], [22.5958, 88.2636, 'Howrah']]],
  Pune: ['marathi', [[18.5590, 73.7868, 'Baner'], [18.5362, 73.8940, 'Kalyani Nagar'], [18.5204, 73.8567, 'Shivajinagar'], [18.5913, 73.7389, 'Hinjewadi']]],
  Ahmedabad: ['gujarati', [[23.0300, 72.5800, 'Navrangpura'], [23.0395, 72.5066, 'Satellite'], [23.0225, 72.5714, 'Ellis Bridge']]],
  Jaipur: ['hindi', [[26.9124, 75.7873, 'C-Scheme'], [26.8505, 75.8052, 'Malviya Nagar']]],
  Surat: ['gujarati', [[21.1702, 72.8311, 'Athwa'], [21.1959, 72.7933, 'Vesu']]],
  Lucknow: ['hindi', [[26.8467, 80.9462, 'Hazratganj'], [26.8700, 81.0200, 'Gomti Nagar']]],
  Kochi: ['malayalam', [[9.9816, 76.2999, 'Kakkanad'], [9.9312, 76.2673, 'Ernakulam'], [10.0159, 76.3419, 'Edappally']]],
  Chandigarh: ['punjabi', [[30.7333, 76.7794, 'Sector 17'], [30.7046, 76.8010, 'Industrial Area']]],
  Indore: ['hindi', [[22.7196, 75.8577, 'Vijay Nagar'], [22.7533, 75.8937, 'Palasia']]],
  Gurugram: ['hindi', [[28.4595, 77.0266, 'Cyber City'], [28.4421, 77.0600, 'Udyog Vihar'], [28.4089, 77.0420, 'Sohna Road']]],
  Noida: ['hindi', [[28.5355, 77.3910, 'Sector 62'], [28.5700, 77.3200, 'Sector 18']]],
  Mysuru: ['kannada', [[12.2958, 76.6394, 'Vijayanagar'], [12.3050, 76.6550, 'Devaraja Mohalla']]],
  Coimbatore: ['tamil', [[11.0168, 76.9558, 'RS Puram'], [11.0300, 77.0300, 'Peelamedu']]],
  Nagpur: ['marathi', [[21.1458, 79.0882, 'Sitabuldi'], [21.1200, 79.0600, 'Dharampeth']]],
  Bhopal: ['hindi', [[23.2599, 77.4126, 'MP Nagar'], [23.2300, 77.4300, 'Arera Colony']]],
  Visakhapatnam: ['telugu', [[17.7231, 83.3013, 'Siripuram'], [17.7400, 83.3400, 'MVP Colony']]],
  Thiruvananthapuram: ['malayalam', [[8.5241, 76.9366, 'Kowdiar'], [8.5570, 76.8810, 'Technopark']]],
  Mangaluru: ['kannada', [[12.9141, 74.8560, 'Hampankatta'], [12.9000, 74.8500, 'Kadri']]],
  Vadodara: ['gujarati', [[22.3072, 73.1812, 'Alkapuri'], [22.3300, 73.1600, 'Gotri']]],
  Faridabad: ['hindi', [[28.4089, 77.3178, 'Sector 15']]],
  Ghaziabad: ['hindi', [[28.6692, 77.4538, 'Indirapuram']]],
  Thrissur: ['malayalam', [[10.5276, 76.2144, 'Round South']]],
  Udaipur: ['hindi', [[24.5854, 73.7125, 'Fateh Sagar']]],
  Bhubaneswar: ['bengali', [[20.2961, 85.8245, 'Saheed Nagar']]],
  Guwahati: ['bengali', [[26.1445, 91.7362, 'Dispur']]],
  Kanpur: ['hindi', [[26.4499, 80.3319, 'Civil Lines']]],
  Kota: ['hindi', [[25.2138, 75.8648, 'Talwandi']]],
  Valsad: ['gujarati', [[20.5992, 72.9342, 'Valsad Town']]],
};
// Where fake people / fake private companies live (weighted: big hubs get more).
export const HUBS = [['Bengaluru', 18], ['Mumbai', 14], ['Delhi', 6], ['New Delhi', 4], ['Hyderabad', 11], ['Chennai', 8], ['Pune', 8], ['Gurugram', 6], ['Noida', 4], ['Kolkata', 4], ['Ahmedabad', 4], ['Kochi', 3], ['Jaipur', 2], ['Chandigarh', 2], ['Indore', 2], ['Coimbatore', 2], ['Mysuru', 1], ['Lucknow', 1], ['Surat', 1], ['Nagpur', 1], ['Bhopal', 1], ['Visakhapatnam', 1], ['Thiruvananthapuram', 1], ['Mangaluru', 1], ['Vadodara', 1]];

export const SECTORS = {
  'SaaS': { words: ['Cloud','Stack','Flow','Ledger','Desk','Grid','Pilot','Loop'], tag: ['software that small teams actually enjoy using', 'workflow tools for growing Indian businesses', 'simple software for finance and operations teams'], skills: ['React','Node.js','AWS','Product','Sales','SQL'] },
  'Fintech': { words: ['Pay','Credit','Vault','Fin','Cash','Ledger','Rupee','Coin'], tag: ['credit and payments for people banks overlook', 'money tools for the next hundred million Indians', 'lending infrastructure for small merchants'], skills: ['Risk','Payments','Python','Compliance','Backend','SQL'] },
  'Healthtech': { words: ['Care','Cure','Vita','Medi','Heal','Pulse','Nova','Well'], tag: ['affordable primary care through a phone', 'diagnostics that come to your door', 'better follow-ups for chronic patients'], skills: ['Healthcare','Python','UX','Operations','Regulatory','ML'] },
  'Edtech': { words: ['Learn','Gurukul','Shala','Scholar','Vidya','Class','Mentor','Pathway'], tag: ['job-ready skills in regional languages', 'exam prep that adapts to every student', 'practical courses taught by working engineers'], skills: ['Teaching','Content','Growth','React Native','Design','Analytics'] },
  'Agritech': { words: ['Kisan','Harvest','Agro','Krishi','Farm','Fasal','Mandi','Seed'], tag: ['fair prices for farmers, fresh produce for cities', 'soil and weather advice in the farmer\'s language', 'cold-chain for small growers'], skills: ['Supply chain','Agronomy','IoT','Sales','Operations','GIS'] },
  'E-commerce': { words: ['Bazaar','Cart','Haat','Dukaan','Kart','Shop','Mart','Basket'], tag: ['online shops for local sellers', 'curated everyday essentials delivered fast', 'direct-from-maker home and lifestyle brands'], skills: ['Marketing','Logistics','Category','SEO','Growth','Ops'] },
  'Logistics': { words: ['Move','Haul','Ship','Route','Cargo','Fleet','Dispatch','Lane'], tag: ['trucking that runs on a single app', 'last-mile delivery for small cities', 'warehousing without the paperwork'], skills: ['Operations','Routing','Python','Fleet','Sales','SQL'] },
  'Cleantech': { words: ['Solar','Sun','Green','Volt','Eco','Surya','Renew','Charge'], tag: ['rooftop solar made simple for MSMEs', 'EV charging for apartment complexes', 'turning farm waste into usable energy'], skills: ['Energy','Electrical','Project management','Sales','IoT','Finance'] },
  'D2C': { words: ['Roots','Naturals','Pure','Craft','Kitchen','Beans','Leaf','Spice'], tag: ['everyday food made the old way', 'skincare built for Indian weather', 'honest snacks without the junk'], skills: ['Brand','Marketing','Supply chain','Retail','Design','Finance'] },
  'AI': { words: ['Mind','Neural','Lens','Sense','Brain','Vector','Cortex','Insight'], tag: ['AI assistants that speak Indian languages', 'computer vision for factories', 'document understanding for banks and insurers'], skills: ['Machine learning','Python','NLP','MLOps','Research','Data'] },
  'Manufacturing': { words: ['Forge','Works','Tools','Mech','Alloy','Cast','Precision','Fab'], tag: ['precision parts for global buyers', 'small-batch manufacturing, made easy to order', 'automation for the shop floor'], skills: ['CAD','Quality','Supply chain','Lean','Automation','Sales'] },
  'Hospitality': { words: ['Stay','Table','Brew','Nest','Trail','Hearth','Bite','Tavern'], tag: ['small stays with big character', 'cloud kitchens people come back to', 'experiences that bring travellers closer to villages'], skills: ['Hospitality','F&B','Marketing','Operations','Finance','Design'] },
  'Media': { words: ['Reel','Studio','Story','Frame','Voice','Press','Tune','Canvas'], tag: ['vernacular video made with creators', 'podcasts and newsletters for niche audiences', 'short stories for the phone-first reader'], skills: ['Video','Editing','Content','Social media','Audio','Brand'] },
  'Real Estate': { words: ['Homes','Space','Nirman','Plot','Abode','Roof','Brick','Urban'], tag: ['transparent rentals for young professionals', 'affordable housing built faster', 'co-working spaces in tier-2 cities'], skills: ['Sales','Legal','Construction','Finance','Marketing','CRM'] },
  'Biotech': { words: ['Gene','Bio','Helix','Cell','Lab','Enzyme','Culture','Spectra'], tag: ['low-cost diagnostics from local research', 'lab tools built in India', 'bio-based materials for packaging'], skills: ['Biology','Lab','Regulatory','Research','Data','Quality'] },
  'Gaming': { words: ['Play','Quest','Pixel','Arena','Joy','Game','Level','Dice'], tag: ['casual games for the next billion players', 'esports communities for college students', 'storytelling games rooted in Indian myths'], skills: ['Unity','Game design','Art','Community','Analytics','Marketing'] },
  'Legal & Compliance': { words: ['Law','Comply','Nyay','Filing','Audit','Clause','Vidhi','Shield'], tag: ['company registrations and filings without the queue', 'contracts for small businesses', 'GST and payroll compliance on autopilot'], skills: ['Legal','Compliance','Accounting','Product','Operations','Sales'] },
};
const PREFIX = ['Kaveri','Nilgiri','Sahyadri','Vindhya','Aravali','Narmada','Godavari','Ganga','Yamuna','Sutlej','Brahma','Krishna','Tungabhadra','Satpura','Malabar','Konkan','Deccan','Coromandel','Himalaya','Thar','Sundar','Ananta','Tara','Meru','Prana','Veda','Arya','Indus','Lotus','Mango','Banyan','Peepal','Neem','Tulsi','Chai','Masala','Jugaad','Desi','Bharat','Nova','Zen','Pixel','Quanta','Orbit','Ember','Atlas','Lumen','Kite','Falcon','Otter','Cobalt','Indigo','Saffron','Teal','Amber','Cedar','Maple','Willow','Harbor','Summit'];
const SUFFIX = ['Technologies','Labs','Systems','Ventures','Solutions','Works','Networks','Analytics','Industries','Foods','Mobility','Health','Energy','Logistics','Brands','Studio','Collective','Robotics','Payments','Learning'];
export const companyNameParts = { PREFIX, SUFFIX };

export const STAGES = [['idea', 6], ['pre-seed', 18], ['seed', 28], ['series-a', 16], ['growth', 10], ['operating', 22]];
export const JOB_TITLES = {
  job: ['Backend Engineer','Frontend Developer','Product Manager','Sales Executive','Operations Manager','Data Analyst','Customer Success Associate','UI/UX Designer','Finance Associate','Business Development Manager','QA Engineer','Android Developer','Growth Marketer','HR Generalist','Supply Chain Analyst'],
  internship: ['Marketing Intern','Software Engineering Intern','Data Analytics Intern','Content Writing Intern','Design Intern','Finance Intern','Operations Intern','Sales Intern'],
  gig: ['Logo and brand kit','Landing page build','Social media posts (10)','Product photography','Excel dashboard','Translate app text to Kannada','Pitch deck design','Video edit (2 min reel)','Market research summary','Data entry (500 rows)','Bug fixing sprint','Customer calls (20 leads)'],
};
export const PAY = { job: ['₹6–9 LPA','₹9–14 LPA','₹12–18 LPA','₹18–28 LPA','₹4–6 LPA','₹8–12 LPA'], internship: ['₹8,000 / month','₹12,000 / month','₹15,000 / month','₹20,000 / month','₹10,000 / month'], gig: ['₹1,500','₹2,500','₹4,000','₹6,000','₹8,000','₹12,000','₹3,000'] };

export const EVENT_KINDS = ['Founders Meetup','Pitch Night','Investor Office Hours','Startup Weekend','Product Workshop','Demo Day','Fundraising 101','Women in Tech Mixer','Angel Syndicate Briefing','Growth Marketing Masterclass','Hardware Founders Circle','Open Mic for Ideas','D2C Brand Clinic','AI in Practice Roundtable','Finance for Founders'];
export const VENUES = {
  Bengaluru: ['91springboard, Koramangala','WeWork Galaxy, Residency Road','Cubbon Park Pavilion','The Hive, Indiranagar','NASSCOM Warehouse, Whitefield'], Mumbai: ['Social, Lower Parel','Powai Startup Hub','BKC Convention Room','Bandra Co-work'], Delhi: ['IIC Annexe, Lodhi Road','Hauz Khas Social'], 'New Delhi': ['Nehru Place Co-work','IIC Annexe, Lodhi Road'],
  Hyderabad: ['T-Hub, Raidurg','HITEC City Co-work','Jubilee Hills Cafe'], Chennai: ['IITM Research Park','Guindy Co-work','T. Nagar Community Hall'], Pune: ['Baner Co-work','Kalyani Nagar Cafe','MCCIA Hall'], Gurugram: ['Cyber Hub Co-work','Udyog Vihar Hall'], Kolkata: ['Salt Lake Co-work','Park Street Cafe'], Kochi: ['Startup Village, Kalamassery','Kakkanad Co-work'],
};
export const COMMUNITY_NAMES = ['First-time Founders India','Bengaluru Startup Circle','Angel Investors Lounge','Women in Business','D2C Brand Builders','Fintech Builders India','AI Builders Guild','Hyderabad Product Folks','Mumbai Money Club','Delhi NCR Founders','Chennai Tech Collective','Pune Startup Cafe','Kerala Entrepreneurs','Gujarat Business Network','Student Founders','Bootstrappers Anonymous','Climate Tech India','Health Startups Forum','Agri Founders','Hiring and Careers Desk','Small Business Finance','Product Managers India','Sales Playbook Club','Design for Startups','Early Stage Investing 101','Side-hustle Stories','Freelancers Hub','Manufacturing Makers','Edtech Educators','Remote Work India','Content Creators for Business','Legal Basics for Founders','Fundraising Q&A','Growth Hackers India','Retail and Kirana Digital','Gaming Studios India','Media and Podcast Makers','Real Estate Founders','Logistics Operators','Tier-2 Startups','Pune Product Meetup','Kolkata Founders Adda','Jaipur Handicraft Business','Coimbatore Manufacturing','Indore Startup Circle','Mysuru Makers','Chandigarh Founders','Kochi Spice Route Startups','Lucknow Business Circle','Surat Textile Tech'];
