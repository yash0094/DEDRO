import { Redirect } from 'expo-router';

/** DEDRO Special meetups live inside Events. Old /meetups links land there. */
export default function MeetupsRedirect() {
  return <Redirect href="/events?view=special" />;
}
