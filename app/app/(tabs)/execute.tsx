import { router } from 'expo-router';
import { Text, View } from 'react-native';
import { CompanySwitcher } from '../../src/components/CompanySwitcher';
import { Header } from '../../src/components/Header';
import { HubGrid, type HubGroup } from '../../src/components/Hub';
import { opsGroups } from '../../src/components/OpsTools';
import { Button, Empty, ErrorText, Notice, PageTitle, Screen, Shimmer } from '../../src/components/ui';
import { useMyCompanies } from '../../src/lib/useCompany';
import { canDo, roleLabel, type Area, type MyCo } from '../../src/lib/venture';
import { c } from '../../src/theme';

const NO = 'Not in your role';
const OWNER = 'Owner only';
const area = (co: MyCo, a: Area, lvl: 'r' | 'rw' = 'r') => (canDo(co, a, lvl) ? undefined : NO);
const owner = (co: MyCo) => (co.is_owner ? undefined : OWNER);

function groups(co: MyCo): HubGroup[] {
  return [
    { title: 'Money', tiles: [
      { label: 'Finance', desc: 'Ledger, invoices, profit', href: '/books', icon: 'wallet', locked: area(co, 'finance') },
      { label: 'Ownership', desc: 'Cap table and new rounds', href: '/cap', icon: 'pie', locked: area(co, 'governance') },
      { label: 'Fundraising', desc: 'Raise and track interest', href: '/capital', icon: 'coins', locked: owner(co) },
      { label: 'Investor updates', desc: 'Send progress to investors', href: '/updates', icon: 'mail', locked: area(co, 'updates') },
    ] },
    { title: 'Customers', tiles: [
      { label: 'Customers', desc: 'CRM and sales pipeline', href: '/crm', icon: 'handshake', locked: area(co, 'sales') },
      { label: 'Partnerships', desc: 'Between companies', href: '/partnerships', icon: 'users', locked: owner(co) },
      { label: 'Studio', desc: 'Posters and brand tools', href: '/studio', icon: 'pencil' },
    ] },
    { title: 'People and projects', tiles: [
      { label: 'Projects and tasks', desc: 'Plans, owners, due dates', href: '/work', icon: 'list', locked: area(co, 'projects') },
      { label: 'Hiring', desc: 'Roles and applicants', href: '/employer', icon: 'brief', locked: owner(co) },
      { label: 'Team and access', desc: 'Roles, requests, activity log', href: '/team', icon: 'shield', locked: area(co, 'members') },
    ] },
    { title: 'Company', tiles: [
      { label: 'Company profile', desc: 'Public page and details', href: `/company/manage/${co.id}`, icon: 'building', locked: owner(co) },
      { label: 'Legal', desc: 'Contracts and renewals', href: '/legal', icon: 'scale', locked: area(co, 'legal') },
      { label: 'Documents', desc: 'Private files', href: '/documents', icon: 'folder', locked: owner(co) },
      { label: 'Launch tools', desc: 'Costs, runway, formation steps', href: '/launch', icon: 'rocket' },
      { label: 'Host an event', desc: 'Create an event', href: '/event/new', icon: 'cal' },
    ] },
    { title: 'AI assistants (drafts only)', tiles: [
      { label: 'AI business', desc: 'Plans and pitches', href: '/ai?ws=business', icon: 'spark' },
      { label: 'AI finance', desc: 'Ratios and valuation', href: '/ai?ws=finance', icon: 'scale' },
      { label: 'Document analysis', desc: 'Paste text, get key points', href: '/ai?ws=documents', icon: 'doc' },
    ] },
  ];
}

/** EXECUTE (founder): the working tools of the open company. Tools your role cannot use are shown greyed with the reason. */
export default function Execute() {
  const mine = useMyCompanies();
  const co = mine.current;
  return (
    <Screen header={<Header />}>
      <PageTitle title="EXECUTE" icon="target" subtitle="Run the open company: money, customers, people and projects." />
      <ErrorText text={mine.err} />
      {!mine.list ? <Shimmer width="100%" height={160} radius={12} /> : !co ? (
        <Empty title="No company to run yet" body="Add a business first. Then its tools appear here." icon="building" action={<Button title="Add business" onPress={() => router.push('/add-business')} />} />
      ) : (
        <>
          <CompanySwitcher />
          <View style={{ gap: 2 }}><Text style={{ color: c.faint, fontSize: 12 }}>You are {roleLabel(co.role)} in {co.name}. Everything below opens this company.</Text></View>
          {co.status !== 'approved' ? <Notice tone="caution" text={co.status === 'pending' ? 'This company is waiting for DEDRO approval. Your own workspace tools work now; the public page appears after approval.' : 'This company was not approved. Edit it and submit again.'} /> : null}
          <HubGrid groups={groups(co)} />
          <HubGrid groups={opsGroups(co, ['People', 'Operations', 'Money and buying', 'Growth'])} />
        </>
      )}
    </Screen>
  );
}
