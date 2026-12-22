import { useState } from 'react';
import { Text, View } from 'react-native';
import { CompanySwitcher } from '../../src/components/CompanySwitcher';
import { Header } from '../../src/components/Header';
import { Sheet } from '../../src/components/kit';
import { Badge, Button, Card, Empty, ErrorText, Field, ListRow, Notice, PageTitle, Screen, Shimmer } from '../../src/components/ui';
import { inrShort } from '../../src/lib/format';
import { words } from '../../src/lib/ops';
import { NEEDS_FOUNDER_UPDATE, useUpdate19 } from '../../src/lib/ready';
import { errorText, supabase } from '../../src/lib/supabase';
import { useMyCompanies } from '../../src/lib/useCompany';
import { useLoad } from '../../src/lib/useLoad';
import { canDo } from '../../src/lib/venture';
import { c } from '../../src/theme';

type Run = { id: string; period: string; status: string; total_gross: number; total_deductions: number; total_net: number };
type Slip = { id: string; employee_name: string; gross_rupees: number; deductions_rupees: number; net_rupees: number; note: string };

/** Payroll records: prepare a month from salary records, check each line, have it approved, then close it. No money is moved. */
export default function Payroll() {
  const ready = useUpdate19();
  const mine = useMyCompanies();
  const co = mine.current;
  const canRead = !!co && canDo(co, 'payroll', 'r');
  const canWrite = !!co && canDo(co, 'payroll', 'rw');
  const admin = !!co && (co.is_owner || co.role === 'director' || co.role === 'admin');
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const [run, setRun] = useState<Run | null>(null);
  const [slips, setSlips] = useState<Slip[]>([]);
  const [edit, setEdit] = useState<{ id: string; gross: string; ded: string; note: string } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const d = useLoad(async () => {
    if (!co || !ready || !canRead) return null;
    const { data, error } = await supabase.from('payroll_runs').select('id,period,status,total_gross,total_deductions,total_net').eq('company_id', co.id).order('period', { ascending: false }).limit(36);
    if (error) throw error;
    return { company: co.id, runs: (data ?? []) as Run[] };
  }, [co?.id, ready, canRead]);
  const data = d.data && co && d.data.company === co.id ? d.data : null;

  const openRun = async (x: Run) => {
    setRun(x); setEdit(null); setErr(null); setSlips([]);
    const { data: list, error } = await supabase.from('payslips').select('id,employee_name,gross_rupees,deductions_rupees,net_rupees,note').eq('run_id', x.id).order('employee_name').limit(1000);
    if (error) return setErr(errorText(error));
    setSlips((list ?? []) as Slip[]);
  };
  const call = async (fn: string, args: Record<string, unknown>) => {
    setBusy(true); setErr(null);
    const { data: back, error } = await supabase.rpc(fn, args);
    setBusy(false);
    if (error) return setErr(errorText(error));
    if (back !== 'ok') return setErr(String(back));
    setRun(null); d.reload();
  };
  const saveSlip = async () => {
    if (!edit || !run) return;
    const gross = Number(edit.gross), ded = Number(edit.ded);
    if (!Number.isFinite(gross) || !Number.isFinite(ded) || gross < 0 || ded < 0 || ded > gross) return setErr('Amounts must be numbers, and deductions cannot be more than the pay.');
    const { data: back, error } = await supabase.from('payslips').update({ gross_rupees: gross, deductions_rupees: ded, note: edit.note.trim() }).eq('id', edit.id).select('id');
    if (error) return setErr(errorText(error));
    if (!back?.length) return setErr('Only a draft can be changed.');
    await openRun(run); d.reload();
  };

  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title="Payroll" subtitle="Monthly pay records and approval" />
      <Notice text="Records only. DEDRO does not pay anyone or work out tax. One person prepares, a different administrator approves." />
      {ready === false ? <Notice tone="caution" text={NEEDS_FOUNDER_UPDATE} /> : null}
      <ErrorText text={d.err ?? mine.err} />
      {!mine.list ? <Shimmer width="100%" height={120} radius={12} /> : !co ? <Empty title="No company yet" body="Add a business first." icon="building" /> : (
        <>
          <CompanySwitcher />
          {!canRead ? <Empty title="Not in your role" body="Ask an owner or administrator of this company if you need it." icon="lock" /> : !ready ? null : (
            <>
              {canWrite ? (
                <Card>
                  <Field label="Month" hint="Like 2026-12. Uses the salary records of your people." value={month} onChangeText={setMonth} />
                  <Button title="Prepare payroll" busy={busy} onPress={() => call('prepare_payroll', { p_company: co.id, p_period: month.trim() })} />
                </Card>
              ) : null}
              {!run ? <ErrorText text={err} /> : null}
              {!data ? <Shimmer width="100%" height={100} radius={12} /> : data.runs.length === 0 ? <Empty title="No payroll yet" body="Add salary records under Salaries, then prepare a month." /> : (
                <Card>{data.runs.map((x, i) => <ListRow key={x.id} first={i === 0} title={x.period} value={inrShort(Number(x.total_net))} subtitle="Total after deductions" right={<Badge label={words(x.status)} tone={x.status === 'draft' ? 'neutral' : 'gain'} />} onPress={() => openRun(x)} />)}</Card>
              )}
            </>
          )}
        </>
      )}
      <Sheet open={!!run} onClose={() => setRun(null)} title={run ? `Payroll ${run.period}` : ''} subtitle={run ? words(run.status) : undefined}>
        {run ? <Text style={{ color: c.muted }}>Pay {inrShort(Number(run.total_gross))}, deductions {inrShort(Number(run.total_deductions))}, to pay {inrShort(Number(run.total_net))}.</Text> : null}
        <View>{slips.map((s, i) => <ListRow key={s.id} first={i === 0} title={s.employee_name} subtitle={s.note || `Pay ${inrShort(Number(s.gross_rupees))} less ${inrShort(Number(s.deductions_rupees))}`} value={inrShort(Number(s.net_rupees))}
          onPress={canWrite && run?.status === 'draft' ? () => setEdit({ id: s.id, gross: String(s.gross_rupees), ded: String(s.deductions_rupees), note: s.note }) : undefined} />)}</View>
        {edit ? (
          <>
            <Field label="Pay (₹)" value={edit.gross} onChangeText={(gross) => setEdit({ ...edit, gross })} keyboardType="decimal-pad" />
            <Field label="Deductions (₹)" value={edit.ded} onChangeText={(ded) => setEdit({ ...edit, ded })} keyboardType="decimal-pad" />
            <Field label="Note" value={edit.note} onChangeText={(n) => setEdit({ ...edit, note: n })} maxLength={200} />
            <Button title="Save this line" kind="secondary" onPress={saveSlip} />
          </>
        ) : null}
        <ErrorText text={err} />
        {run?.status === 'draft' && admin ? <Button title="Approve payroll" busy={busy} onPress={() => call('approve_payroll', { p_run: run.id })} /> : null}
        {run?.status === 'approved' && canWrite ? <Button title="Close this month" busy={busy} onPress={() => call('close_payroll', { p_run: run.id })} /> : null}
        {run?.status === 'draft' && canWrite ? <Button title="Discard draft" kind="danger" onPress={() => call('discard_payroll', { p_run: run.id })} /> : null}
      </Sheet>
    </Screen>
  );
}
