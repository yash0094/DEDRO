export type Company = {
  id: string; owner_id: string; name: string; tagline: string; short_description: string;
  description: string; problem_solved: string; future_ventures: string; location: string;
  branches: string[]; established_year: number | null; total_revenue: number | null;
  last_year_performance: string; share_value_info: string; contact_email: string;
  contact_phone: string; website: string; logo_path: string | null;
  status: 'pending' | 'approved' | 'rejected'; verified: boolean; review_note?: string;
};

export type Post = {
  id: string; company_id: string; image_path: string; caption: string;
  label: 'sponsored' | 'business_update' | 'venture' | 'announcement'; created_at: string;
  company: Pick<Company, 'id' | 'name' | 'logo_path' | 'verified' | 'short_description'> | null;
};

export type JobCategory = 'day_to_day' | 'accounting' | 'marketing';
export const JOB_CATEGORIES: { id: JobCategory; label: string }[] = [
  { id: 'day_to_day', label: 'Day-to-day work' },
  { id: 'accounting', label: 'Accounting' },
  { id: 'marketing', label: 'Marketing' },
];

export type Job = {
  id: string; company_id: string; title: string; description: string;
  work_mode: 'remote' | 'onsite' | 'hybrid'; stipend: string; working_hours: string;
  location: string; ad_image_path: string | null; is_open: boolean;
  category?: JobCategory | null;
  company: Pick<Company, 'id' | 'name' | 'logo_path' | 'verified'> | null;
};

export type EventRow = {
  id: string; organizer_name: string; title: string; short_description: string; details: string;
  category: 'general' | 'dedro_special'; is_trending: boolean; starts_at: string; venue: string;
  capacity: number | null; cover_path: string | null; created_by: string; ticket_price_rupees?: number;
};

export type Profile = {
  id: string; full_name: string; username: string | null; headline: string; bio: string;
  avatar_path: string | null; role: 'user' | 'admin'; is_premium: boolean;
  social_links?: Partial<Record<'x' | 'instagram' | 'linkedin', string>> | null;
};

export const POST_LABELS: Record<Post['label'], string> = {
  sponsored: 'Sponsored', business_update: 'Business Update', venture: 'Venture', announcement: 'Announcement',
};

export type IdeaAuthor = { id: string; full_name: string; username: string | null; avatar_path: string | null };
export type Idea = {
  id: string; author_id: string; channel: IdeaChannel; body: string;
  like_count: number; reply_count: number; created_at: string; author: IdeaAuthor | null;
  community_id?: string | null;
};
export type Community = { id: string; owner_id: string; name: string; description: string; member_count: number; created_at: string };
export type IdeaReply = { id: string; idea_id: string; author_id: string; body: string; created_at: string; author: IdeaAuthor | null };
export type IdeaChannel = 'general' | 'startups' | 'careers' | 'investing' | 'feedback';
export const CHANNELS: { id: IdeaChannel; label: string }[] = [
  { id: 'general', label: '# general' },
  { id: 'startups', label: '# startups' },
  { id: 'careers', label: '# careers' },
  { id: 'investing', label: '# investing' },
  { id: 'feedback', label: '# feedback' },
];
