// A synchronous decision preview over current inventory and supplied retrieval.
// No inference, persistent configuration or inventory writes happen here.
import { normalizeText } from './search.js';
import { InputError, validateAnswerRules, answerIgnoredWords as ignored } from './validation.js';

const endings = ['orna', 'arna', 'erna', 'heten', 'heter', 'ningar', 'na', 'en', 'et', 'or', 'ar', 'er'];
const negatives = new Set('inte ingen inget inga utan saknas no not without kein keine keinen ohne'.split(' '));
function forms(word) {
  const values = new Set([word]);
  if (!/\d/.test(word)) for (const end of endings) {
    if (word.endsWith(end) && word.length - end.length >= 3) values.add(word.slice(0, -end.length));
  }
  // Swedish cable nouns drop the unstressed e in the plural: kabel/kablar.
  // This is a bounded inflection family, not a spelling correction or synonym.
  if (!/\d/.test(word) && /kabeln?$/.test(word)) values.add(word.replace(/kabeln?$/, 'kabl'));
  return values;
}
const normalizedContents = value => normalizeText((value || '').replace(/(\d)(mm|cm|kg|ml|hz)\b/gi, '$1 $2'));
const words = value => normalizedContents(value).split(' ').filter(word => word && !ignored.has(word));
const same = (a, b) => [...forms(a)].some(word => forms(b).has(word));
function covers(query, field) {
  const requested = words(query), available = words(field);
  return requested.length > 0 && requested.every(word => available.some(other => same(word, other)));
}
function denies(query, field) {
  return (field || '').split(/[.;!\n]/).some(clause => words(clause).some(word => negatives.has(word)) && covers(query, clause));
}
function labelMatch(query, label) {
  // Treat punctuation/compound spacing equivalently, without fuzzy code matching.
  const a = words(query), b = words(label);
  return a.length > 0 && b.length > 0 && (same(a.join(''), b.join(''))
    || (a.length === b.length && a.every((word, index) => same(word, b[index]))));
}
function evidenceQueries(query) {
  const terms = words(query).filter(term => term !== 'for');
  // Swedish compound/order equivalence applies to source evidence only. Keep
  // owner rule triggers distinct: these phrasings may have different policies.
  if (terms.length === 2 && terms.some(term => same(term, 'kabel')) && terms.some(term => same(term, 'natverk'))) return [query, 'nätverkskabel'];
  if (terms.length === 1 && same(terms[0], 'natverkskabel')) return [query, 'kabel för nätverk'];
  return [query];
}
function evidence(query, box) {
  if (labelMatch(query, box.boxId) || labelMatch(query, box.locationId)) return 'identifier';
  const variants = evidenceQueries(query);
  if (variants.some(q => labelMatch(q, box.label))) return 'label';
  if (variants.some(q => covers(q, (box.itemKeywords || []).join(' ')))) return 'keyword';
  if (variants.some(q => covers(q, [box.label, box.summary, ...(box.itemKeywords || [])].join(' ')))) return 'summary';
  return null;
}

