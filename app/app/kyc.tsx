import { useState } from 'react';
import { Linking, Text, View } from 'react-native';
import { Header } from '../src/components/Header';
import { KycForm, ID_LABELS, type Kyc } from '../src/components/KycForm';
import { ago } from '../src/components/kit';
import { Badge, Button, Card, ErrorText, Notice, PageTitle, Screen, Shimmer } from '../src/components/ui';
import { useAuth } from '../src/lib/auth';
import { openDoc } from '../src/lib/docs';
import { errorText, supabase } from '../src/lib/supabase';
import { useLoad } from '../src/lib/useLoad';
import { c, sp } from '../src/theme';

/** Your KYC: status, the reviewer's note, resubmit, withdraw. Only you and admins can read it. */
export default function KycPage() {
  const { uid, isGuest, refreshProfile } = useAuth();
  const [edit, setEdit] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const d = useLoad(async () => {
    if (!uid) return { k: null as Kyc | null };
    const { data, error } = await supabase.from('kyc_requests').select('legal_name,dob,id_type,doc_path,status,review_note,submitted_at').eq('user_id', uid).maybeSingle();
    if (error) throw error;
    return { k: data as Kyc | null };
  }, [uid]);
  const k = d.data?.k ?? null;
  const done = () => { setEdit(false); d.reload(); refreshProfile(); };
  const withdraw = async () => {
    if (!k) return;
    const { error } = await supabase.from('kyc_requests').delete().eq('user_id', uid);
    if (error) return setErr(errorText(error));
    await supabase.storage.from('private-docs').remove([k.doc_path]);
    setErr(null); d.reload();
  };
  const view = async () => { if (!k) return; try { await Linking.openURL(await openDoc(k.doc_path)); } catch (e) { setErr(errorText(e)); } };
  const tone = k?.status === 'approved' ? 'gain' : k?.status === 'rejected' ? 'loss' : 'caution';
  const label = k?.status === 'approved' ? 'Verified' : k?.status === 'rejected' ? 'Needs another look' : 'In review';

  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title="KYC" icon="shield" subtitle="Verify your identity once to get the KYC verified badge on your profile." />
      {isGuest ? <Notice text="Guests cannot do KYC. Sign in with an account first." /> : null}
      <ErrorText text={err ?? d.err} />
      {!d.data && !d.err ? <Shimmer width="100%" height={120} radius={12} /> : isGuest ? null : !k || edit ? (
        <KycForm existing={edit ? k : null} onDone={done} skip={edit ? () => setEdit(false) : undefined} />
      ) : (
        <Card style={{ gap: sp.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={{ color: c.ink, fontWeight: '800', fontSize: 16 }}>{k.legal_name}</Text>
            <Badge label={label} tone={tone} />
          </View>
          <Text style={{ color: c.muted, fontSize: 13 }}>{ID_LABELS.find(([t]) => t === k.id_type)?.[1]} · sent {ago(k.submitted_at)}</Text>
          {k.status === 'pending' ? <Text style={{ color: c.faint, fontSize: 13 }}>A DEDRO admin will check it. You will get a notification.</Text> : null}
          {k.status === 'rejected' && k.review_note ? <Notice tone="caution" text={`Reviewer: ${k.review_note}`} /> : null}
          <Button title="Open my ID file" kind="secondary" onPress={view} />
          {k.status !== 'approved' ? <Button title={k.status === 'rejected' ? 'Fix and send again' : 'Edit'} onPress={() => setEdit(true)} /> : null}
          {k.status !== 'approved' ? <Button title="Withdraw and delete my ID" kind="danger" onPress={withdraw} /> : null}
        </Card>
      )}
      <Text style={{ color: c.faint, fontSize: 12, lineHeight: 17 }}>DEDRO uses KYC only to show that a real, adult person is behind an account. It does not unlock real money; all money on DEDRO is simulated.</Text>
    </Screen>
  );
}
