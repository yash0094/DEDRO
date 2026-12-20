// Resumes: one private file per application, kept only while the application is open (see cleanup.ts for how it is removed).
import { pickAndUpload, type Picked } from './docs';
import { RESUME_TYPES } from './cleanup';

/** Pick a PDF or Word file and upload it as <your id>/resume-…  (the database requires that name for resumes). */
export function pickResume(uid: string): Promise<Picked | null> {
  return pickAndUpload(uid, { types: RESUME_TYPES, prefix: 'resume' });
}
