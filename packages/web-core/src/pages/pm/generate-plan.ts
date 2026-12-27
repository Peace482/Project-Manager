import type { GeneratePlan } from 'shared/types';

/** In plain words, what pressing Generate will use. */
export function planLines(plan: GeneratePlan): string[] {
  return [
    plan.stand_in
      ? 'A test stand-in is switched on: Lovable is not contacted and nothing is spent.'
      : 'Lovable makes 3 to 5 pictures, which spends your Lovable credits.',
    plan.new_project
      ? 'This is the first time: it creates one Lovable project named Art assets, used for all your projects.'
      : 'It uses your Art assets project in Lovable.',
    'It sends your words, your pictures, and the goal and style notes from pm/SPEC.md.',
    ...(plan.studio
      ? [
          'With nothing under "already made", it first looks in Roblox Studio, if open, for things to match.',
        ]
      : []),
    'Claude’s answer in Saved entries shows the pictures. Pick one or write your own answer.',
    'If work is running, this waits for it to finish, unless you pick New agent.',
    'Claude runs this as a send, which uses some of your Claude limit too.',
  ];
}
