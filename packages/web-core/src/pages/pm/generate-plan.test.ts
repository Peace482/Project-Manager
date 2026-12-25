import { describe, expect, it } from 'vitest';
import { planLines } from './generate-plan';

const PLAN = {
  studio: false,
  new_project: true,
  stand_in: false,
};

describe('what Generate will use', () => {
  it('warns about credits and the new project', () => {
    const text = planLines(PLAN).join(' ');
    expect(text).toContain('spends your Lovable credits');
    expect(text).toContain('creates one Lovable project');
  });

  it('mentions Studio and says when nothing is spent', () => {
    const text = planLines({
      ...PLAN,
      studio: true,
      new_project: false,
      stand_in: true,
    }).join(' ');
    expect(text).toContain('Roblox Studio');
    expect(text).toContain('nothing is spent');
  });
});
