/**
 * Guide photo « pour la cabine d'essayage », par type d'article.
 * Objectif : que la pièce posée sur le mannequin tombe juste (manches dans l'angle des bras,
 * jambes parallèles, chaussures alignées…). Ces conseils ne servent QUE si l'on veut
 * essayer la pièce en cabine : pour le dressing seul, n'importe quelle photo convient.
 */
import type { Zone } from "./placement";

export interface PhotoGuide {
  title: string;
  picto: Picto;
  /** Comment poser et photographier la pièce. */
  photo: string[];
  /** Comment la détourer. */
  cutout: string[];
}

export type Picto = "top" | "outerwear" | "pants" | "shorts" | "skirt" | "dress" | "shoes" | "bag" | "hat" | "glasses" | "necklace" | "belt" | "watch" | "small" | "scarf";

export const GENERAL_TIPS = [
  "Posez la pièce à plat sur un fond uni qui contraste (drap clair pour un vêtement sombre, et inversement).",
  "Photographiez bien d'au-dessus, téléphone parallèle au sol : sinon la pièce paraît déformée.",
  "Lumière du jour douce, sans flash ni ombre marquée. Toute la pièce dans le cadre, avec une petite marge.",
  "Lissez les plis : la cabine pose la photo telle quelle, elle ne repasse pas le tissu.",
];

const SLEEVES = "Dépliez les manches vers le bas, en diagonale, écartées du buste d'environ 10° (pose « Bras le long ») ou 30° (pose « Bras écartés ») : comme les bras du personnage.";

