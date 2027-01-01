// The headings used on case sheets and discharge summaries, and the section each one belongs to.
// Used for reading printed pages and for copying the format of an old summary.
const LIST = [
  ['diagnosis', /(?:(?:final|provisional|primary|principal|discharge|admission|admitting|working|clinical) )?diagnos[ie]s/],
  ['complaints', /(?:presenting |chief |present )?complaints?|c\/o|reasons? for admission|history of present(?:ing)? (?:illness|complaints?)|h\/o present illness|hopi/],
  ['past', /past (?:medical |surgical )?history|past h\/o|co-?morbidities|known co-?morbidities/],
  ['personal', /personal history/],
  ['family', /family history/],
  ['general', /(?:general (?:physical )?|o\/e|on )?examination(?: findings)?(?: (?:at|on) admission)?|general condition(?: (?:at|on) admission)?|o\/e|g\/e|vitals?(?: signs)?(?: (?:at|on) admission)?/],
  ['systemic', /systemic examination|s\/e|systems? examination/],
  ['local', /local examination|l\/e/],
  ['course', /(?:hospital course|course (?:in|during|of) (?:the )?(?:hospital|stay|ward|illness|hospital stay|treatment)|clinical course|course and (?:treatment|management))(?: (?:in|during) (?:the )?hospital(?: stay)?)?/],
  ['labs', /(?:laboratory |lab |blood )?investigations?(?: (?:reports?|done|chart))?/],
  ['treatment', /(?:treatment|medicines?|medications?|drugs?) (?:given|administered|chart|in (?:the )?hospital|during (?:the )?stay|given in (?:the )?hospital)|drug chart|treatment/],
  // Everything under these is for the patient to take home. The app never reads medicines from here.
  ['home', /(?:medications?|medicines?|treatment|drugs?) (?:advice|advised|(?:on|at) discharge|(?:to (?:take|be taken) )?at home)|discharge (?:medications?|medicines?|advice|prescription)|advice (?:on|at) discharge|take home medicines?|prescription|rx/],
  ['selfcare', /self[- ]?care advice|diet(?:ary)? advice|general advice/],
  ['dx', /discharge description/],
  ['allergy', /(?:drug |known )?allerg(?:y|ies)(?: history)?|history of allergy/],
  ['stop', /remarks?|signature.*|follow[- ]?up|review|plan|procedures?(?: done)?|operation notes?|impression|conclusion|summary typed by.*|prepared by.*|in case of emergenc.*|verified by.*|authori[sz]ed.*|doctor'?s? sign.*|end of report.*/],
];
const START = LIST.map(([id, r]) => [id, new RegExp(`^(?:\\d{1,2}[.)] *|[ivx]+[.)] *)?(${r.source}) *(?:[:\\-–]+ *|$)`, 'i')]);

/** A heading at the start of a line: { id, title, rest } or null. rest is what follows on the same line. */
export function headingOf(line) {
  const t = String(line).replace(/\s+/g, ' ').trim();
  for (const [id, r] of START) { const m = t.match(r); if (m) return { id, title: m[1], rest: t.slice(m[0].length), all: m[0] }; }
  return null;
}
