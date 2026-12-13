import { useEffect, useState } from 'react';
import { Header } from '../src/components/Header';
import { NearMe, type NearCompany } from '../src/components/NearMe';
import { ErrorText, Screen } from '../src/components/ui';
import { errorText, supabase } from '../src/lib/supabase';

/** "Businesses near me": opened from the little arrow next to DEDRO on Home. */
export default function Nearby() {
  const [companies, setCompanies] = useState<NearCompany[]>([]);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    (async () => {
      const base = () => supabase.from('companies');
      // lat/lng are optional columns: fall back to the plain list if they are not added yet.
      const withPlace = await base().select('id,name,logo_path,verified,lat,lng').eq('status', 'approved').order('created_at', { ascending: false }).limit(100);
      const res = withPlace.error
        ? await base().select('id,name,logo_path,verified').eq('status', 'approved').order('created_at', { ascending: false }).limit(100)
        : withPlace;
      if (res.error) setErr(errorText(res.error)); else setCompanies((res.data as unknown as NearCompany[]) ?? []);
    })();
  }, []);
  return (
    <Screen header={<Header variant="inner" title="Businesses near me" />} withNav={false}>
      <ErrorText text={err} />
      <NearMe companies={companies} />
    </Screen>
  );
}
