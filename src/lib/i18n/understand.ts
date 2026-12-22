/**
 * Mots anglais → équivalents français, pour que les règles de l'application (écrites sur des
 * mots français) comprennent aussi « Wool coat » ou « an outfit for work ».
 * Les textes reçus ici sont déjà en minuscules et sans accents.
 */
const VOCABULARY: Array<[string, string]> = [
  // Couleurs (les plus longues d'abord)
  ["off[- ]white|ivory", "ecru"], ["cream", "creme"], ["navy( blue)?", "marine"], ["(light|sky|baby) blue", "bleu ciel"],
  ["(dusty|powder|pale) pink|blush", "rose poudre"], ["black", "noir"], ["white", "blanc"], ["brown", "marron"], ["gr[ea]y", "gris"],
  ["charcoal", "anthracite"], ["blue", "bleu"], ["green", "vert"], ["khaki", "kaki"], ["pink", "rose"], ["red", "rouge"],
  ["burgundy", "bordeaux"], ["purple", "violet"], ["yellow", "jaune"], ["gold(en)?", "dore"], ["silver", "argent"],
  // Vêtements
  ["puffer( jacket| coat)?|down jacket", "doudoune"], ["ankle boots?", "bottines"], ["boots?", "bottes"], ["(shoulder|crossbody|cross-body) bag|crossbody", "sac bandouliere"],
  ["backpack", "sac a dos"], ["tote( bag)?", "cabas"], ["clutch( bag)?", "pochette"], ["handbag|bag", "sac"], ["tank top|cami(sole)?", "debardeur"],
  ["sweatshirt|hoodie", "sweat"], ["sweatpants|joggers", "jogging"], ["sweater|jumper|pullover", "pull"], ["cardigan|vest", "gilet"],
  ["tee|tshirt", "t-shirt"], ["shirt|blouse", "chemise"], ["jacket", "veste"], ["coat|overcoat", "manteau"], ["raincoat", "impermeable cire"], ["skirt", "jupe"], ["jumpsuit|playsuit|romper", "combinaison"],
  ["dungarees|overalls", "salopette"], ["dress|gown", "robe"], ["jeans", "jean"], ["trousers|pants|chinos|leggings", "pantalon"], ["shorts", "short"],
  ["sneakers?|trainers?", "baskets"], ["(high )?heels|pumps|stilettos", "escarpins"], ["sandals?", "sandales"], ["flip[- ]flops", "tongs"], ["loafers?", "mocassins"],
  ["ballet flats|flats", "ballerines"], ["shoes?", "chaussures"], ["scarf|scarves|shawl", "foulard"], ["beanie", "bonnet"], ["cap", "casquette"], ["hat", "chapeau"],
  ["sunglasses|glasses", "lunettes"], ["necklace", "collier"], ["pendant", "pendentif"], ["chain", "chaine"], ["earrings?|hoops", "boucle"], ["watch", "montre"],
  ["bangle|cuff", "bracelet"], ["ring", "bague"], ["belt", "ceinture"], ["jewell?ery", "bijou"], ["gloves", "gants"], ["swimsuit|swimwear", "maillot"],
  // Matières
  ["linen", "lin"], ["wool(len)?", "laine"], ["cashmere", "cachemire"], ["velvet", "velours"], ["silk", "soie"], ["leather", "cuir"], ["cotton", "coton"], ["lace", "dentelle"], ["suede", "daim"],
];

const PHRASES: Array<[string, string]> = [
  ["how (do i|can i|should i|to|would you) (wear|style|match|pair)", "comment porter"],
  ["what (should i|can i|do i|to|shall i) (wear|put on)|(don t|do not) know what to wear|(don t|do not) know|no idea", "quoi mettre"],
  ["with (my|the|this|that|these|those|a|an)", "avec mes"],
  ["around (my|the|this|that|these|those|a|an)", "autour de mes"],
  ["today|tonight", "aujourd hui"], ["this morning", "ce matin"], ["tomorrow", "demain"],
  ["a|an|one", "une"], ["two", "deux"], ["three", "trois"], ["four", "quatre"], ["(outfit|look)s?", "tenue"], ["ideas?", "idee"],
  ["work|office|job|business|meeting|interview|professional", "travail"],
  ["evening|party|wedding|ceremony|night out|formal", "soiree"], ["romantic", "romantique"],
  ["relaxed|laid[- ]back|easygoing|everyday", "decontracte"], ["comfortable|comfy|cosy|cozy", "confortable"], ["dressy|dressed up", "habille"],
  ["winter", "hiver"], ["cold", "froid"], ["snow", "neige"], ["summer", "ete"], ["hot", "chaud"], ["beach", "plage"], ["spring", "printemps"], ["autumn|fall", "automne"],
];

const compile = (list: Array<[string, string]>) => list.map(([w, fr]) => [new RegExp(`(^|\\s)(?:${w})(?=\\s|$)`, "g"), fr] as const);
const WORDS = compile(VOCABULARY);
const REQUEST = [...compile(PHRASES), ...WORDS];

/** Texte + équivalents français des mots anglais reconnus (nom d'un vêtement, matière…). */
export function withFrenchWords(text: string): string {
  const found = WORDS.filter(([re]) => {
    re.lastIndex = 0;
    return re.test(text);
  }).map(([, fr]) => fr);
  return found.length ? `${text} ${found.join(" ")}` : text;
}

/** Demande anglaise → mots-clés français compris par le styliste. */
export function requestToFrench(text: string): string {
  return REQUEST.reduce((t, [re, fr]) => t.replace(re, `$1${fr}`), text);
}
