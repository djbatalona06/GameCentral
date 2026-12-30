// What the two people in the press box say. {who} is the player it happened to, {by} the one who did it.
export const LINES = {
  home_run: ['{who} just hit that into somebody\'s windscreen.', 'Tell the crane driver to look up!', 'That one is scrap now. Bye-bye, baseball.'],
  single: ['{who} pokes it through. Tidy.', 'Base hit. Nothing fancy, all of it legal.'],
  double: ['Two bags for {who}, standing up.', 'Off the tin! {who} trots into second.'],
  triple: ['{who} is still running. Somebody stop {who}.'],
  catch: ['{by} had it all the way. Probably.', 'Can of corn for {by}.', '{by} squeezes it. Sit down.'],
  force: ['Beat {who} by a step and a half.', 'Routine. {by} makes it look like work.'],
  tag: ['{by} slaps the tag on {who}. Ouch.'],
  double_play: ['Two for one, like everything in this yard.', 'Twin killing! The mechanics love it.'],
  error: ['Oh, {by}. That glove came with the car.', '{by} played that like a hot radiator.'],
  strikeout: ['{who} swings at a rumour.', '{who} goes back to think about it.', 'Rung up! Mind the bat rack.'],
  walk: ['Four wide ones. {who} takes a stroll.'],
  hbp: ['{who} wore that one. Rub some dirt on it.'],
  steal: ['They were not looking at {who}.'],
  takeout: ['That slide had a grudge in it.', 'I have seen gentler car crashes. Behind this fence, in fact.'],
  scrap: ['Here we go. Hold my hot pie.', 'The benches are empty and so are the excuses.'],
  loaded: ['Something shiny on that ball. I saw nothing.'],
  wild_pitch: ['That one had its own ideas.'],
  start: ['Good evening from Scrap Park, where the parking is permanent.'],
  break: ['Back after a word from Lou\'s Mufflers.'],
};
let turn = 0;
export const say = (key, e = {}) => { const l = LINES[key]; return l ? l[turn++ % l.length].replaceAll('{who}', e.who ?? 'The runner').replaceAll('{by}', e.by ?? 'The glove') : ''; };
