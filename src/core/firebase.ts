import { initializeApp, type FirebaseApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';
import { firebaseConfig, isConfigured, RECAPTCHA_ENTERPRISE_SITE_KEY } from '../config';

declare global {
  // eslint-disable-next-line no-var
  var FIREBASE_APPCHECK_DEBUG_TOKEN: string | boolean | undefined;
}

declare const __APPCHECK_DEBUG_TOKEN__: string;

export class NotConfiguredError extends Error {
  constructor() {
    super('Firebase is not set up yet. Fill in src/config.ts with your web app config.');
  }
}

let app: FirebaseApp | null = null;

export function firebaseApp(): FirebaseApp {
  if (app) return app;
  if (!isConfigured()) throw new NotConfiguredError();
  app = initializeApp(firebaseConfig);
  const debugToken = typeof __APPCHECK_DEBUG_TOKEN__ === 'string' ? __APPCHECK_DEBUG_TOKEN__ : '';
  if (debugToken) self.FIREBASE_APPCHECK_DEBUG_TOKEN = debugToken;
  if (debugToken || RECAPTCHA_ENTERPRISE_SITE_KEY) {
    initializeAppCheck(app, {
      provider: new ReCaptchaEnterpriseProvider(RECAPTCHA_ENTERPRISE_SITE_KEY || 'debug-only'),
      isTokenAutoRefreshEnabled: true,
    });
  }
  return app;
}
