# Make the DEDRO Android app (.apk) for your phone

Do this on your laptop, in the `app` folder. One time setup, then one command per build.

1. Install tools (once):  `npm install -g eas-cli`  then  `eas login`  (free Expo account)
2. Link the project (once):  `eas init`   (say yes)
3. Give the build the two public settings (once). Use the same two values you set on Render:
   - `eas env:create --name EXPO_PUBLIC_SUPABASE_URL --value "<your supabase url>" --environment preview --visibility plaintext`
   - `eas env:create --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value "<your anon key>" --environment preview --visibility plaintext`
   (The anon key is meant to be public. NEVER put the service_role key anywhere here.)
4. Build:  `eas build -p android --profile preview`
5. When it finishes (about 15 to 30 minutes, free queue), open the link on your phone and install the .apk.
   Android asks to allow installs from this source. Allow it for the install.

Check on the phone: icon, splash, sign in, location prompt (Home, near me), camera prompt (Portfolio, Scan QR).

Play Store later: `eas build -p android --profile production` makes an .aab file. The package name `com.dedro.app` is permanent.
