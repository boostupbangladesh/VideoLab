import "@testing-library/jest-dom/vitest";

const { loadDictionary } = await import("@videolab/i18n/translate");
await Promise.all((["zh-CN", "vi", "tr", "fr", "cs"] as const).map(loadDictionary));
