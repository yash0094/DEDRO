import { useState } from 'react';
import { Text, View } from 'react-native';
import { useAuth } from '../lib/auth';
import { ID_TYPES, pickAndUpload, type Picked } from '../lib/docs';
import { adult, parseDate } from '../lib/parse';
import { errorText, supabase } from '../lib/supabase';
import { c, sp } from '../theme';
import { Pills } from './kit';
import { Button, ErrorText, Field, Notice } from './ui';

export type IdType = 'pan' | 'passport' | 'driving_licence' | 'voter_id' | 'aadhaar_masked';
export const ID_LABELS: [IdType, string][] = [['pan', 'PAN card'], ['passport', 'Passport'], ['driving_licence', 'Driving licence'], ['voter_id', 'Voter ID'], ['aadhaar_masked', 'Masked Aadhaar']];
export type Kyc = { legal_name: string; dob: string; id_type: IdType; doc_path: string; status: 'pending' | 'approved' | 'rejected'; review_note: string; submitted_at: string };

/**
 * KYC form: legal name, date of birth, kind of ID and one file. The file goes to the private bucket in your own folder.
 * No ID number is typed or stored. An admin reviews it. `existing` resubmits a pending or rejected request.
 */
export function KycForm({ existing, onDone, skip }: { existing?: Kyc | null; onDone: () => void; skip?: () => void }) {
  const { uid, profile } = useAuth();
  const [f, setF] = useState({ name: existing?.legal_name ?? profile?.full_name ?? '', dob: existing?.dob ?? '', type: (existing?.id_type ?? 'pan') as IdType });
  const [file, setFile] = useState<Picked | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const choose = async () => {
    if (!uid) return; setBusy(true); setErr(null);
    try {
      const p = await pickAndUpload(uid, { types: ID_TYPES, prefix: 'kyc' });
      if (p) { if (file) await supabase.storage.from('private-docs').remove([file.path]); setFile(p); }
    } catch (e) { setErr(errorText(e)); }
    setBusy(false);
  };
  const submit = async () => {
    const dob = parseDate(f.dob.trim());
    if (f.name.trim().length < 2) return setErr('Enter your name exactly as it is on your ID.');
    if (!dob) return setErr('Date of birth must look like 1998-04-21.');
    if (!adult(dob)) return setErr('KYC is for people aged 18 or older.');
    if (!file && !existing) return setErr('Upload a photo or PDF of your ID.');
    setBusy(true); setErr(null);
    const row = { legal_name: f.name.trim(), dob, id_type: f.type, doc_path: file?.path ?? existing!.doc_path };
    const { error } = existing ? await supabase.from('kyc_requests').update(row).eq('user_id', uid) : await supabase.from('kyc_requests').insert(row);
    setBusy(false);
    if (error) return setErr(errorText(error));
    if (existing && file && existing.doc_path !== file.path) await supabase.storage.from('private-docs').remove([existing.doc_path]);
    onDone();
  };

  return (
    <View style={{ gap: sp.md }}>
      <Notice text="Your ID goes to a private store. Only you and DEDRO admins can open it, and we never ask for or store ID numbers. For Aadhaar, use a masked Aadhaar (only the last 4 digits visible)." />
      <Field label="Full name as on your ID" value={f.name} onChangeText={(x) => setF({ ...f, name: x })} maxLength={100} autoComplete="name" />
      <Field label="Date of birth" hint="YYYY-MM-DD. You must be 18 or older." value={f.dob} onChangeText={(x) => setF({ ...f, dob: x })} placeholder="1998-04-21" autoCapitalize="none" maxLength={10} />
      <Text style={{ color: c.muted, fontSize: 12.5, fontWeight: '600' }}>ID you will upload</Text>
      <Pills value={f.type} onChange={(t) => setF({ ...f, type: t })} options={ID_LABELS} />
      <Button title={busy && !file ? 'Uploading…' : file ? `Chosen: ${file.name}` : existing ? 'Replace the ID file (optional)' : 'Upload a photo or PDF of your ID'} kind="secondary" onPress={choose} disabled={busy} />
      <ErrorText text={err} />
      <Button title={existing ? 'Send again for review' : 'Submit for review'} onPress={submit} busy={busy} />
      {skip ? <Button title="Do it later" kind="secondary" onPress={skip} /> : null}
    </View>
  );
}
