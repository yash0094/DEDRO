import { LegalView } from '../src/components/LegalView';
import { PRIVACY } from '../src/lib/legal';

export default function Privacy() {
  return <LegalView title="Privacy policy" sections={PRIVACY} />;
}
