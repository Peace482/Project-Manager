import { describe, expect, it } from 'vitest';
import { planLines } from './generate-plan';

const PLAN = {
  ref_pictures: 0,
  studio: false,
  new_project: true,
  stand_in: false,
};

describe('what Generate will use', () => {
  it('warns about credits and the new project', () => {
    const text = planLines(PLAN).join(' ');
    expect(text).toContain('spends your Lovable credits');
    expect(text).toContain('creates one Lovable project');
    expect(text).toContain('No reference photos');
  });

  it('counts pictures and says when nothing is spent', () => {
    const text = planLines({
      ...PLAN,
      ref_pictures: 2,
      new_project: false,
      stand_in: true,
    }).join(' ');
    expect(text).toContain('2 reference photos');
    expect(text).toContain('nothing is spent');
  });
});
