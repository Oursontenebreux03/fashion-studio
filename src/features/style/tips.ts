/**
 * Conseils « Comment porter cette pièce ? », déduits de règles de mode
 * et du contenu réel du dressing.
 */
import { COLORS } from "@/lib/colors";
import type { EngineItem } from "../generator/engine";
import { colorName, effectiveSeasons, formality, harmonious, NEUTRALS, SEASON_LABELS } from "../generator/rules";
import { tr } from "@/lib/i18n";

const list = (words: string[]) => (words.length <= 1 ? words.join("") : tr("{0} et {1}", words.slice(0, -1).join(", "), words[words.length - 1]));

export function wearingTips(piece: EngineItem, wardrobe: EngineItem[]): string[] {
  const tips: string[] = [];
  const others = wardrobe.filter((i) => i.id !== piece.id && !i.excluded);
  const ownedColors = [...new Set(others.map((i) => i.primaryColor))];
  const neutrals = ownedColors.filter((c) => NEUTRALS.has(c)).slice(0, 4).map(colorName);

  // Couleur
  if (NEUTRALS.has(piece.primaryColor)) {
    const accents = ownedColors.filter((c) => !NEUTRALS.has(c)).slice(0, 3).map(colorName);
    tips.push(
      tr("Le {0} est une couleur basique : il s'accorde avec tout votre dressing.", colorName(piece.primaryColor)) +
        (accents.length ? tr(" Pour une touche de couleur, essayez-le avec du {0}.", list(accents)) : ""),
    );
  } else {
    const friends = ownedColors.filter((c) => !NEUTRALS.has(c) && c !== piece.primaryColor && harmonious(c, piece.primaryColor)).map(colorName);
    tips.push(
      tr("Mettez le {0} en valeur avec des basiques{1}.", colorName(piece.primaryColor), neutrals.length ? ` (${list(neutrals)})` : "") +
        (friends.length ? tr(" Il s'accorde aussi avec le {0} de votre dressing.", list(friends.slice(0, 2))) : tr(" Évitez d'y associer plusieurs autres couleurs vives.")),
    );
  }

  // Allure
  const f = formality(piece);
  if (f !== null && f >= 3) tips.push(tr("Pièce habillée : escarpins, mocassins ou bottines fines et un sac structuré la complètent."));
  else if (f !== null && f <= 1.5)
    tips.push(tr("Pièce décontractée : jean et baskets lui vont bien. Pour l'élever, ajoutez un blazer ou des mocassins."));
  else tips.push(tr("Pièce polyvalente : selon les chaussures et le sac, elle passe du quotidien au bureau."));

  // Selon le type de pièce
  const byslot: Partial<Record<EngineItem["slot"], string>> = {
    outerwear: tr("Portez-la ouverte sur une base unie : elle reste la pièce forte de la tenue."),
    onepiece: tr("Une ceinture marque la taille ; une veste courte la rend plus quotidienne."),
    bottom: tr("Un haut rentré (ou à demi rentré) allonge la silhouette."),
    top: tr("Rentré dans un bas taille haute pour une allure nette, ou porté libre pour un style plus détendu."),
    shoes: tr("Accordez la couleur des chaussures à celle du sac ou de la ceinture pour une tenue harmonieuse."),
    bag: tr("Le sac peut reprendre une couleur présente ailleurs dans la tenue (chaussures, foulard)."),
    accessory: tr("Un seul accessoire marquant suffit : laissez le reste de la tenue sobre."),
  };
  if (byslot[piece.slot]) tips.push(byslot[piece.slot]!);

  // Saison
  const seasons = effectiveSeasons(piece);
  if (seasons.length && seasons.length < 4) tips.push(tr("À porter de préférence en {0}.", list(seasons.map((s) => tr(SEASON_LABELS[s])))));

  return tips;
}

/** Nom lisible de la couleur, pour les puces « J'ai compris ». */
export function colorLabel(id: string): string {
  return COLORS.find((c) => c.id === id)?.name ?? id;
}