const GUIDES: Record<Zone, PhotoGuide> = {
  top: {
    title: "Hauts (t-shirt, chemise, pull, débardeur)",
    picto: "top",
    photo: ["Face avant visible, col en haut, boutonné ou fermé comme vous le portez.", SLEEVES, "Bas du vêtement droit et bien à plat."],
    cutout: [
      "Détourez tout le vêtement, manches comprises.",
      "Si du fond reste visible entre une manche et le buste, utilisez « Retirer l'intérieur » sur cette zone.",
      "Pour un col ouvert, effacez le fond visible dans l'encolure (gomme ou « Retirer l'intérieur »).",
    ],
  },
  outerwear: {
    title: "Vestes et manteaux",
    picto: "outerwear",
    photo: ["Ouverte ou fermée, comme vous la portez le plus souvent.", SLEEVES, "Col et revers bien formés, épaules à plat."],
    cutout: ["Détourez la veste entière.", "Veste ouverte : retirez le fond visible entre les pans avec « Retirer l'intérieur », pour laisser voir le haut porté dessous."],
  },
  pants: {
    title: "Pantalons et jeans",
    picto: "pants",
    photo: ["Face avant visible, taille en haut bien droite.", "Jambes droites, parallèles et légèrement écartées (un doigt d'écart en bas), comme les jambes du personnage.", "Sans revers ni ourlet replié, sauf si vous le portez ainsi."],
    cutout: ["Détourez le pantalon entier.", "Indispensable : retirez le fond entre les deux jambes avec « Retirer l'intérieur »."],
  },
  shorts: {
    title: "Shorts",
    picto: "shorts",
    photo: ["Face avant visible, taille droite.", "Jambes du short légèrement écartées, bien à plat."],
    cutout: ["Détourez le short et retirez le fond entre les jambes avec « Retirer l'intérieur »."],
  },
  skirt: {
    title: "Jupes",
    picto: "skirt",
    photo: ["Face avant visible, taille en haut, bien droite.", "Étalez la jupe naturellement, sans la tirer sur les côtés."],
    cutout: ["Détourez la jupe entière ; rien de plus à retirer en général."],
  },
  dress: {
    title: "Robes",
    picto: "dress",
    photo: ["À plat, face avant visible, encolure en haut.", "Manches ou bretelles dépliées comme un haut. " + SLEEVES, "Jupe étalée naturellement. Sur un cintre, photographiez de face et effacez le cintre au détourage."],
    cutout: ["Détourez la robe entière ; effacez le cintre s'il y en a un.", "Retirez le fond visible entre une manche et la robe avec « Retirer l'intérieur »."],
  },
  jumpsuit: {
    title: "Combinaisons",
    picto: "dress",
    photo: ["Comme un haut pour le buste, comme un pantalon pour les jambes : manches dépliées en diagonale, jambes parallèles légèrement écartées."],
    cutout: ["Détourez la combinaison et retirez le fond entre les jambes (« Retirer l'intérieur »)."],
  },
  shoes: {
    title: "Chaussures",
    picto: "shoes",
    photo: [
      "Les DEUX chaussures, côte à côte, vues de face (pointes vers vous), bien alignées à la même hauteur.",
      "Écart d'environ un doigt entre elles, comme les pieds du personnage.",
      "Téléphone à hauteur des chaussures, légèrement au-dessus : ni trop de dessus, ni de profil.",
    ],
    cutout: ["Gardez les deux chaussures dans la même photo.", "Retirez le fond entre elles avec « Retirer l'intérieur »."],
  },
  "bag-hand": {
    title: "Sacs à main et pochettes",
    picto: "bag",
    photo: ["Sac posé debout, face avant visible.", "Anse dépliée vers le haut (tenez-la si besoin, puis effacez votre main au détourage)."],
    cutout: ["Détourez le sac avec son anse.", "Retirez le fond À L'INTÉRIEUR de l'anse avec « Retirer l'intérieur »."],
  },
  "bag-shoulder": {
    title: "Sacs à l'épaule (bandoulière, cabas, sac à dos)",
    picto: "bag",
    photo: ["Sac debout, face avant visible.", "Bandoulière ou anses étirées vers le haut, sans les emmêler."],
    cutout: ["Détourez sac et bandoulière ensemble.", "Retirez le fond à l'intérieur des anses (« Retirer l'intérieur »)."],
  },
  hat: {
    title: "Chapeaux, casquettes, bonnets",
    picto: "hat",
    photo: ["Vu de face, à hauteur du chapeau (pas du dessus).", "Casquette : visière vers vous. Chapeau : bord bien horizontal."],
    cutout: ["Détourez le chapeau entier ; la cabine le pose sur la tête, à sa taille."],
  },
  glasses: {
    title: "Lunettes",
    picto: "glasses",
    photo: ["Vues de face, branches dépliées vers l'arrière (on ne doit voir que la monture et les verres).", "Téléphone à hauteur des verres."],
    cutout: ["Détourez la monture.", "Verres transparents : retirez le fond derrière les verres (« Retirer l'intérieur ») pour voir le visage au travers."],
  },
  necklace: {
    title: "Colliers et pendentifs",
    picto: "necklace",
    photo: ["Posé à plat en forme de U ou de V, comme porté, fermoir en haut.", "Fond uni très contrasté : le bijou est fin."],
    cutout: ["Zoomez fortement pour suivre la chaîne.", "Retirez tout le fond à l'intérieur du U (« Retirer l'intérieur »)."],
  },
  scarf: {
    title: "Foulards et écharpes",
    picto: "scarf",
    photo: ["Noué ou plié comme vous le portez, puis posé à plat.", "Pans tombant vers le bas."],
    cutout: ["Détourez le foulard ; retirez le fond dans la boucle du nœud s'il y en a une."],
  },
  earring: {
    title: "Boucles d'oreilles",
    picto: "small",
    photo: ["Une seule boucle suffit (la cabine la place à l'oreille), posée à plat, attache en haut."],
    cutout: ["Zoomez au maximum ; pour une créole, retirez le fond au centre (« Retirer l'intérieur »)."],
  },
  watch: {
    title: "Montres",
    picto: "watch",
    photo: ["Posée à plat, cadran face visible, bracelet étendu verticalement de part et d'autre du cadran."],
    cutout: ["Détourez cadran et bracelet ; la cabine la place au poignet gauche."],
  },
  bracelet: {
    title: "Bracelets",
    picto: "small",
    photo: ["Vu de face (comme sur le poignet), posé debout ou à plat fermé."],
    cutout: ["Retirez le fond au centre du bracelet (« Retirer l'intérieur »)."],
  },
  ring: {
    title: "Bagues",
    picto: "small",
    photo: ["Vue de face, pierre ou motif vers vous. Très petite à l'écran : zoomez ensuite en cabine."],
    cutout: ["Retirez le fond au centre de l'anneau."],
  },
  belt: {
    title: "Ceintures",
    picto: "belt",
    photo: ["Posée bien droite et HORIZONTALE, boucle au centre, comme portée à la taille."],
    cutout: ["Détourez la ceinture ; si elle est fermée en boucle, retirez le fond au centre."],
  },
  other: {
    title: "Autres accessoires",
    picto: "small",
    photo: ["Vu de face, comme il serait porté.", "Fond uni, lumière douce."],
    cutout: ["Détourez au plus près, puis placez-le à la main dans la cabine."],
  },
};

export function guideFor(zone: Zone): PhotoGuide {
  return GUIDES[zone];
}