const languageText = {
  en: { no: 'I found no supported match in the inventory.', noFor: terms => `I found no supported match for "${terms}" in the inventory.`, clarify: 'Which type do you need?', at: 'is at',
    options: (count, list) => `I found ${count} kinds: ${list}. Which one do you need?`, someOptions: (count, list) => `I found ${count} kinds, for example ${list}. Which one do you need?`, and: 'and', or: 'or', inch: 'inch',
    found: count => `I found ${count} kinds:`, more: count => `and ${count} more` },
  sv: { no: 'Jag hittar ingen säker träff i inventeringen.', noFor: terms => `Jag hittar ingen säker träff för "${terms}" i inventeringen.`, clarify: 'Vilken sort behöver du?', at: 'finns på',
    options: (count, list) => `Jag hittade ${count} sorter: ${list}. Vilken behöver du?`, someOptions: (count, list) => `Jag hittade ${count} sorter, till exempel ${list}. Vilken behöver du?`, and: 'och', or: 'eller', inch: 'tum',
    found: count => `Jag hittade ${count} sorter:`, more: count => `och ${count} till` },
  de: { no: 'Ich finde keinen belegten Treffer im Inventar.', noFor: terms => `Ich finde keinen belegten Treffer für "${terms}" im Inventar.`, clarify: 'Welche Art brauchst du?', at: 'befindet sich bei',
    options: (count, list) => `Ich habe ${count} Arten gefunden: ${list}. Welche brauchst du?`, someOptions: (count, list) => `Ich habe ${count} Arten gefunden, zum Beispiel ${list}. Welche brauchst du?`, and: 'und', or: 'oder', inch: 'Zoll',
    found: count => `Ich habe ${count} Arten gefunden:`, more: count => `und ${count} weitere` }
};
const textFor = language => languageText[language] || languageText.en;
// A label such as 7" Propellrar is read aloud as "7 tum Propellrar".
const spokenLabel = (label, text) => label.replace(/(\d)\s*(?:"|”|″|'')/g, `$1 ${text.inch} `).replace(/\s+/g, ' ').trim();
const joinList = (items, word) => items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} ${word} ${items.at(-1)}`;
// One spoken location sentence per box, shared by answers and follow-up replies.
export function locationAnswer(boxes, language) {
  const text = textFor(language);
  return boxes.map(box => `${box.label} ${text.at} ${Object.values(box.location).filter(Boolean).join(', ')}`).join('; ') + '.';
}
// Where no reply can follow (web search), the choices are listed with their places instead of
// a question: "Jag hittade 2 sorter: 7 tum Propellrar finns på Hylla A; 3 tum ... ."
// Up to four boxes are named; more are counted.
export function choicesAnswer(boxes, language) {
  const text = textFor(language);
  if (boxes.length < 2) return boxes.length ? locationAnswer(boxes, language) : text.clarify;
  const named = boxes.slice(0, 4).map(box => `${spokenLabel(box.label || '', text)} ${text.at} ${Object.values(box.location || {}).filter(Boolean).join(', ')}`);
  return `${text.found(boxes.length)} ${named.join('; ')}${boxes.length > 4 ? `; ${text.more(boxes.length - 4)}` : ''}.`;
}
// A clarifying question names the choices, so the person knows what to answer.
// Up to four distinct labels are listed; more are summarized with three examples.
export function clarifyQuestion(boxes, language) {
  const text = textFor(language);
  let labels = [...new Set(boxes.map(box => spokenLabel(box.label || '', text)).filter(Boolean))];
  // "7 tum Propellrar, 3 tum Propellrar" reads better as "7 tum, 3 tum".
  const shared = labels.length > 1 ? labels[0].toLowerCase().split(' ').filter(word => word !== text.inch.toLowerCase() && labels.every(label => label.toLowerCase().split(' ').includes(word))) : [];
  const trimmed = labels.map(label => label.split(' ').filter(word => !shared.includes(word.toLowerCase())).join(' '));
  if (shared.length && trimmed.every(Boolean) && new Set(trimmed).size === trimmed.length) labels = trimmed;
  if (labels.length < 2) return text.clarify;
  if (labels.length <= 4) return text.options(labels.length, joinList(labels, text.or));
  return text.someOptions(labels.length, joinList(labels.slice(0, 3), text.and));
}
export const noMatchText = (query, language) => {
  const text = textFor(language), terms = searchedTerms(query);
  return terms ? text.noFor(terms) : text.no;
};

// Speech recognition often mishears, so a no-match answer repeats what was
// searched for. Keep the original spelling; drop only question filler words.
export function searchedTerms(query) {
  const kept = query.split(/\s+/).map(token => token.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''))
    .filter(token => token && words(token).length);
  const terms = kept.join(' ');
  return terms.length > 120 ? `${terms.slice(0, 120).replace(/\s+\S*$/, '')}…` : terms;
}

export function previewAnswerDecision(query, boxes, { semanticMatches = [], thresholds, rules = [], identityEvidence = [], confirmedIntent } = {}, language = 'en') {
  if (typeof query !== 'string' || !query.trim() || query.length > 2000) throw new InputError('A bounded nonempty query is required.');
  if (!Array.isArray(semanticMatches) || semanticMatches.length > 1000) throw new InputError('Invalid semantic candidates.');
  if (thresholds !== undefined && (!thresholds || !Number.isFinite(thresholds.similarity)
    || !Number.isFinite(thresholds.margin) || thresholds.similarity < -1 || thresholds.similarity > 1
    || thresholds.margin < 0 || thresholds.margin > 2)) throw new InputError('Invalid semantic thresholds.');
  validateAnswerRules(rules);
  if (confirmedIntent !== undefined && (typeof confirmedIntent !== 'string' || !confirmedIntent.trim() || confirmedIntent.length > 2000)) throw new InputError('Invalid confirmed query intent.');
  if (!Array.isArray(identityEvidence) || identityEvidence.length > 25) throw new InputError('Invalid item identity evidence.');
  const byId = new Map(boxes.map(box => [box.boxId, box]));
  const verified = new Set();
  for (const proof of identityEvidence) {
    const box = byId.get(proof?.boxId);
    if (!box || proof.query !== query || proof.sessionId !== box.sessionId || proof.confirmedIntent !== confirmedIntent) throw new InputError('Item evidence does not match the query/current session.', 409);
    const source = proof.field === 'label' ? box.label : proof.field === 'summary' ? box.summary
      : proof.field === 'keywords' ? (box.itemKeywords || []).join('\n')
      : proof.field === 'photoNotes' ? (box.photos || []).map(photo => photo.notes || '').join('\n') : null;
    if (typeof source !== 'string' || typeof proof.quote !== 'string' || proof.quote.trim().length < 3
      || proof.quote.length > 500 || !source.includes(proof.quote) || verified.has(box.boxId)) throw new InputError('Item evidence must quote a current inventory field.');
    verified.add(box.boxId);
  }
  const scores = new Map();
  for (const match of semanticMatches) {
    const box = byId.get(match?.boxId);
    if (!box || match.sessionId !== box.sessionId) throw new InputError('Semantic candidates do not match the current inventory sessions.', 409);
    if (!Number.isFinite(match.similarity) || match.similarity < -1 || match.similarity > 1 || scores.has(match.boxId)) throw new InputError('Invalid or duplicate semantic score.');
    scores.set(match.boxId, match.similarity);
  }
  const requiredCodes = [...query.toLowerCase().matchAll(/\b(?:[a-z]+[-_]\d[a-z0-9_-]*|[a-z]*\d[a-z0-9]*|\d+(?:[.,]\d+)?)\b/g)]
    .map(match => normalizeText(match[0]));
  const retainsCodes = box => {
    const contents = ` ${normalizedContents([box.label, box.summary, ...(box.itemKeywords || []), ...(box.photos || []).map(photo => photo.notes || '')].join(' '))} `;
    return labelMatch(query, box.boxId) || labelMatch(query, box.locationId)
      || requiredCodes.every(code => contents.includes(` ${code} `));
  };
  const variants = evidenceQueries(query);
  const candidates = boxes.filter(box => !variants.some(q => denies(q, box.summary)
    || (box.itemKeywords || []).some(keyword => denies(q, keyword))) && retainsCodes(box))
    .map(box => ({ box, similarity: scores.get(box.boxId), evidence: evidence(query, box) }));
  const weight = { identifier: 4, label: 3, keyword: 2, summary: 1 };
  const direct = candidates.filter(item => item.evidence).sort((a, b) => (weight[b.evidence] - weight[a.evidence])
    || (b.similarity ?? -1) - (a.similarity ?? -1) || a.box.boxId.localeCompare(b.box.boxId));
  const dense = candidates.filter(item => item.similarity !== undefined)
    .sort((a, b) => b.similarity - a.similarity || a.box.boxId.localeCompare(b.box.boxId));
  const matches = [...direct, ...dense.filter(item => !direct.some(d => d.box.boxId === item.box.boxId))].slice(0, 25)
    .map(item => ({ ...item.box, evidence: item.evidence, ...(item.similarity !== undefined ? { similarity: item.similarity } : {}) }));
  const finish = (decision, selected, reason, rule, options = []) => {
    const selectedBoxes = selected.map(id => byId.get(id));
    const optionBoxes = options.map(id => byId.get(id)).filter(Boolean);
    const answer = decision === 'answer' ? locationAnswer(selectedBoxes, language)
      : decision === 'clarify' ? (rule?.question?.[language] || clarifyQuestion(optionBoxes, language))
      : noMatchText(query, language);
    return { query, answer, source: 'decision-preview', decision, reason, selectedBoxIds: selected,
      ...(decision === 'clarify' ? { optionBoxIds: optionBoxes.map(box => box.boxId) } : {}),
      ...(rule ? { ruleId: rule.id } : {}), count: matches.length, matches };
  };
  if (!words(query).length) return finish('no_supported_match', [], 'empty_search_terms');
  const activeRules = rules.filter(rule => rule.queries.some(alias => labelMatch(query, alias)));
  if (activeRules.length > 1) return finish('clarify', [], 'conflicting_rules');
  if (activeRules.length) {
    const rule = activeRules[0];
    // A configured destination cannot create evidence or override stale data.
    // Photo-only mentions and low semantic scores cannot authorize a rule.
    const relevant = rule.boxIds.map(id => direct.find(item => item.box.boxId === id));
    if (relevant.some(item => !item)) return finish('clarify', [], 'rule_evidence_missing');
    if (rule.action === 'clarify') return finish('clarify', [], 'item_type_distinction', rule, rule.boxIds);
    if (rule.action === 'prefer') return finish('answer', rule.boxIds, 'confirmed_preferred_destination', rule);
    if (rule.action === 'all') return finish('answer', rule.boxIds, 'confirmed_compatible_destinations', rule);
    const chosen = direct.find(item => rule.boxIds.includes(item.box.boxId));
    return finish('answer', [chosen.box.boxId], 'confirmed_equivalent_destinations', rule);
  }
  if (direct.length) {
    const best = direct[0];
    const peers = direct.filter(item => weight[item.evidence] === weight[best.evidence]);
    if (peers.length === 1 || best.evidence === 'identifier') return finish('answer', [best.box.boxId], 'direct_current_evidence');
    return finish('clarify', [], 'multiple_direct_matches', undefined, peers.map(item => item.box.boxId));
  }
  if (!thresholds || !dense.length || dense[0].similarity < thresholds.similarity) return finish('no_supported_match', [], 'insufficient_semantic_evidence');
  const competitors = [...scores].filter(([id]) => id !== dense[0].box.boxId).map(([, score]) => score);
  if (!competitors.length) return finish('no_supported_match', [], 'missing_semantic_comparison');
  if (dense[0].similarity - Math.max(...competitors) < thresholds.margin) return finish('clarify', [], 'semantic_margin', undefined,
    dense.filter(item => dense[0].similarity - item.similarity < thresholds.margin).slice(0, 5).map(item => item.box.boxId));
  if (verified.has(dense[0].box.boxId)) return finish('answer', [dense[0].box.boxId], 'verified_semantic_evidence');
  // A score/margin alone cannot establish object identity. Only a trusted
  // application verifier may supply evidence; never accept this from public input.
  return finish('no_supported_match', [], 'unverified_item_identity');
}

// Spoken numbers and positions in a short reply to a listed choice.
const numberWords = new Map(Object.entries({ en: 1, ett: 1, one: 1, eins: 1, tva: 2, two: 2, zwei: 2, tre: 3, three: 3, drei: 3,
  fyra: 4, four: 4, vier: 4, fem: 5, five: 5, funf: 5, sex: 6, six: 6, sechs: 6, sju: 7, seven: 7, sieben: 7,
  atta: 8, eight: 8, acht: 8, nio: 9, nine: 9, neun: 9, tio: 10, ten: 10, zehn: 10, tolv: 12, twelve: 12, zwolf: 12 }));
const positionWords = new Map(Object.entries({ forsta: 0, first: 0, erste: 0, ersten: 0, erstes: 0, andra: 1, second: 1, zweite: 1, zweiten: 1,
  tredje: 2, third: 2, dritte: 2, dritten: 2, fjarde: 3, fourth: 3, vierte: 3, vierten: 3, sista: -1, last: -1, letzte: -1, letzten: -1 }));
// Pick one of the boxes a clarifying question offered, from the reply alone.
// Only words that tell the choices apart count; a tie or no such word picks nothing.
export function chooseOption(reply, boxes) {
  if (typeof reply !== 'string' || boxes.length < 2) return null;
  const tokens = normalizedContents(reply).split(' ').filter(Boolean);
  if (tokens.length <= 4) {
    const positions = tokens.filter(token => positionWords.has(token)).map(token => positionWords.get(token));
    // Positions refer to the spoken list: more than four choices are read as three examples.
    if (positions.length === 1) return boxes.slice(0, boxes.length > 4 ? 3 : boxes.length).at(positions[0]) || null;
  }
  const requested = [...new Set(tokens.map(token => numberWords.has(token) ? String(numberWords.get(token)) : token)
    .filter(token => /^\d/.test(token) || !ignored.has(token)))];
  // The label decides first, then keywords, then the summary. Numbers count only in
  // the label and keywords: a summary such as "placerad på hylla 5, plats 1" must not
  // make "fem tum" or "en tum" match the 3-inch box.
  const tiers = [box => [box.label], box => [box.label, ...(box.itemKeywords || [])], box => [box.label, box.summary, ...(box.itemKeywords || [])]];
  for (const [level, tier] of tiers.entries()) {
    const fields = boxes.map(box => normalizedContents(tier(box).join(' ')).split(' ').filter(Boolean));
    const scores = boxes.map(() => 0);
    for (const word of requested.filter(word => level < 2 || !/^\d/.test(word))) {
      const found = fields.map(field => field.some(other => /^\d/.test(word) ? other === word : same(word, other)));
      if (found.some(Boolean) && !found.every(Boolean)) found.forEach((hit, index) => { if (hit) scores[index]++; });
    }
    const best = Math.max(...scores);
    if (best > 0) return scores.filter(score => score === best).length === 1 ? boxes[scores.indexOf(best)] : null;
  }
  return null;
}
