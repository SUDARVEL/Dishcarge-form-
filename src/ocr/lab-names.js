// Names that laboratories print, and where each one goes in the blood table. [pattern, table row, place in the row]
// The first pattern that fits wins, so narrow names stand before wide ones. null: known, but not used.
const P = s => new RegExp(`^(?:serum |s\\. ?|sr\\.? ?|plasma |blood |total serum )?(?:${s})(?![a-z0-9])`, 'i');
const T = (row, ...parts) => parts.map((p, i) => [P(p), row, i, parts.length]);

export const BLOOD = [
  [P('glycosylated (?:ha?emoglobin|hb)|glycated ha?emoglobin|hb ?a[1il] ?c|a[1il]c'), 'HBA1C', 0, 1],
  [P('hbs ?ag|hb ?[sefd]\\b|mean plasma glucose|estimated average|average (?:blood )?glucose|e\\.?gfr|egfr|(?:bun|urea)[ /]*creatinine ratio|a ?[/:] ?g ratio|albumin ?[/:] ?globulin ratio|mpv|mean platelet|pdw|pct\\b|p-?lcr|urine|urinary|spot|ratio|free t[34]|ft[34]|absolute|abs\\.?|control|mean normal|mnpt|non[- ]?hdl|nrbc|immature'), null],
  [P('rdw(?:[- ]?(?:cv|sd))?|red cell distribution'), 'RDW', 0, 1],
  ...T('MCV / MCH / MCHC', 'm\\.?c\\.?v\\.?|mean corpuscular volume|mean cell volume', 'm\\.?c\\.?h\\.?|mean (?:corpuscular|cell) ha?emoglobin(?! conc)', 'm\\.?c\\.?h\\.?c\\.?|mean (?:corpuscular|cell) ha?emoglobin conc[a-z]*'),
  ...T('HB/PCV', 'ha?emoglobin(?: \\(?hb\\)?)?|hb(?: ?%)?|hgb', 'pcv|p\\.c\\.v\\.?|packed cell volume|ha?ematocrit|hct'),
  [P('rbc(?: count)?|red blood cells?(?: count)?|(?:total )?rbc count|erythrocytes?(?: count)?'), 'RBC', 0, 1],
  [P('wbc(?: count)?|tlc|tc|total (?:wbc|leu[ck]ocyte|white (?:blood )?cell|count)|white blood cells?(?: count)?|leu[ck]ocytes?(?: count)?'), 'WBC', 0, 1],
  [P('platelets?(?: count)?|plt(?: count)?'), 'PLATELETS', 0, 1],
  [P('(?:segmented )?neutrophils?|polymorphs?|polys'), 'NEUTROPHIL', 0, 1],
  [P('lymphocytes?|lymphs'), 'LYMPHOCYTE', 0, 1],
  ...T('EOSINOPHIL / BASOPHIL', 'eosinophils?', 'basophils?'),
  [P('monocytes?'), 'MONOCYTE', 0, 1],
  ...T('PT / INR', 'pt(?!t)|prothrombin time(?: \\(?pt\\)?)?(?: ?[-(]? ?(?:test|patient)\\)?)?', 'inr|international normali[sz]ed ratio'),
  [P('a\\.?ptt|activated partial|ptt'), 'APTT', 0, 1],
  ...T('RBS / FBS', 'rbs|random (?:blood )?(?:sugar|glucose)|(?:sugar|glucose) ?[-,(]* ?(?:random|r\\b)\\)?', 'fbs|fasting (?:blood |plasma )?(?:sugar|glucose)|(?:sugar|glucose) ?[-,(]* ?(?:fasting|f\\b)\\)?'),
  ...T('UREA / BUN', 'urea(?! nitrogen)', 'bun|(?:blood )?urea nitrogen(?: \\(?bun\\)?)?'),
  [P('creatinine'), 'CREATININE', 0, 1],
  ...T('SODIUM / POTASSIUM', 'sodium(?: ?\\(?na\\+?\\)?)?|na\\+?', 'potassium(?: ?\\(?k\\+?\\)?)?|k\\+?'),
  ...T('CHLORIDE / BICARBONATE', 'chlorides?(?: ?\\(?cl-?\\)?)?|cl-?', 'bicarbonate(?: ?\\(?hco3-?\\)?)?|hco3-?'),
  ...T('CALCIUM / PHOSPHOROUS / MAGNESIUM', '(?:total )?calcium(?! ?[-,(]* ?ioni)', 'phosphor[uo]u?s|phosphate(?!ase)', 'magnesium'),
  [P('uric acid'), 'URIC ACID', 0, 1],
  [P('bilirubin ?[-,(]* ?(?:indirect|unconjugated)\\)?|(?:indirect|unconjugated) bilirubin'), null],
  ...T('BILIRUBIN TOTAL / DIRECT', 'bilirubin ?[-,(]* ?total\\)?|total bilirubin|t\\.? ?bil(?:irubin)?', 'bilirubin ?[-,(]* ?(?:direct|conjugated)\\)?|(?:direct|conjugated) bilirubin|d\\.? ?bil(?:irubin)?'),
  ...T('AST / ALT', 'ast(?: ?[/(] ?sgot\\)?)?|sgot(?: ?[/(] ?ast\\)?)?|aspartate', 'alt(?: ?[/(] ?sgpt\\)?)?|sgpt(?: ?[/(] ?alt\\)?)?|alanine'),
  ...T('ALP / GGT', 'alp|alkaline phosphatase', 'ggt|gamma|g\\.?g\\.?t\\.?p?'),
  [P('(?:total )?proteins?(?: ?[-,(]* ?total\\)?)?'), 'TOTAL PROTEIN', 0, 1],
  ...T('ALBUMIN / GLOBULIN', 'albumin', 'globulin'),
  ...T('T3 / T4 / TSH', '(?:total )?t3|triiodothyronine', '(?:total )?t4|thyroxine', 'tsh|thyroid stimulating'),
  ...T('CHOLESTEROL / LDL / VLDL', '(?:total )?cholesterol(?! ?[-,(]* ?(?:hdl|ldl|vldl))(?: ?[-,(]* ?total\\)?)?', 'ldl(?:[- ]?c)?(?: cholesterol)?|cholesterol ?[-,(]* ?ldl\\)?', 'vldl(?:[- ]?c)?(?: cholesterol)?|cholesterol ?[-,(]* ?vldl\\)?'),
  ...T('HDL / TGL', 'hdl(?:[- ]?c)?(?: cholesterol)?|cholesterol ?[-,(]* ?hdl\\)?', 'triglycerides?|tgl?'),
];
export const URINE = [
  [P('bile salts?'), 'BILE SALT'], [P('bile pigments?|bilirubin'), 'BILE PIGMENT'],
  [P('proteins?|albumin'), 'PROTEIN'], [P('glucose|sugar'), 'GLUCOSE'], [P('ketones?(?: bod(?:y|ies))?|acetone'), 'KETONE'],
  [P('rbcs?|red (?:blood )?cells?|erythrocytes?'), 'RBC'], [P('wbcs?|pus cells?|leu[ck]ocytes?|white blood cells?'), 'WBC'], [P('epi(?:thelial)?\\.?(?: cells?)?'), 'EPI'],
  [P('casts?|crystals?'), 'CAST/CRYSTAL'], [P('sp(?:ecific|\\.)? ?gravity'), 'SP. GRAVITY / PH', 0, 2], [P('ph|reaction'), 'SP. GRAVITY / PH', 1, 2],
];
/** Printed tests that have no row in the table. They go to "Other investigations" as a line of text. */
export const OTHER = [
  ['ESR', 'esr|erythrocyte sedimentation'], ['CRP', '(?:hs[- ]?)?crp|c[- ]reactive protein'], ['PROCALCITONIN', 'procalcitonin|pct'], ['LDH', 'ldh|lactate dehydrogenase'], ['CPK', 'cpk|ck\\b|creatine (?:phospho)?kinase'],
  ['TROPONIN', 'trop(?:onin)?(?:[- ]?[it])?'], ['D-DIMER', 'd[- ]?dimer'], ['FERRITIN', 'ferritin'], ['AMYLASE', 'amylase'], ['LIPASE', 'lipase'], ['AMMONIA', 'ammonia'], ['VITAMIN B12', 'vit(?:amin)?\\.? ?b ?12'], ['VITAMIN D', 'vit(?:amin)?\\.? ?d|25[- ]?(?:oh|hydroxy)'],
  ['DENGUE NS1', 'dengue ns ?1|ns1 ?ag'], ['DENGUE IGM', 'dengue ig ?m'], ['DENGUE IGG', 'dengue ig ?g'], ['HIV', 'hiv|anti[- ]?hiv'], ['HBSAG', 'hbs ?ag'], ['HCV', '(?:anti[- ]?)?hcv'], ['VDRL', 'vdrl|rpr'], ['MALARIA', 'malaria|mp smear|mp card'], ['WIDAL', 'widal'], ['LEPTOSPIRA', 'leptospira'], ['SCRUB TYPHUS', 'scrub typhus'],
].map(([name, p]) => [P(p), name]);
