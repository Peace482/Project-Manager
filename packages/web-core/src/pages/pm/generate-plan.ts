import type { GeneratePlan } from 'shared/types';

/** In plain words, what pressing Generate will use. */
export function planLines(plan: GeneratePlan): string[] {
  const pictures = plan.ref_pictures;
  return [
    plan.stand_in
      ? 'A test stand-in is switched on: Lovable is not contacted and nothing is spent.'
      : 'Lovable makes 3 to 5 pictures, which spends your Lovable credits.',
    plan.new_project
      ? 'This is the first time: it creates one Lovable project named Art assets, used for all your projects.'
      : 'It uses your Art assets project in Lovable.',
    'It sends your description, the goal and any style notes from pm/SPEC.md.',
    pictures === 0
      ? 'No reference photos are sent.'
      : `It sends ${pictures} reference ${pictures === 1 ? 'photo' : 'photos'} from pm/refs/.`,
    ...(plan.studio && pictures > 0
      ? ['It also takes fresh pictures in Roblox Studio, if Studio is open.']
      : []),
    'Claude runs this as a send, which uses some of your Claude limit too.',
  ];
}
