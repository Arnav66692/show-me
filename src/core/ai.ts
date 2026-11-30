import { getAI, getGenerativeModel, GoogleAIBackend, InferenceMode, type GenerativeModel } from 'firebase/ai';
import { MODELS } from '../config';
import { firebaseApp } from './firebase';
import { ANSWER_SCHEMA, GUIDE_SCHEMA, parseAnswerReply, parsePlan, planPrompt, type ParsedAnswer } from './prompts';
import { FINISHED_SCHEMA } from './finished';
import type { GuideModels, ModelReply } from './guide';
import type { Source } from './types';

export { NotConfiguredError } from './firebase';

interface Models {
  answer: GenerativeModel;
  cloudText: GenerativeModel;
  cloudAnswer: GenerativeModel;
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
  const app = firebaseApp();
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
  const answer = getGenerativeModel(ai, {
    mode: InferenceMode.PREFER_ON_DEVICE,
    onDeviceParams: {
      createOptions: {
        expectedInputs: [{ type: 'text', languages: ['en'] }],
        expectedOutputs: [{ type: 'text', languages: ['en'] }],
      },
      promptOptions: { responseConstraint: ANSWER_SCHEMA },
    },
    inCloudParams: { model: MODELS.guideCloud, generationConfig: { responseMimeType: 'application/json', responseJsonSchema: ANSWER_SCHEMA } },
  });
  const cloudText = getGenerativeModel(ai, { mode: InferenceMode.ONLY_IN_CLOUD, inCloudParams: { model: MODELS.guideCloud } });
  const cloudAnswer = getGenerativeModel(ai, {
    mode: InferenceMode.ONLY_IN_CLOUD,
    inCloudParams: { model: MODELS.guideCloud, generationConfig: { responseMimeType: 'application/json', responseJsonSchema: ANSWER_SCHEMA } },
  });
  const cloudGuide = getGenerativeModel(ai, {
    mode: InferenceMode.ONLY_IN_CLOUD,
    inCloudParams: { model: MODELS.guideCloud, generationConfig: json },
  });
  const planner = getGenerativeModel(ai, {
    mode: InferenceMode.ONLY_IN_CLOUD,
    inCloudParams: { model: MODELS.planner, tools: [{ googleSearch: {} }] },
  });
  return { answer, cloudText, cloudAnswer, guide, finished, cloudGuide, planner };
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
  const reply = await run(get().planner, planPrompt(goal, url.split(/[?#]/)[0]));
  return { steps: parsePlan(reply.text), source: reply.source };
}

export async function deviceModelStatus(): Promise<string> {
  const lm = (globalThis as { LanguageModel?: { availability: (o?: object) => Promise<string> } }).LanguageModel;
  if (!lm) return 'unavailable';
  return lm.availability({ expectedInputs: [{ type: 'text', languages: ['en'] }], expectedOutputs: [{ type: 'text', languages: ['en'] }] });
}

async function toBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

export async function transcribeInCloud(audio: Blob): Promise<string> {
  const result = await get().cloudText.generateContent([
    { type: 'text', text: 'Write down exactly what the person says in this recording. Reply with only their words.' },
    { type: 'inlineData', inlineData: { data: await toBase64(audio), mimeType: audio.type || 'audio/webm' } },
  ]);
  return result.response.text();
}

export async function answerQuestion(prompt: string): Promise<ParsedAnswer & { source: Source }> {
  const reply = await run(get().answer, prompt);
  const local = { ...parseAnswerReply(reply.text), source: reply.source };
  if (local.elementId > 0 || reply.source === 'in_cloud') return local;
  try {
    const cloud = await run(get().cloudAnswer, prompt);
    return { ...parseAnswerReply(cloud.text), source: cloud.source };
  } catch {
    return local;
  }
}
