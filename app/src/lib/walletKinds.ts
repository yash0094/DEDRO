/** Every kind of wallet entry, its plain name, and the filter groups shown on the wallet screens. */
export type EntryKind = 'add' | 'send' | 'receive' | 'withdraw' | 'ticket' | 'ticket_sale' | 'refund' | 'reversal' | 'pledge' | 'pledge_in' | 'pay' | 'earn';

export const KIND_LABEL: Record<EntryKind, string> = {
  add: 'Added money', send: 'Sent', receive: 'Received', withdraw: 'To your bank', ticket: 'Event ticket', ticket_sale: 'Ticket sale',
  refund: 'Refund', reversal: 'Refund paid', pledge: 'Held for a round', pledge_in: 'Funding received', pay: 'Paid for work', earn: 'Work earnings',
};

export type Group = 'all' | 'add' | 'send' | 'receive' | 'withdraw' | 'tickets' | 'funding' | 'work';
export const GROUPS: [Group, string][] = [['all', 'All'], ['add', 'Added'], ['send', 'Sent'], ['receive', 'Received'], ['withdraw', 'Withdrawn'], ['tickets', 'Tickets'], ['funding', 'Funding'], ['work', 'Work']];
const MEMBERS: Record<Group, EntryKind[] | null> = {
  all: null, add: ['add'], send: ['send'], receive: ['receive'], withdraw: ['withdraw'],
  tickets: ['ticket', 'ticket_sale'], funding: ['pledge', 'pledge_in', 'refund', 'reversal'], work: ['pay', 'earn'],
};
export const inGroup = (kind: EntryKind, g: Group) => !MEMBERS[g] || MEMBERS[g]!.includes(kind);
