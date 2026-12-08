// Task O3-C1: each of the day's modifiers is shown by name with its effect text.
import { render, screen, within } from '@testing-library/react';
import { MODIFIERS } from '@daily-delve/shared';
import { describe, expect, it } from 'vitest';
import { ModifierList } from './ModifierList.tsx';

const ALL = Object.keys(MODIFIERS);

describe('ModifierList', () => {
  it("finds each modifier's name and effect text", () => {
    render(<ModifierList modifiers={ALL} />);
    const list = screen.getByRole('list', { name: "Today's modifiers" });
    for (const id of ALL) {
      expect(within(list).getByText(MODIFIERS[id]!.name)).toBeInTheDocument();
      expect(within(list).getByText(MODIFIERS[id]!.text)).toBeInTheDocument();
    }
  });

  it('keeps the effect text for screen readers when compact', () => {
    render(<ModifierList modifiers={['iron-hides']} variant="compact" />);
    const item = screen.getByRole('listitem');
    expect(item).toHaveTextContent('Iron Hides');
    expect(item).toHaveTextContent(MODIFIERS['iron-hides']!.text);
    expect(item).toHaveAttribute('title', MODIFIERS['iron-hides']!.text);
  });

  it('draws nothing on a day without modifiers', () => {
    const { container } = render(<ModifierList modifiers={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});
