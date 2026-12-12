import type { CapacitorConfig } from '@capacitor/cli'

// Android emulator can access the Mac through 10.0.2.2.
// DV_ANDROID_DEV is NEVER used for a release build.
const emulatorDebug = process.env.DV_ANDROID_DEV === '1'

const config: CapacitorConfig = {
  appId: 'com.detailvision.atelier',
  appName: 'DetailVision',
  webDir: 'dist',
  android: { allowMixedContent: false },
  ...(emulatorDebug ? { server: { url: 'http://10.0.2.2:5173', cleartext: true } } : {}),
}

export default config
