// The Night journey: from home outward, twenty minutes in all. Each stop is a finished Watch place; the captions repeat only what its own notes say.
import { watchScene } from '../watch/list.js'

export const MINUTES = 20
const ALL = [
  { id: 'lapland', words: ['A frozen lake in northern Sweden. The stars are tonight’s.', 'The green light is oxygen, glowing about 60 miles up. This is a calm evening’s pace.', 'In old Sweden some called it herring flash: light glinting off great shoals in the sea.', 'Now we leave, and go outward.'] },
  { id: 'desert', words: ['A desert with no town lights near. The middle of our own galaxy is rising.', 'Its light has been on the way for about 27,000 years.', 'The dark lanes are cold dust, in front of the stars.', 'All of this turns around the middle about once in 230 million years.'] },
  { id: 'apollo', words: ['Tranquility Base, July 1969. This is Neil Armstrong’s own photograph.', 'There is no wind here. The footprints are still sharp.', 'Look up and to the left, and Earth hangs there, about 60 degrees up.', 'It takes light a little over one second to get here from home.'] },
  { id: 'mars-rim', words: ['The rim of Valles Marineris, on Mars.', 'The canyon is about 2,500 miles long. It would reach across the United States.', 'The shape of the land comes from spacecraft height maps.', 'The air is so thin that you would hear almost nothing.'] },
  { id: 'jupiter-still', words: ['Jupiter, photographed by the Juno spacecraft from close by.', 'Every pale swirl is a storm. Many are wider than a whole country.', 'There is no ground below the clouds. They only get deeper and warmer.', 'It turns once in under ten hours.'] },
  { id: 'saturn-shadow', words: ['Behind Saturn, with the Sun hidden.', 'This is one real photograph, made by Cassini in July 2013.', 'One of the small dots by the rings is Earth. Everyone alive was in this picture.', 'The faint blue ring is ice, thrown out by the little moon Enceladus.'] },
  { id: 'pluto', words: ['Pluto. The Sun is only a very bright star here.', 'The plain is frozen nitrogen, and it slowly churns.', 'Charon never rises or sets. The two worlds always face each other.', 'From here on, there are only stars.'] },
  { id: 'pleiades', view: 'stay', words: ['The Pleiades, close by. These stars are only about 100 million years old.', 'The blue is starlight on dust they happen to be passing through.', 'Almost every people on Earth had a name for them. In Sweden: Sjustjärnorna, the seven stars.', 'Seen from home they fit behind a fingertip.'] },
  { id: 'orion', words: ['The Orion Nebula. New stars are lighting up in here.', 'Four hot young stars near the middle make most of it glow.', 'About 3,000 stars are in this one picture.', 'The light you see left it about 1,350 years ago.'] },
  { id: 'horsehead', words: ['The Horsehead, seen in infrared light that passes partly through the dust.', 'It is cold gas and dust. The bright edge is where starlight wears it away.', 'In about five million years it will be gone.', 'The small smudges behind it are whole galaxies.'] },
  { id: 'pillars', words: ['The Pillars of Creation.', 'Towers of cold gas, several light years tall. Stars are forming at the tips.', 'The colors stand for infrared light, which no eye can see.', 'The light left here about 6,500 years ago.'] },
  { id: 'andromeda', words: ['Another galaxy: Andromeda. About a trillion suns.', 'From a dark place it is a faint grey smudge, the farthest thing most eyes can see.', 'Its light set out 2.5 million years ago, before there were people like us.', 'Home is somewhere behind you, in a galaxy much like this one.'] },
]
/** Only places that are finished; the twenty minutes are shared between them. */
export const STOPS = ALL.map((s) => ({ ...s, scene: watchScene(s.id) })).filter((s) => s.scene)
export const STOP_S = Math.round((MINUTES * 60) / STOPS.length)
/** Which caption shows `t` seconds into a stop, or -1: each gets a long, quiet gap after it. */
export function wordAt(t, n = 4, len = STOP_S) { const first = 5, each = (len - first - 6) / n, k = Math.floor((t - first) / each); return t >= first && k < n && (t - first) - k * each < Math.min(15, each * 0.7) ? k : -1 }
