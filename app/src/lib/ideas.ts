/** Idea pitching: shared lists and labels (no React, so tests can import it). */
export const CATEGORIES = ['Fintech', 'Climate', 'Health', 'Education', 'SaaS', 'AI', 'Consumer', 'Food', 'Mobility', 'Agriculture', 'Social impact', 'Other'];
export const NEEDS = ['Co-founder', 'Mentorship', 'Funding', 'Tech help', 'Marketing', 'Feedback'];
export type IdeaStatus = 'open' | 'shortlisted' | 'closed';
export const STATUS_LABEL: Record<IdeaStatus, string> = { open: 'Open', shortlisted: 'Shortlisted by DEDRO', closed: 'Closed' };
export type Idea = { id: string; created_by: string; title: string; problem: string; solution: string; details: string; category: string; needs: string[]; status: IdeaStatus; created_at: string;
  author?: { full_name: string; avatar_path: string | null; kyc_verified?: boolean } | null };
/** Checks a pitch before sending. Returns a plain-language problem, or null when it is fine. */
export function checkIdea(f: { title: string; problem: string; solution: string }): string | null {
  if (f.title.trim().length < 5) return 'Give your idea a name of at least 5 letters.';
  if (f.problem.trim().length < 10) return 'Describe the problem in a sentence or two (at least 10 letters).';
  if (f.solution.trim().length < 10) return 'Describe your solution in a sentence or two (at least 10 letters).';
  return null;
}
