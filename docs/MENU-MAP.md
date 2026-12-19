# DEDRO menu map (every screen and its section)

Source of truth: `app/src/lib/services.ts`. Used by the phone Menu, the desktop sidebar and the section tabs.
Items marked Demo use labelled sample data because the database has no table for them yet.

## Home
- Dashboard → `/`
- Discover → `/discover`
- Stories and feed → `/?mode=feed`
- Trending → `/search`
- Market insights → `/s/markets` (Demo)
- Featured businesses → `/discover/businesses?filter=verified`
- Opportunities → `/work`
- Recent activity → `/profile?tab=activity`

## Finance
- Portfolio overview → `/portfolio`
- Wallet → `/portfolio?view=wallet`
- Investments → `/portfolio?view=investments`
- Record an investment → `/portfolio-record`
- Holdings → `/s/holdings` (Demo)
- Watchlist → `/s/watchlist` (Demo)
- Transactions → `/s/transactions` (Demo)
- Analytics → `/s/analytics` (Demo)
- Reports → `/s/reports` (Demo)
- Goals → `/s/goals` (Demo)

## Business
- Businesses → `/discover/businesses`
- Near me → `/nearby`
- Ventures → `/s/ventures` (Demo)
- Capital → `/fundraise`
- Investors → `/discover/investors`
- Pitch a startup → `/pitch`
- Marketplace → `/s/marketplace` (Demo)
- Careers → `/discover/careers`
- Applications → `/my-work`
- Partnerships → `/s/partnerships` (Demo)
- My companies → `/company/mine`
- Post a job → `/company/job`
- Applicants → `/applicants`

## Network
- People and connections → `/connections`
- Messages → `/notifications?tab=messages`
- Communities → `/community?tab=groups`
- Posts and ideas → `/community?tab=ideas`
- Events → `/discover/events`
- Host an event → `/event/new`
- DEDRO Special → `/community?tab=special`

## AI & Intelligence
- AI Assistant → `/ai`
- Research → `/ai?ws=research`
- Document analysis → `/ai?ws=documents`
- Business tools → `/ai?ws=business`
- Financial analysis → `/ai?ws=finance`
- Creative tools → `/poster`
- AI Studio → `/s/studio` (Demo)

## Learning
- Academy → `/s/academy` (Demo)
- Courses → `/s/courses` (Demo)
- Learning paths → `/s/paths` (Demo)
- Certificates → `/s/certificates` (Demo)
- Progress → `/s/progress` (Demo)

## Personal
- Profile → `/profile`
- Membership → `/premium`
- Verification → `/s/verification` (Demo)
- Saved items → `/s/saved` (Demo)
- Activity history → `/s/activity` (Demo)
- Notifications → `/notifications`

## Settings & Support
- Account settings → `/edit-profile`
- Preferences and security → `/menu`
- Help centre → `/support`
- Report a problem → `/support?kind=bug`
- Privacy → `/privacy`
- Community rules → `/terms`
- Terms and conditions → `/terms-of-use`

## Not in the menu (opened from other screens)
- Detail pages: company, job application, event, group, idea, invest, chat
- Register company and Post an update: from My companies and Home quick actions
- Admin: Preferences and security, admins only
- Log out and Delete account: Preferences and security
- Sign-in, sign-up, landing page `/welcome`: public

## Merged to avoid duplicates
- Stories + Feed → Stories and feed
- Discover People + Connections + Professional Profiles → People and connections
- Security + Appearance + Preferences → Preferences and security (one dark theme today)
- AI Workspaces → the five AI items are the workspaces
- Featured Ventures → Business › Ventures
