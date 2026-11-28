export const firebaseConfig = {
  apiKey: 'AIzaSyDGJKmEEEMk1swEcMi8l6JERobqQC2r0z8',
  authDomain: 'show-me-hybrid.firebaseapp.com',
  projectId: 'show-me-hybrid',
  storageBucket: 'show-me-hybrid.firebasestorage.app',
  messagingSenderId: '791003956404',
  appId: '1:791003956404:web:b5f2f0e88b1e9a3228c3e1',
};

export const RECAPTCHA_ENTERPRISE_SITE_KEY = '6LemeTcuAAAAAO4MXcLFTfYuMHx8Guzr0zeiOrzj';

export const MODELS = {
  guideCloud: 'gemini-3.5-flash-lite',
  planner: 'gemini-3.8-flash',
};

export const isConfigured = () => firebaseConfig.apiKey !== '' && firebaseConfig.appId !== '';

export const FAMILY_PAGE_URL = 'https://show-me-hybrid.web.app/family.html';
