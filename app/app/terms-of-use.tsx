import { LegalView } from '../src/components/LegalView';
import { TERMS } from '../src/lib/legal';

export default function TermsOfUse() {
  return <LegalView title="Terms of use" sections={TERMS} />;
}
