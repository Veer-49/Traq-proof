# TraqProof phone apps (iOS + Android)

The installed app uses the phone's own alarm scheduler, so alarms ring when TraqProof is closed or the phone is locked.
The website / "Add to Home Screen" version can NOT do this — browsers forbid it on both iPhone and Android.

What rings:
- 15 minutes before the deadline: reminder
- At the deadline: a 28-second alarm sound, repeated every minute during the grace period (max 10)
- When grace ends with no proof: "missed" alert

## Android — no computer needed
1. Push the project to GitHub (Lovable GitHub sync).
2. On GitHub open **Actions -> "Build Android app (TraqProof)" -> Run workflow** (it also runs on every push to main).
3. When it finishes (~5 min), open the run and download **TraqProof-android** (zip with `app-debug.apk`).
4. Send the APK to your phone, open it, allow "Install unknown apps".
5. Open TraqProof, sign in, tap **Enable alerts**, allow notifications and "Alarms & reminders".
6. Open the app once after creating/assigning tasks so their alarms get scheduled on the phone.

## iPhone — needs a Mac + Apple Developer account
Apple only lets signed apps be installed, so this can't be done from GitHub alone.
1. `bun install`, then `npx cap add ios`
2. Drag `native-assets/traqproof_alarm.wav` into the App folder in Xcode (tick "Copy items")
3. `npx cap sync ios`, `npx cap open ios`, pick your team under Signing, press Run on your connected iPhone.
4. In the app, tap "Enable alerts" and allow notifications.
TestFlight / App Store requires the Apple Developer Program ($99/yr).

## Limits set by Apple / Google
- iPhone silent switch / Focus mutes the sound unless Apple grants the Critical Alerts entitlement (apply at developer.apple.com).
- Android Do Not Disturb mutes it unless the user allows TraqProof as an exception.
- Some Android brands (Xiaomi, Oppo, Vivo, Samsung) kill background apps: set TraqProof battery to "Unrestricted".
- Play Store publishing needs a Google Play account ($25 once).
