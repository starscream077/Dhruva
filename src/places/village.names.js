// Names: whom he has met, and what happens when he greets somebody. Seen from him everybody is a stranger until he asks.
// From then on a name shows softly when he looks at somebody, and he uses it. The names are kept with the journey (`deeds` in story.js).
//
//   const names = createNames(ctx, { people, director, touch, free: () => nothing else is going on, full: () => he holds something, busy: name => who must not be spoken to now });
//   names.press()   the Voice button; false if nobody is there      names.learn('headman')      names.update(dt)
import * as THREE from 'three';
import { doDeed, hasDone } from '../story.js';
import { smooth } from '../world.js';

// deed: what the journey remembers.   gives: what he says when he is greeted.   calls: how Dhruva says his name from then on
export const WHO = {
  village_child: { deed: 'metBalu', name: 'Balu', calls: '3c24' },
  headman: { deed: 'metGopal', name: 'Gopal', gives: ['3c31'], calls: '3c25' },
  village_woman: { deed: 'metTara', name: 'Tara', gives: ['3c32'], calls: '3c26' },
  wrestler: { deed: 'metBhima', name: 'Bhima', gives: ['3c01', '3c02', '3c03'], calls: '3c27' },
  cartman: { deed: 'metHari', name: 'Hari', gives: ['3c33'], calls: '3c28' },
  weaver: { deed: 'metKamala', name: 'Kamala', gives: ['3c34'], calls: '3c29' },
  water_woman: { deed: 'metSavitri', name: 'Savitri', gives: ['3c35'], calls: '3c30' },
};
const ASKS = ['3b12a', '3b12b', '3b12c'];          // shy the first time; after that the other two take turns
const OWN = ['3c02'];                              // these he says himself
export const NAME_SOUNDS = [...ASKS, '3c05', '3c06', ...Object.values(WHO).flatMap(w => [...w.gives ?? [], w.calls])].map(id => 'voice/' + id);
const NEAR = 3.4, SEES = 7.5, AHEAD = Math.cos(.44), LOOKS = Math.cos(.20); // metres and radians: whom he can greet; whose name he sees
const FOLD = -.010;                                // metres: so far from the middle each of his own palms stays; much further below 0 his hands would go through each other
const AGAIN = 20;                                  // seconds until he says the same name again

