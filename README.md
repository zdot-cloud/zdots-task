# ZdotsTask

A minimal, 100% local-first task manager & gentle alarm app for Web and Android, built around **True OLED `#000000` Dark Mode** (battery saver), **Light Frosted Mode**, and a tactile **Liquid Frosted Floating Bottom Navigation Bar**.

## Features

- **True OLED Dark (`#000000`) & Light Frosted Mode:** Pitch-black OLED background turns display pixels off to save battery, with an airy Light mode one tap away.
- **Liquid Frosted Floating Bottom Nav:** 60fps spring-physics bottom pill with velocity stretch/squash, edge rubber-banding, drag/swipe gestures, and Android haptics.
- **Gentle Chime Alarms:** 3 soft Web Audio API tones (*Soft Chime*, *Morning Dew*, *Calm Pulse*) + native Android background alarms (`@capacitor/local-notifications`) with 5m / 10m snooze and Mark Done.
- **100% Local & Private:** Auto-saved in device storage with JSON Export/Import backup.

## Download Android APK

Download the pre-built APK directly from [`docs/downloads/ZdotsTask-v1.0.0.apk`](docs/downloads/ZdotsTask-v1.0.0.apk) (`4.26 MB`, Android 8.0+).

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
