// REAL listed companies (NSE symbols). Only public facts are attached to them: name, symbol, sector, head-office city,
// prices and quarterly results (loaded from files you download yourself, see README). No invented posts, pitches or quotes.
// Head-office cities are from general knowledge: spot-check before any public use.
const RAW = `
RELIANCE|Reliance Industries|Energy|Mumbai
ONGC|Oil and Natural Gas Corporation|Energy|New Delhi
IOC|Indian Oil Corporation|Energy|New Delhi
BPCL|Bharat Petroleum Corporation|Energy|Mumbai
HINDPETRO|Hindustan Petroleum Corporation|Energy|Mumbai
GAIL|GAIL (India)|Energy|New Delhi
OIL|Oil India|Energy|Noida
IGL|Indraprastha Gas|Energy|New Delhi
PETRONET|Petronet LNG|Energy|New Delhi
COALINDIA|Coal India|Mining|Kolkata
NMDC|NMDC|Mining|Hyderabad
NTPC|NTPC|Power|New Delhi
POWERGRID|Power Grid Corporation of India|Power|Gurugram
ADANIPOWER|Adani Power|Power|Ahmedabad
ADANIGREEN|Adani Green Energy|Power|Ahmedabad
TATAPOWER|Tata Power Company|Power|Mumbai
JSWENERGY|JSW Energy|Power|Mumbai
NHPC|NHPC|Power|Faridabad
IEX|Indian Energy Exchange|Power|Noida
ADANIENT|Adani Enterprises|Conglomerate|Ahmedabad
ADANIPORTS|Adani Ports and Special Economic Zone|Infrastructure|Ahmedabad
HDFCBANK|HDFC Bank|Banking|Mumbai
ICICIBANK|ICICI Bank|Banking|Mumbai
SBIN|State Bank of India|Banking|Mumbai
AXISBANK|Axis Bank|Banking|Mumbai
KOTAKBANK|Kotak Mahindra Bank|Banking|Mumbai
INDUSINDBK|IndusInd Bank|Banking|Mumbai
BANKBARODA|Bank of Baroda|Banking|Vadodara
PNB|Punjab National Bank|Banking|New Delhi
CANBK|Canara Bank|Banking|Bengaluru
UNIONBANK|Union Bank of India|Banking|Mumbai
IDFCFIRSTB|IDFC First Bank|Banking|Mumbai
FEDERALBNK|Federal Bank|Banking|Kochi
AUBANK|AU Small Finance Bank|Banking|Jaipur
BANDHANBNK|Bandhan Bank|Banking|Kolkata
YESBANK|Yes Bank|Banking|Mumbai
RBLBANK|RBL Bank|Banking|Mumbai
INDIANB|Indian Bank|Banking|Chennai
BANKINDIA|Bank of India|Banking|Mumbai
BAJFINANCE|Bajaj Finance|Financial Services|Pune
BAJAJFINSV|Bajaj Finserv|Financial Services|Pune
SHRIRAMFIN|Shriram Finance|Financial Services|Mumbai
CHOLAFIN|Cholamandalam Investment and Finance|Financial Services|Chennai
MUTHOOTFIN|Muthoot Finance|Financial Services|Kochi
MANAPPURAM|Manappuram Finance|Financial Services|Thrissur
PFC|Power Finance Corporation|Financial Services|New Delhi
RECLTD|REC Limited|Financial Services|Gurugram
LICHSGFIN|LIC Housing Finance|Financial Services|Mumbai
M&MFIN|Mahindra and Mahindra Financial Services|Financial Services|Mumbai
HDFCAMC|HDFC Asset Management Company|Financial Services|Mumbai
SBICARD|SBI Cards and Payment Services|Financial Services|Gurugram
JIOFIN|Jio Financial Services|Financial Services|Mumbai
BSE|BSE Limited|Financial Services|Mumbai
MCX|Multi Commodity Exchange of India|Financial Services|Mumbai
CDSL|Central Depository Services (India)|Financial Services|Mumbai
CAMS|Computer Age Management Services|Financial Services|Chennai
ANGELONE|Angel One|Financial Services|Mumbai
ABCAPITAL|Aditya Birla Capital|Financial Services|Mumbai
SUNDARMFIN|Sundaram Finance|Financial Services|Chennai
IRFC|Indian Railway Finance Corporation|Financial Services|New Delhi
HDFCLIFE|HDFC Life Insurance Company|Insurance|Mumbai
SBILIFE|SBI Life Insurance Company|Insurance|Mumbai
ICICIPRULI|ICICI Prudential Life Insurance Company|Insurance|Mumbai
ICICIGI|ICICI Lombard General Insurance Company|Insurance|Mumbai
LICI|Life Insurance Corporation of India|Insurance|Mumbai
TCS|Tata Consultancy Services|IT Services|Mumbai
INFY|Infosys|IT Services|Bengaluru
WIPRO|Wipro|IT Services|Bengaluru
HCLTECH|HCL Technologies|IT Services|Noida
TECHM|Tech Mahindra|IT Services|Pune
LTIM|LTIMindtree|IT Services|Mumbai
MPHASIS|Mphasis|IT Services|Bengaluru
COFORGE|Coforge|IT Services|Noida
PERSISTENT|Persistent Systems|IT Services|Pune
OFSS|Oracle Financial Services Software|IT Services|Mumbai
KPITTECH|KPIT Technologies|IT Services|Pune
TATAELXSI|Tata Elxsi|IT Services|Bengaluru
LTTS|L&T Technology Services|IT Services|Mumbai
CYIENT|Cyient|IT Services|Hyderabad
ZENSARTECH|Zensar Technologies|IT Services|Pune
NAUKRI|Info Edge (India)|Internet|Noida
NYKAA|FSN E-Commerce Ventures|Internet|Mumbai
PAYTM|One 97 Communications|Fintech|Noida
POLICYBZR|PB Fintech|Fintech|Gurugram
DELHIVERY|Delhivery|Logistics|Gurugram
IRCTC|Indian Railway Catering and Tourism Corporation|Travel|New Delhi
CONCOR|Container Corporation of India|Logistics|New Delhi
BHARTIARTL|Bharti Airtel|Telecom|New Delhi
IDEA|Vodafone Idea|Telecom|Mumbai
INDUSTOWER|Indus Towers|Telecom|Gurugram
TATACOMM|Tata Communications|Telecom|Mumbai
HINDUNILVR|Hindustan Unilever|FMCG|Mumbai
ITC|ITC|FMCG|Kolkata
NESTLEIND|Nestle India|FMCG|Gurugram
BRITANNIA|Britannia Industries|FMCG|Bengaluru
DABUR|Dabur India|FMCG|Ghaziabad
GODREJCP|Godrej Consumer Products|FMCG|Mumbai
MARICO|Marico|FMCG|Mumbai
COLPAL|Colgate-Palmolive (India)|FMCG|Mumbai
TATACONSUM|Tata Consumer Products|FMCG|Mumbai
VBL|Varun Beverages|FMCG|Gurugram
UBL|United Breweries|FMCG|Bengaluru
MCDOWELL-N|United Spirits|FMCG|Bengaluru
EMAMILTD|Emami|FMCG|Kolkata
JYOTHYLAB|Jyothy Labs|FMCG|Mumbai
MARUTI|Maruti Suzuki India|Automobile|New Delhi
TATAMOTORS|Tata Motors|Automobile|Mumbai
M&M|Mahindra and Mahindra|Automobile|Mumbai
BAJAJ-AUTO|Bajaj Auto|Automobile|Pune
EICHERMOT|Eicher Motors|Automobile|New Delhi
HEROMOTOCO|Hero MotoCorp|Automobile|New Delhi
TVSMOTOR|TVS Motor Company|Automobile|Chennai
ASHOKLEY|Ashok Leyland|Automobile|Chennai
BOSCHLTD|Bosch|Auto Components|Bengaluru
MOTHERSON|Samvardhana Motherson International|Auto Components|Noida
BHARATFORG|Bharat Forge|Auto Components|Pune
BALKRISIND|Balkrishna Industries|Auto Components|Mumbai
MRF|MRF|Auto Components|Chennai
APOLLOTYRE|Apollo Tyres|Auto Components|Gurugram
EXIDEIND|Exide Industries|Auto Components|Kolkata
SONACOMS|Sona BLW Precision Forgings|Auto Components|Gurugram
UNOMINDA|Uno Minda|Auto Components|Gurugram
TIINDIA|Tube Investments of India|Auto Components|Chennai
SCHAEFFLER|Schaeffler India|Auto Components|Pune
SUNPHARMA|Sun Pharmaceutical Industries|Pharma|Mumbai
DRREDDY|Dr. Reddy's Laboratories|Pharma|Hyderabad
CIPLA|Cipla|Pharma|Mumbai
DIVISLAB|Divi's Laboratories|Pharma|Hyderabad
LUPIN|Lupin|Pharma|Mumbai
AUROPHARMA|Aurobindo Pharma|Pharma|Hyderabad
TORNTPHARM|Torrent Pharmaceuticals|Pharma|Ahmedabad
ZYDUSLIFE|Zydus Lifesciences|Pharma|Ahmedabad
ALKEM|Alkem Laboratories|Pharma|Mumbai
MANKIND|Mankind Pharma|Pharma|New Delhi
GLENMARK|Glenmark Pharmaceuticals|Pharma|Mumbai
BIOCON|Biocon|Pharma|Bengaluru
ABBOTINDIA|Abbott India|Pharma|Mumbai
IPCALAB|Ipca Laboratories|Pharma|Mumbai
LAURUSLABS|Laurus Labs|Pharma|Hyderabad
SYNGENE|Syngene International|Pharma|Bengaluru
APOLLOHOSP|Apollo Hospitals Enterprise|Healthcare|Chennai
MAXHEALTH|Max Healthcare Institute|Healthcare|New Delhi
FORTIS|Fortis Healthcare|Healthcare|Gurugram
LALPATHLAB|Dr. Lal PathLabs|Healthcare|New Delhi
METROPOLIS|Metropolis Healthcare|Healthcare|Mumbai
TATASTEEL|Tata Steel|Metals|Mumbai
JSWSTEEL|JSW Steel|Metals|Mumbai
HINDALCO|Hindalco Industries|Metals|Mumbai
VEDL|Vedanta|Metals|Mumbai
SAIL|Steel Authority of India|Metals|New Delhi
JINDALSTEL|Jindal Steel and Power|Metals|New Delhi
NATIONALUM|National Aluminium Company|Metals|Bhubaneswar
HINDZINC|Hindustan Zinc|Metals|Udaipur
ULTRACEMCO|UltraTech Cement|Cement|Mumbai
GRASIM|Grasim Industries|Cement|Mumbai
AMBUJACEM|Ambuja Cements|Cement|Ahmedabad
ACC|ACC|Cement|Mumbai
DALBHARAT|Dalmia Bharat|Cement|New Delhi
JKCEMENT|JK Cement|Cement|Kanpur
RAMCOCEM|The Ramco Cements|Cement|Chennai
LT|Larsen and Toubro|Infrastructure|Mumbai
RVNL|Rail Vikas Nigam|Infrastructure|New Delhi
SIEMENS|Siemens|Capital Goods|Mumbai
ABB|ABB India|Capital Goods|Bengaluru
BHEL|Bharat Heavy Electricals|Capital Goods|New Delhi
CUMMINSIND|Cummins India|Capital Goods|Pune
THERMAX|Thermax|Capital Goods|Pune
CGPOWER|CG Power and Industrial Solutions|Capital Goods|Mumbai
HONAUT|Honeywell Automation India|Capital Goods|Pune
KEI|KEI Industries|Capital Goods|New Delhi
AIAENG|AIA Engineering|Capital Goods|Ahmedabad
GRINDWELL|Grindwell Norton|Capital Goods|Mumbai
HAL|Hindustan Aeronautics|Defence|Bengaluru
BEL|Bharat Electronics|Defence|Bengaluru
MAZDOCK|Mazagon Dock Shipbuilders|Defence|Mumbai
COCHINSHIP|Cochin Shipyard|Defence|Kochi
HAVELLS|Havells India|Consumer Durables|Noida
POLYCAB|Polycab India|Consumer Durables|Mumbai
VOLTAS|Voltas|Consumer Durables|Mumbai
BLUESTARCO|Blue Star|Consumer Durables|Mumbai
CROMPTON|Crompton Greaves Consumer Electricals|Consumer Durables|Mumbai
DIXON|Dixon Technologies|Consumer Durables|Noida
VGUARD|V-Guard Industries|Consumer Durables|Kochi
WHIRLPOOL|Whirlpool of India|Consumer Durables|Gurugram
DLF|DLF|Real Estate|Gurugram
GODREJPROP|Godrej Properties|Real Estate|Mumbai
OBEROIRLTY|Oberoi Realty|Real Estate|Mumbai
PRESTIGE|Prestige Estates Projects|Real Estate|Bengaluru
PHOENIXLTD|The Phoenix Mills|Real Estate|Mumbai
LODHA|Macrotech Developers|Real Estate|Mumbai
BRIGADE|Brigade Enterprises|Real Estate|Bengaluru
TITAN|Titan Company|Consumer|Bengaluru
ASIANPAINT|Asian Paints|Consumer|Mumbai
BERGEPAINT|Berger Paints India|Consumer|Kolkata
PIDILITIND|Pidilite Industries|Consumer|Mumbai
PAGEIND|Page Industries|Consumer|Bengaluru
BATAINDIA|Bata India|Consumer|Gurugram
RELAXO|Relaxo Footwears|Consumer|New Delhi
TRENT|Trent|Retail|Mumbai
DMART|Avenue Supermarts|Retail|Mumbai
JUBLFOOD|Jubilant FoodWorks|Retail|Noida
KALYANKJIL|Kalyan Jewellers India|Retail|Thrissur
ABFRL|Aditya Birla Fashion and Retail|Retail|Bengaluru
INDHOTEL|The Indian Hotels Company|Hospitality|Mumbai
LEMONTREE|Lemon Tree Hotels|Hospitality|New Delhi
PVRINOX|PVR INOX|Media|Mumbai
SUNTV|Sun TV Network|Media|Chennai
ZEEL|Zee Entertainment Enterprises|Media|Mumbai
INDIGO|InterGlobe Aviation|Aviation|Gurugram
UPL|UPL|Chemicals|Mumbai
SRF|SRF|Chemicals|Gurugram
PIIND|PI Industries|Chemicals|Udaipur
DEEPAKNTR|Deepak Nitrite|Chemicals|Vadodara
AARTIIND|Aarti Industries|Chemicals|Mumbai
NAVINFLUOR|Navin Fluorine International|Chemicals|Mumbai
TATACHEM|Tata Chemicals|Chemicals|Mumbai
COROMANDEL|Coromandel International|Chemicals|Hyderabad
CHAMBLFERT|Chambal Fertilisers and Chemicals|Chemicals|Kota
SOLARINDS|Solar Industries India|Chemicals|Nagpur
ATUL|Atul|Chemicals|Valsad
SUPREMEIND|Supreme Industries|Plastics|Mumbai
ASTRAL|Astral|Plastics|Ahmedabad
PEL|Piramal Enterprises|Financial Services|Mumbai
POONAWALLA|Poonawalla Fincorp|Financial Services|Pune
`;
export const LISTED = RAW.trim().split('\n').map((l) => { const [symbol, name, sector, city] = l.split('|'); return { symbol, name, sector, city }; });