export function createNames(ctx, { people, director, touch, free, full, busy = () => false }) {
  const { engine, player, hud } = ctx, { camera } = engine, { later } = director, head = new THREE.Vector3(), ahead = new THREE.Vector3(), v = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3(), all = [...Object.keys(WHO), 'old_woman'];
  const HER = { deed: 'metAnna', name: 'Anna' }, of = name => name === 'old_woman' ? HER : WHO[name], knows = name => !!of(name) && hasDone(of(name).deed);
  let talks = null, hands = 0, seen = null, glimpse = 0, said = {}, told = false, learned = null, asked = 0, wish = null, waits = 0;

  function find(far, straight) { // the one he looks at most directly
    camera.getWorldDirection(ahead);
    let best = null, most = straight;
    for (const name of all) {
      const person = people[name];
      if (!person.group.visible || busy(name)) continue;
      head.setFromMatrixPosition(person.bones.head.matrixWorld).sub(camera.position);
      const d = head.length(), k = head.dot(ahead) / d;
      if (d < far && k > most) { most = k; best = name; }
    }
    return best;
  }
  function learn(name) {
    if (knows(name)) return;
    doDeed(WHO[name].deed);
    if (Object.values(WHO).every(w => hasDone(w.deed))) doDeed('namesLearned');
    learned?.(name);
  }
  const ends = (name, seconds) => later(seconds, () => { if (talks === name) talks = null; people.holds(name, false); });
  const turnsTo = name => { const person = people[name]; people.holds(name, true); person.does('stand'); person.face(player.x, player.z); };
  // one line after the other, his own and theirs
  function converse(name, lines, then) {
    const [id, ...rest] = lines;
    if (!id) { then?.(); return; }
    const long = director.sayNow(id);
    if (!OWN.includes(id) && !ASKS.includes(id) && id !== '3c05') people[name].talk(long);
    later(long + .35, () => converse(name, rest, then));
  }
  const api = {
    knows, learn, find: () => find(NEAR, AHEAD),
    get talks() { return talks; }, get count() { return Object.keys(WHO).filter(knows).length; }, get shows() { return glimpse > .5 ? seen : null; },
    onLearned(run) { learned = run; },
    // somebody tells his name without having been asked
    tells(name, then) { people[name].greets(2.0); learn(name); said[name] = director.clock; later(.9, () => converse(name, WHO[name].gives ?? [], then)); },
    knowsHer() { told = true; }, // on the last morning he asks in another way
    folds(seconds) { if (!full()) hands = seconds; }, // his own hands, if they are free
    // gives back whether there was somebody
    press() {
      const name = find(NEAR, AHEAD);
      if (!name || talks || !free()) return !!name && !!talks;
      if (!director.quiet || director.expecting) { wish = name; waits = 6; return true; } // somebody is still speaking: he waits until it is quiet
      wish = null;
      const person = people[name];
      if (name === 'old_woman') {
        api.folds(1.8);
        if (told || knows(name)) { person.nod(); return true; }
        told = true; talks = name; turnsTo(name);
        converse(name, ['3c05', '3c06'], () => ends(name, 2.5));
        return true;
      }
      if (knows(name)) {
        api.folds(1.5);
        person.nod();
        if (!(director.clock - said[name] < AGAIN)) { said[name] = director.clock; person.watch(true); director.sayNow(WHO[name].calls); }
        return true;
      }
      talks = name;
      api.folds(2.6);
      turnsTo(name);
      const long = director.sayNow(ASKS[!asked ? 0 : full() ? 2 : 1 + (asked - 1) % 2]);
      asked++;
      const answer = () => { // whoever was on the ground gets up first
        if (!person.up) { later(.15, answer); return; }
        person.greets(2.0);
        learn(name);
        said[name] = director.clock;
        later(.55, () => converse(name, WHO[name].gives ?? [], () => ends(name, 3.2)));
      };
      later(long + .2, answer);
      return true;
    },
    begin() { talks = seen = wish = null; hands = glimpse = 0; said = {}; told = false; asked = api.count ? 1 : 0; hud.name(''); },
    // here: nothing else is going on, and the button is his
    update(dt, here) {
      if (here) word();
      if (wish) { if ((waits -= dt) < 0 || find(NEAR, AHEAD) !== wish) wish = null; else if (director.quiet && !director.expecting) api.press(); }
      shows(dt);
      folding(dt);
    },
    hide() { hud.name(''); hud.openVoice(false); },
  };
  // the word on the button: whoever stands before him can be greeted
  function word() {
    const near = free() && !talks ? find(NEAR, AHEAD) : null, stranger = near && (near === 'old_woman' ? !told : !knows(near));
    hud.setVoice(near || talks ? 'Greet' : 'Bow');
    hud.openVoice(!!stranger && director.quiet);
  }
  // a name, softly, over the one he looks at
  function shows(dt) {
    const now = free() ? find(SEES, LOOKS) : null, known = now && knows(now) ? now : null;
    if (known && known !== seen && glimpse < .05) seen = known;
    glimpse += ((known && known === seen ? 1 : 0) - glimpse) * (1 - Math.exp(-dt * (known ? 3.5 : 2.2)));
    if (seen && glimpse > .03) {
      v.setFromMatrixPosition(people[seen].bones.head.matrixWorld);
      v.y += .34;
      v.project(camera);
      if (v.z < 1) hud.name(of(seen).name, v.x, v.y, smooth(0, 1, glimpse)); else hud.name('');
    } else hud.name('');
  }
  // he folds his own hands
  function folding(dt) {
    if (hands > 0) {
      hands -= dt;
      camera.getWorldDirection(ahead);
      right.set(1, 0, 0).applyQuaternion(camera.quaternion);
      up.set(0, 1, 0).applyQuaternion(camera.quaternion);
      for (const [hand, side] of [[touch.right, 1], [touch.left, -1]]) {
        v.copy(camera.position).addScaledVector(ahead, .40).addScaledVector(up, -.205).addScaledVector(right, side * FOLD);
        hand.reach(v.x, v.y, v.z, [right.x * side, right.y * side, right.z * side], [up.x + ahead.x * .22 - right.x * side * .07, up.y + ahead.y * .22 - right.y * side * .07, up.z + ahead.z * .22 - right.z * side * .07], .03, 1.35); // the fingertips lean against each other
      }
    }
  }
  return api;
}
