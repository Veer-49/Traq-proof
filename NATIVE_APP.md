# TraqProof phone apps (iOS + Android)

The installed app uses the phone's own alarm scheduler, so alarms ring when TraqProof is closed or the phone is locked.

What rings:
- 15 minutes before the deadline: reminder
- At the deadline: a 28-second alarm sound, repeated every minute during the grace period (max 10)
- When grace ends with no proof: "missed" alert

## One-time setup (needs a computer)
1. Download the project from GitHub, then run: `bun install`
2. Android (any computer with Android Studio): `npx cap add android`
   iPhone (Mac with Xcode): `npx cap add ios`
3. Copy the alarm sound:
   - Android: `native-assets/traqproof_alarm.wav` -> `android/app/src/main/res/raw/traqproof_alarm.wav`
   - iOS: drag `native-assets/traqproof_alarm.wav` into the App folder in Xcode (tick "Copy items")
4. Android: in `android/app/src/main/AndroidManifest.xml` add
   `<uses-permission android:name="android.permission.SCHEDULE_EXACT_ALARM" />`
   `<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />`
5. `npx cap sync`, then `npx cap open android` / `npx cap open ios` and press Run.
6. In the app, tap "Enable alerts" once and allow notifications (and "Alarms & reminders" on Android).

## Limits set by Apple / Google
- iPhone silent switch / Focus mutes the sound unless Apple grants the Critical Alerts entitlement (apply at developer.apple.com).
- Android Do Not Disturb mutes it unless the user allows TraqProof as an exception.
- Store publishing needs an Apple Developer ($99/yr) and Google Play ($25 once) account.
