import { extractElements } from '../src/core/elements';

(window as unknown as { __smSnap: unknown }).__smSnap = () => {
  const { snapshot } = extractElements(document);
  return JSON.stringify(snapshot);
};
