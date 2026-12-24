// مقاسات ولون كعب كل غلاف حقيقي — الصور في public/images/books/<slug>.webp
// الأغلفة ملك ناشريها، ومعروضة للتعريف بالكتاب وترشيحه بس.
export const BOOK_COVERS: Record<string, { ratio: number; spine: string; dark: boolean }> = {
  "the-vignelli-canon": { ratio: 0.704, spine: "#ef4f26", dark: true },
  "the-shape-of-design": { ratio: 0.628, spine: "#f8fbfe", dark: false },
  "graphic-design-rules": { ratio: 0.745, spine: "#030003", dark: true },
  "design-is-storytelling": { ratio: 0.753, spine: "#050505", dark: true },
  "universal-principles-of-design": { ratio: 0.85, spine: "#017ec4", dark: true },
  "thinking-with-type": { ratio: 0.823, spine: "#dfd1c5", dark: false },
  "typographie-emil-ruder": { ratio: 1.027, spine: "#fefefe", dark: false },
  "the-anatomy-of-type": { ratio: 0.781, spine: "#f7d4d5", dark: false },
  "designing-brand-identity": { ratio: 0.785, spine: "#eb6c21", dark: true },
  "principles-of-logo-design": { ratio: 0.772, spine: "#312e32", dark: true },
  "logo-modernism": { ratio: 0.675, spine: "#ea4d3c", dark: true },
  "grid-systems-in-graphic-design": { ratio: 0.704, spine: "#fffeff", dark: false },
  "the-layout-book": { ratio: 0.778, spine: "#fffeff", dark: false },
  "interaction-of-color": { ratio: 0.652, spine: "#fdfffc", dark: false },
  "design-elements-color-fundamentals": { ratio: 1.0, spine: "#30302d", dark: true },
  "steal-like-an-artist": { ratio: 1.0, spine: "#241d21", dark: true },
  "the-creative-act": { ratio: 0.681, spine: "#caccc6", dark: false },
  "citizen-designer": { ratio: 0.667, spine: "#000000", dark: true },
  "the-design-thinking-playbook": { ratio: 1.221, spine: "#fffeff", dark: false },
};
