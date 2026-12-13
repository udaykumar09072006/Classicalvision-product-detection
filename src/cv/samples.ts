export interface SampleScenario {
  id: string;
  title: string;
  scenario: string;
  imageUrl: string;
  expected: {
    apples: number;
    oranges: number;
    unknowns: number;
  };
  notes: string;
}

export const SAMPLE_SCENARIOS: SampleScenario[] = [
  {
    id: 'separated',
    title: 'Separated Produce Line',
    scenario: 'Unevenly spaced, clearly separated red apples and navel oranges',
    imageUrl: '/src/assets/images/sample_separated_produce_1797176648506.jpg',
    expected: { apples: 7, oranges: 5, unknowns: 0 },
    notes: 'Tests baseline dual-range red HSV wrap-around and orange HSV separation on an off-white table.',
  },
  {
    id: 'touching',
    title: 'Touching Fruit Clusters',
    scenario: 'Same-class and cross-class touching pairs requiring Watershed split',
    imageUrl: '/src/assets/images/sample_touching_cluster_1797176648861.jpg',
    expected: { apples: 4, oranges: 4, unknowns: 0 },
    notes: 'Tests Euclidean Distance Transform + saddle-checked Watershed splitting on touching apples and touching oranges.',
  },
  {
    id: 'unknowns',
    title: 'Mixed Sizes & Non-Target Objects',
    scenario: 'Varied fruit sizes alongside a yellow lemon and blue ceramic cup',
    imageUrl: '/src/assets/images/sample_mixed_unknowns_1797176648499.jpg',
    expected: { apples: 4, oranges: 5, unknowns: 2 },
    notes: 'Tests rule-based UNKNOWN rejection so non-target items are flagged rather than forced into Apple or Orange.',
  },
  {
    id: 'lighting',
    title: 'Angled Shadows & Edge Occlusion',
    scenario: 'Side lighting, cast shadows, leaf occlusion, and edge-cropped apple',
    imageUrl: '/src/assets/images/sample_challenging_lighting_1797176648267.jpg',
    expected: { apples: 5, oranges: 4, unknowns: 0 },
    notes: 'Tests contrast normalization, shadow rejection, and partially occluded edge instances.',
  },
];
