export const firebaseConfig = {
  apiKey: '',
  authDomain: '',
  projectId: '',
  storageBucket: '',
  messagingSenderId: '',
  appId: '',
};

export const RECAPTCHA_ENTERPRISE_SITE_KEY = '';

export const MODELS = {
  guideCloud: 'gemini-3.5-flash-lite',
  planner: 'gemini-3.8-flash',
};

export const isConfigured = () => firebaseConfig.apiKey !== '' && firebaseConfig.appId !== '';
