export const STAGES = ['applied', 'screening', 'interview', 'offer', 'hired', 'rejected'] as const;
export type Stage = (typeof STAGES)[number];
export const STAGE_LABEL: Record<Stage, string> = { applied: 'Applied', screening: 'Screening', interview: 'Interview', offer: 'Offer', hired: 'Hired', rejected: 'Not selected' };
/** Progress along the pipeline, 0 to 1 (rejected counts as finished). */
export const stageProgress = (s: Stage) => (s === 'rejected' ? 1 : (STAGES.indexOf(s) + 1) / 5);
