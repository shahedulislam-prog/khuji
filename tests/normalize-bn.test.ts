import { describe, it, expect } from "vitest";
import {
  normalizeBnText,
  detectReviewLanguage,
  transliterateBnToLatin,
} from "@/modules/directory/normalize-bn";

describe("normalizeBnText (Bengali + Banglish Search Parity)", () => {
  it("expands Dhaka Banglish typos & abbreviations identically", () => {
    expect(normalizeBnText("Kachi Biriyani DMD Cafe")).toBe("kacchi biryani dhanmondi");
  });

  it("folds Bengali Unicode composition exclusions (decomposed vs precomposed ড়/ঢ়/য়)", () => {
    const decomposed = "বাড়ি"; // বাড + ় + ি
    const precomposed = "বাড়ি"; // বাড়ি
    expect(normalizeBnText(decomposed)).toBe(normalizeBnText(precomposed));
  });

  it("converts Bengali digits (০-৯) to ASCII (0-9) and strips Dhaka stop-words", () => {
    expect(normalizeBnText("Road ১২ Banani Restaurant হোটেল")).toBe("road 12 banani");
  });

  it("normalizes Khanda Ta (ৎ) consistently", () => {
    const withKhanda = "উৎসব";
    const withHasanta = "উত্‌সব";
    expect(normalizeBnText(withKhanda)).toBe(normalizeBnText(withHasanta));
  });

  it("detects bn, en, and banglish accurately", () => {
    expect(detectReviewLanguage("কাচ্চি খুব মজার ছিল")).toBe("bn");
    expect(detectReviewLanguage("Great service and clean tables")).toBe("en");
    expect(detectReviewLanguage("Kacchi ta darun chilo")).toBe("banglish");
  });

  it("transliterates Bengali script for cross-script 120m entity resolution", () => {
    const latin = transliterateBnToLatin("কাচ্চি ভাই");
    expect(latin).toContain("kachi");
  });
});
