# ZdotsTask

A minimal, 100% local-first task manager & gentle alarm app for Web and Android, built around **True OLED `#000000` Dark Mode** (battery saver), **Light Mode**, and a tactile **Liquid Frosted Floating Bottom Navigation Bar**.

## Website & Download

- **Landing Page:** https://task.zdots.net/
- **Android APK (`v1.1.0`):** [`docs/downloads/ZdotsTask-v1.1.0.apk`](docs/downloads/ZdotsTask-v1.1.0.apk) (Android 8.0+)

## Highlights

- **True OLED Dark (`#000000`) & Light Mode:** Pitch-black OLED background turns display pixels off to save battery.
- **Liquid Frosted Floating Bottom Nav:** 60fps spring-physics bottom pill with drag/swipe gestures, directional slide transitions, and Android haptics.
- **Native-Smooth Scrolling:** Dedicated touch scroll viewport engineered for Android WebView.
- **Gentle Chime Alarms:** 3 soft Web Audio API tones (*Soft Chime*, *Morning Dew*, *Calm Pulse*) + native Android background notifications (`@capacitor/local-notifications`) with 5m / 10m snooze and Mark Done.
- **100% Local & Private:** Auto-saved on-device with JSON export/import backup.

## Development

```bash
npm install
npm run dev
```

### Build Web + Sync Android APK

```bash
npm run build
npx cap sync android
cd android && ./gradlew assembleDebug
```
