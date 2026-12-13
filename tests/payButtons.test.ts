// --- pay-buttons --- The pricing page's pay buttons wrap a long provider label inside the button instead of letting it run
// past the button's edges (the Spanish crypto label at 320 px ran 28 px past both sides and pushed the page sideways where the
// font was wider). The browser proof is the smoke check "pricing: every pay button's words stay inside the button".
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buttonClass } from "@/components/ui/Button";

const tokens = (classes: string) => classes.split(/\s+/).filter(Boolean);

describe("a wrapping button", () => {
  it("lets its words wrap, centred, and grows from its size's height", () => {
    for (const size of ["sm", "md"] as const) {
      const wrapped = tokens(buttonClass({ size, wrap: true }));
      expect(wrapped).toContain("whitespace-normal");
      expect(wrapped).toContain("text-center");
      expect(wrapped).not.toContain("whitespace-nowrap");
      expect(wrapped).toContain(size === "sm" ? "min-h-8" : "min-h-10");
      expect(wrapped).not.toContain(size === "sm" ? "h-8" : "h-10");
      expect(wrapped).toContain("[@media(pointer:coarse)]:min-h-11");
    }
  });

  it("leaves every other button on one line at its fixed height", () => {
    const plain = tokens(buttonClass({ size: "md" }));
    expect(plain).toContain("whitespace-nowrap");
    expect(plain).toContain("h-10");
    expect(plain).not.toContain("whitespace-normal");
  });

  it("is what the pricing page's pay buttons use", () => {
    const cards = readFileSync(join(process.cwd(), "src", "components", "billing", "PlanCards.tsx"), "utf8");
    expect(cards).toMatch(/data-pay=\{provider\}[\s\S]*?buttonClass\(\{[^}]*\bwrap: true\b/);
    expect(cards).not.toContain('className: "whitespace-normal text-center"');
  });
});
