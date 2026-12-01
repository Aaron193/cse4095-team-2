// Keyword explanations (task P3-C3): one sentence each, matching TODO.md, Reference R3. They
// are shown as tooltips on status badges and on the keywords in card text.

export type GlossaryTerm = 'Burn' | 'Chill' | 'Poison' | 'Shatter' | 'Exhaust' | 'Shield';

export const GLOSSARY: Readonly<Record<GlossaryTerm, string>> = {
  Burn: 'At the end of the turn, Burn deals its stacks as damage (Shield absorbs it), then halves.',
  Chill:
    'Each attack hit by a Chilled unit deals that much less damage; Chill falls by 1 each turn.',
  Poison:
    'At the end of the turn, Poison takes its stacks from HP, ignoring Shield, then falls by 1.',
  Shatter: 'Removes all Chill from the target and deals damage for each stack removed.',
  Exhaust: 'After it is played, this card is gone for the rest of the fight.',
  Shield: 'Absorbs damage before HP, and expires just before its owner acts again.',
};

export function isGlossaryTerm(word: string): word is GlossaryTerm {
  return Object.prototype.hasOwnProperty.call(GLOSSARY, word);
}

/** "Burn: At the end of the turn, ..." for a tooltip. */
export function explain(term: GlossaryTerm): string {
  return `${term}: ${GLOSSARY[term]}`;
}
