import { afterEach, describe, expect, it } from "vitest";
import {
  getActiveVerticalConfig,
  isProofTypeAllowedForVertical,
  validateSubRatingsForVertical,
} from "@/lib/verticals";

const previousLaunchVertical = process.env.NEXT_PUBLIC_LAUNCH_VERTICAL;

afterEach(() => {
  if (previousLaunchVertical === undefined) {
    delete process.env.NEXT_PUBLIC_LAUNCH_VERTICAL;
  } else {
    process.env.NEXT_PUBLIC_LAUNCH_VERTICAL = previousLaunchVertical;
  }
});

describe("launch vertical registry", () => {
  it("defaults to dining and exposes the locked Dhaka launch areas", () => {
    delete process.env.NEXT_PUBLIC_LAUNCH_VERTICAL;
    const config = getActiveVerticalConfig();

    expect(config.slug).toBe("dining");
    expect(config.defaultLaunchAreas).toEqual([
      "gulshan",
      "banani",
      "dhanmondi",
      "uttara-east",
      "uttara-west",
    ]);
    expect(config.subRatings).toHaveLength(4);
    expect(config.subRatings[0]).toMatchObject({
      key: "food_quality",
      labelEn: expect.any(String),
      labelBn: expect.any(String),
    });
  });

  it("resolves category slugs and rejects unknown sub-rating keys", () => {
    expect(
      validateSubRatingsForVertical("cafes", {
        food_quality: 5,
        service: 4,
        unsupported: 3,
      })
    ).toEqual(["unsupported"]);
    expect(
      validateSubRatingsForVertical("clinics", {
        doctor_care: 5,
        cleanliness: 4,
      })
    ).toEqual([]);
  });

  it("uses the configured launch vertical and its proof policy", () => {
    process.env.NEXT_PUBLIC_LAUNCH_VERTICAL = "clinics";
    expect(getActiveVerticalConfig().slug).toBe("clinics");
    expect(isProofTypeAllowedForVertical("clinic", "receipt_photo")).toBe(true);
    expect(isProofTypeAllowedForVertical("clinic", "qr_bill")).toBe(false);
  });
});
