const EMAIL = /[\w.+-]+@[\w-]+\.[\w.-]+/g;
const LONG_NUMBER = /\b\d[\d -]{5,}\d\b/g;
const PHONE = /\(?\b\d{3}\)?[ .-]?\d{3}[ .-]?\d{4}\b/g;

export function redact(text: string): string {
  return text.replace(EMAIL, '[email]').replace(PHONE, '[number]').replace(LONG_NUMBER, '[number]');
}
