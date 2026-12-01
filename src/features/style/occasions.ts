/**
 * Occasions comprises par le styliste. Chaque occasion est un ensemble de
 * règles explicites appliquées par le générateur (aucune IA).
 */
export interface OccasionProfile {
  id: string;
  label: string;
  /** Formalité visée (0 = sport … 4 = soirée). */
  formality?: [number, number];
  preferStyles?: string[];
  avoidStyles?: string[];
  /** Mots recherchés dans le type (sous-catégorie) des pièces. */
  preferTypes?: string[];
  avoidTypes?: string[];
  /** "soft" : couleurs discrètes ; "bold" : une couleur affirmée bienvenue. */
  colorMood?: "soft" | "bold";
  /** Préférence pour les robes / combinaisons (0 → 1). */
  onepieceBias?: number;
  /** Explication affichée quand l'occasion a guidé le choix. */
  reason: string;
}

export const OCCASIONS: Record<string, OccasionProfile> = {
  date: {
    id: "date",
    label: "Rendez-vous",
    formality: [2, 3.5],
    preferStyles: ["Romantique", "Chic", "Élégant"],
    avoidStyles: ["Sport"],
    colorMood: "bold",
    onepieceBias: 0.45,
    reason: "Allure soignée et féminine pour un rendez-vous",
  },
  "chic-comfort": {
    id: "chic-comfort",
    label: "Chic & confortable",
    formality: [2, 3],
    preferStyles: ["Chic", "Classique", "Minimaliste"],
    avoidStyles: ["Sport", "Soirée"],
    preferTypes: ["basket", "ballerine", "mocassin", "bottine", "pull", "gilet", "maille", "pantalon", "jean"],
    avoidTypes: ["escarpin", "talon"],
    colorMood: "soft",
    reason: "Chic sans contrainte : matières douces et chaussures plates",
  },
  work: {
    id: "work",
    label: "Travail",
    formality: [2.5, 3.5],
    preferStyles: ["Travail", "Classique", "Chic", "Minimaliste"],
    avoidStyles: ["Sport", "Soirée", "Streetwear"],
    preferTypes: ["chemise", "blazer", "pantalon", "mocassin", "bottine", "escarpin"],
    avoidTypes: ["short", "debardeur", "tong", "jogging"],
    colorMood: "soft",
    reason: "Tenue professionnelle, sobre et structurée",
  },
  casual: {
    id: "casual",
    label: "Décontracté",
    formality: [0.5, 2],
    preferStyles: ["Décontracté", "Streetwear", "Bohème", "Minimaliste"],
    avoidStyles: ["Soirée", "Élégant"],
    preferTypes: ["t-shirt", "jean", "basket", "sweat", "pull"],
    avoidTypes: ["escarpin", "pochette"],
    reason: "Look décontracté et facile à vivre",
  },
  evening: {
    id: "evening",
    label: "Soirée élégante",
    formality: [3, 4],
    preferStyles: ["Soirée", "Élégant", "Chic"],
    avoidStyles: ["Sport", "Décontracté", "Streetwear"],
    preferTypes: ["robe", "escarpin", "pochette", "combinaison", "bijou"],
    avoidTypes: ["basket", "jogging", "sac a dos", "t-shirt"],
    colorMood: "bold",
    onepieceBias: 0.6,
    reason: "Tenue habillée pour une soirée élégante",
  },
  today: {
    id: "today",
    label: "Aujourd'hui",
    reason: "Adaptée à la saison et à vos goûts",
  },
};
