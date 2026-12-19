import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { Text } from 'react-native';
import { Header } from '../src/components/Header';
import { Badge, Button, Card, ListRow, Notice, PageTitle, Screen } from '../src/components/ui';
import { useAuth } from '../src/lib/auth';
import { sp } from '../src/theme';
import { c } from '../src/theme';

const CHECKS = [['identity', 'Identity', 'Simulated: confirms your name matches your account'], ['work', 'Work', 'Simulated: confirms your current role'], ['business', 'Business', 'Simulated: confirms you run a registered company']] as const;
/** Simulated verification. No documents are collected and nothing is really verified. Stored on this device only. */
export default function Verification() {
  const { uid } = useAuth();
  const key = `dedro.verify.${uid}`;
  const [done, setDone] = useState<Record<string, boolean>>({});
  useEffect(() => { AsyncStorage.getItem(key).then((v) => v && setDone(JSON.parse(v))).catch(() => {}); }, [key]);
  const run = (k: string) => { const n = { ...done, [k]: true }; setDone(n); AsyncStorage.setItem(key, JSON.stringify(n)).catch(() => {}); };
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title="Verification" badge="Simulated" />
      <Notice tone="caution" text="Demo checks only. No documents are collected, nothing is sent anywhere, and nothing is really verified. Company approval by admins is the only real check on DEDRO." />
      <Card style={{ gap: 0, paddingVertical: sp.sm }}>
        {CHECKS.map(([k, t, s], i) => (
          <ListRow key={k} first={i === 0} title={t} subtitle={s} right={done[k] ? <Badge label="Verified (simulated)" tone="gain" /> : <Button title="Run check" size="sm" kind="secondary" onPress={() => run(k)} />} />
        ))}
      </Card>
      <Text style={{ color: c.faint, fontSize: 12 }}>Results are saved on this device only.</Text>
    </Screen>
  );
}
