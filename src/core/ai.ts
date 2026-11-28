import { initializeApp, type FirebaseApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';
import { getAI, getGenerativeModel, GoogleAIBackend, InferenceMode, type GenerativeModel } from 'firebase/ai';
import { firebaseConfig, isConfigured, MODELS, RECAPTCHA_ENTERPRISE_SITE_KEY } from '../config';
import { GUIDE_SCHEMA, parsePlan, planPrompt } from './prompts';
import { FINISHED_SCHEMA } from './finished';
import type { GuideModels, ModelReply } from './guide';
import type { Source } from './types';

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

interface Models {
  app: FirebaseApp;
  guide: GenerativeModel;
  finished: GenerativeModel;
  cloudGuide: GenerativeModel;
  planner: GenerativeModel;
}

let models: Models | null = null;

function sourceOf(res: { inferenceSource?: string }): Source {
  return res.inferenceSource === 'on_device' ? 'on_device' : 'in_cloud';
}

function build(): Models {
  if (!isConfigured()) throw new NotConfiguredError();
  const app = initializeApp(firebaseConfig);
  const debugToken = typeof __APPCHECK_DEBUG_TOKEN__ === 'string' ? __APPCHECK_DEBUG_TOKEN__ : '';
  if (debugToken) self.FIREBASE_APPCHECK_DEBUG_TOKEN = debugToken;
  if (debugToken || RECAPTCHA_ENTERPRISE_SITE_KEY) {
    initializeAppCheck(app, {
      provider: new ReCaptchaEnterpriseProvider(RECAPTCHA_ENTERPRISE_SITE_KEY || 'debug-only'),
      isTokenAutoRefreshEnabled: true,
    });
  }
  const ai = getAI(app, { backend: new GoogleAIBackend() });
  const json = { responseMimeType: 'application/json', responseJsonSchema: GUIDE_SCHEMA };
  const guide = getGenerativeModel(ai, {
    mode: InferenceMode.PREFER_ON_DEVICE,
    onDeviceParams: {
      createOptions: {
        expectedInputs: [{ type: 'text', languages: ['en'] }],
        expectedOutputs: [{ type: 'text', languages: ['en'] }],
      },
      promptOptions: { responseConstraint: GUIDE_SCHEMA },
    },
    inCloudParams: { model: MODELS.guideCloud, generationConfig: json },
  });
  const finished = getGenerativeModel(ai, {
    mode: InferenceMode.PREFER_ON_DEVICE,
    onDeviceParams: {
      createOptions: {
        expectedInputs: [{ type: 'text', languages: ['en'] }],
        expectedOutputs: [{ type: 'text', languages: ['en'] }],
      },
      promptOptions: { responseConstraint: FINISHED_SCHEMA },
    },
    inCloudParams: { model: MODELS.guideCloud, generationConfig: { responseMimeType: 'application/json', responseJsonSchema: FINISHED_SCHEMA } },
  });
  const cloudGuide = getGenerativeModel(ai, {
    mode: InferenceMode.ONLY_IN_CLOUD,
    inCloudParams: { model: MODELS.guideCloud, generationConfig: json },
  });
  const planner = getGenerativeModel(ai, {
    mode: InferenceMode.ONLY_IN_CLOUD,
    inCloudParams: { model: MODELS.planner, tools: [{ googleSearch: {} }] },
  });
  return { app, guide, finished, cloudGuide, planner };
}

function get(): Models {
  models ??= build();
  return models;
}

async function run(model: GenerativeModel, prompt: string): Promise<ModelReply> {
  const result = await model.generateContent(prompt);
  return { text: result.response.text(), source: sourceOf(result.response) };
}

export const guideModels: GuideModels = {
  local: (prompt) => run(get().guide, prompt),
  cloud: (prompt) => run(get().cloudGuide, prompt),
  localFinished: (prompt) => run(get().finished, prompt),
};

export async function planTask(goal: string, url: string): Promise<{ steps: string[]; source: Source }> {
  const reply = await run(get().planner, planPrompt(goal, url));
  return { steps: parsePlan(reply.text), source: reply.source };
}

export async function deviceModelStatus(): Promise<string> {
  const lm = (globalThis as { LanguageModel?: { availability: (o?: object) => Promise<string> } }).LanguageModel;
  if (!lm) return 'unavailable';
  return lm.availability({ expectedInputs: [{ type: 'text', languages: ['en'] }], expectedOutputs: [{ type: 'text', languages: ['en'] }] });
}
