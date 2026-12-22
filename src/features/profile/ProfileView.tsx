"use client";

import { useLiveQuery } from "dexie-react-hooks";
import {
  Archive,
  ChartPie,
  ChevronRight,
  CloudSun,
  Dna,
  Download,
  HardDrive,
  Moon,
  Pencil,
  Share,
  ShieldCheck,
  Smartphone,
  SquarePlus,
  Sun,
  SunMoon,
  Tags,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Segmented } from "@/components/ui/Segmented";
import { useTheme } from "@/hooks/useTheme";
import type { ThemePreference } from "@/lib/theme";
import { PageHeader } from "@/components/layout/PageHeader";
import { PageTransition } from "@/components/layout/PageTransition";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { Button } from "@/components/ui/Button";
import { Card, SectionTitle } from "@/components/ui/Card";
import { Chip } from "@/components/ui/Chip";
import { useToast } from "@/components/ui/Toast";
import { useInstallPrompt } from "@/hooks/useInstallPrompt";
import { useOnlineStatus } from "@/hooks/useOnlineStatus";
import { useProfile } from "@/hooks/useProfile";
import { DB_SCHEMA_VERSION, getDB, SettingKeys, updateProfile } from "@/lib/db";
import { getStorageInfo, requestPersistentStorage, type StorageInfo } from "@/lib/storage";
import { formatBytes } from "@/lib/utils";
import { getLanguage, locale, setLanguage, tr, type Language } from "@/lib/i18n";

const APP_VERSION = process.env.NEXT_PUBLIC_APP_VERSION ?? "0.0.0";

export function ProfileView() {
  const profile = useProfile();
  const online = useOnlineStatus();
  const toast = useToast();
  const installer = useInstallPrompt();
  const { theme, setTheme } = useTheme();
  const lastBackup = useLiveQuery(async () => {
    const rec = await getDB().settings.get(SettingKeys.lastBackup);
    return (rec?.value as { at: string } | undefined) ?? null;
  });
  const [storage, setStorage] = useState<StorageInfo | null>(null);
  const [editing, setEditing] = useState(false);
  const [draftName, setDraftName] = useState("");

  const refreshStorage = useCallback(() => {
    getStorageInfo().then(setStorage).catch(() => setStorage(null));
  }, []);
  useEffect(refreshStorage, [refreshStorage]);

  const protect = async () => {
    const ok = await requestPersistentStorage();
    refreshStorage();
    toast.show(
      ok
        ? tr("Stockage protégé : le navigateur ne supprimera pas vos données.")
        : tr("Le navigateur a refusé pour l'instant. Installez l'app sur l'écran d'accueil puis réessayez."),
    );
  };

  const saveName = async () => {
    await updateProfile({ firstName: draftName.trim(), onboarded: true });
    setEditing(false);
    toast.show(tr("Prénom enregistré."));
  };

  return (
    <PageTransition>
      <PageHeader eyebrow={tr("Réglages")} title={tr("Profil")} />

      <div className="space-y-8 px-5">
        {/* Identité */}
        <section>
          <Card className="flex items-center gap-4 p-4">
            <div className="grid size-14 shrink-0 place-items-center rounded-full bg-blush/70 font-display text-2xl text-ink">
              {profile?.firstName?.trim()?.[0]?.toUpperCase() ?? "✦"}
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-display text-2xl leading-tight" data-testid="profile-name">
                {profile?.firstName?.trim() || tr("Mon dressing")}
              </p>
              <p className="text-xs leading-snug text-muted">
                {tr("Dressing n° {0}", profile?.dressingId.slice(0, 8) ?? "…")}
                <br />
                {tr("Créé le {0}", profile ? new Date(profile.createdAt).toLocaleDateString(locale()) : "…")}
              </p>
            </div>
            <Button
              variant="secondary"
              size="sm"
              aria-label={tr("Modifier le prénom")}
              icon={<Pencil className="size-4" strokeWidth={1.6} />}
              onClick={() => {
                setDraftName(profile?.firstName ?? "");
                setEditing(true);
              }}
            />
          </Card>
        </section>

        {/* Apparence */}
        <section>
          <SectionTitle eyebrow={tr("Apparence")} title={tr("Thème")} />
          <Segmented<ThemePreference>
            label={tr("Thème")}
            value={theme}
            onChange={(t) => setTheme(t)}
            options={[
              { value: "system", label: tr("Auto"), icon: <SunMoon /> },
              { value: "light", label: tr("Clair"), icon: <Sun /> },
              { value: "dark", label: tr("Sombre"), icon: <Moon /> },
            ]}
          />
          <p className="mt-2 px-1 text-xs text-muted">{tr("« Auto » suit le réglage clair / sombre du téléphone.")}</p>
        </section>

        {/* Langue */}
        <section>
          <SectionTitle eyebrow={tr("Affichage")} title={tr("Langue")} />
          <Segmented<Language>
            label={tr("Langue")}
            value={getLanguage()}
            onChange={setLanguage}
            options={[
              { value: "fr", label: "Français" },
              { value: "en", label: "English" },
            ]}
          />
          <p className="mt-2 px-1 text-xs text-muted">{tr("Les noms et notes que vous avez saisis ne sont pas traduits.")}</p>
        </section>

        {/* Installation */}
        <section>
          <SectionTitle eyebrow={tr("Écran d'accueil")} title={tr("Installer l'application")} />
          <Card className="p-4">
            {!installer.ready ? (
              <div className="h-16" />
            ) : installer.standalone ? (
              <Row icon={<Smartphone />} title={tr("Application installée")} detail={tr("Vous utilisez la version installée sur ce téléphone.")}>
                <Chip tone="success">{tr("Installée")}</Chip>
              </Row>
            ) : installer.canPrompt ? (
              <Row icon={<Download />} title={tr("Ajouter à l'écran d'accueil")} detail={tr("Une icône, en plein écran, utilisable hors connexion.")}>
                <Button
                  size="sm"
                  onClick={async () => {
                    if (await installer.install()) toast.show(tr("Application installée."));
                  }}
                >
                  {tr("Installer")}
                </Button>
              </Row>
            ) : installer.platform === "ios" ? (
              <div className="space-y-3 text-sm">
                <p className="leading-relaxed text-muted">
                  {tr("Sur iPhone, installez l'app")}{" "}<strong className="text-ink">{tr("avant")}</strong>{" "}{tr("d'ajouter vos vêtements : Safari et l'app installée ne partagent pas leurs données.")}
                </p>
                <Step n={1}>
                  {tr("Touchez")}{" "}<Share className="inline size-4 align-[-3px]" strokeWidth={1.7} /> <b>{tr("Partager")}</b>{" "}{tr("dans Safari")}
                </Step>
                <Step n={2}>
                  {tr("Choisissez")}{" "}<SquarePlus className="inline size-4 align-[-3px]" strokeWidth={1.7} />{" "}
                  <b>{tr("Sur l'écran d'accueil")}</b>
                </Step>
                <Step n={3}>{tr("Ouvrez « Fashion Studio » depuis son icône")}</Step>
              </div>
            ) : (
              <div className="space-y-3 text-sm">
                <p className="leading-relaxed text-muted">
                  {tr("Ouvrez le menu du navigateur (⋮) puis choisissez")}{" "}<b className="text-ink">{tr("Installer l'application")}</b>{" "}{tr("ou")}{" "}<b className="text-ink">{tr("Ajouter à l'écran d'accueil")}</b>.
                </p>
              </div>
            )}
          </Card>
        </section>

        {/* Stockage */}
        <section>
          <SectionTitle eyebrow={tr("Sur ce téléphone")} title={tr("Données")} />
          <Card className="divide-y divide-line">
            <div className="p-4">
              <Row
                icon={<HardDrive />}
                title={tr("Espace utilisé")}
                detail={
                  storage?.supported
                    ? tr("{0} sur {1} disponibles", formatBytes(storage.usage), formatBytes(storage.quota))
                    : tr("Information non fournie par ce navigateur")
                }
              />
            </div>
            <div className="p-4">
              <Row
                icon={<ShieldCheck />}
                title={tr("Stockage protégé")}
                detail={
                  storage?.persisted
                    ? tr("Le navigateur ne supprimera pas vos données automatiquement.")
                    : tr("Demandez au navigateur de conserver vos données durablement.")
                }
              >
                {storage?.persisted ? (
                  <Chip tone="success">{tr("Actif")}</Chip>
                ) : (
                  <Button size="sm" variant="secondary" onClick={protect}>
                    {tr("Protéger")}
                  </Button>
                )}
              </Row>
            </div>
            <Link href="/profil/sauvegarde/" className="block p-4" data-testid="link-backup">
              <Row
                icon={<Archive />}
                title={tr("Sauvegarde & restauration")}
                detail={
                  lastBackup
                    ? tr("Dernière sauvegarde le {0}", new Date(lastBackup.at).toLocaleDateString(locale()))
                    : tr("Aucune sauvegarde : pensez à en faire une.")
                }
              >
                <ChevronRight className="size-4 text-taupe" />
              </Row>
            </Link>
            <Link href="/style-dna/" className="block p-4">
              <Row icon={<Dna />} title={tr("Mon Style DNA")} detail={tr("Couleurs, styles, confort et ce que l'app a appris.")}>
                <ChevronRight className="size-4 text-taupe" />
              </Row>
            </Link>
            <Link href="/meteo/" className="block p-4">
              <Row icon={<CloudSun />} title={tr("Météo (facultative)")} detail={tr("Tenues adaptées à la température et à la pluie.")}>
                <ChevronRight className="size-4 text-taupe" />
              </Row>
            </Link>
            <Link href="/statistiques/" className="block p-4">
              <Row icon={<ChartPie />} title={tr("Statistiques")} detail={tr("Répartition, couleurs, pièces oubliées, coût par utilisation.")}>
                <ChevronRight className="size-4 text-taupe" />
              </Row>
            </Link>
            <Link href="/dressing/categories/" className="block p-4">
              <Row icon={<Tags />} title={tr("Catégories")} detail={tr("Renommer, ajouter, ordonner vos catégories.")}>
                <ChevronRight className="size-4 text-taupe" />
              </Row>
            </Link>
          </Card>
          <p className="mt-3 px-1 text-xs leading-relaxed text-muted">
            {tr("Vos vêtements, photos et tenues sont stockés uniquement sur ce téléphone. Aucun compte, aucun envoi vers Internet, aucun partage avec un autre dressing.")}
          </p>
        </section>

        {/* À propos */}
        <section>
          <SectionTitle eyebrow={tr("À propos")} title={tr("Application")} />
          <Card className="divide-y divide-line text-sm">
            <InfoLine label={tr("Version")} value={APP_VERSION} />
            <InfoLine label={tr("Format des données")} value={`v${DB_SCHEMA_VERSION}`} />
            <InfoLine label={tr("Connexion")} value={online ? tr("En ligne") : tr("Hors ligne — tout reste disponible")} />
          </Card>
        </section>
      </div>

      <BottomSheet open={editing} onClose={() => setEditing(false)} title={tr("Votre prénom")}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveName();
          }}
        >
          <input
            aria-label={tr("Prénom")}
            value={draftName}
            onChange={(e) => setDraftName(e.target.value)}
            maxLength={40}
            autoFocus
            className="h-12 w-full rounded-2xl border border-linen bg-cream px-4 text-base outline-none focus:border-mocha"
          />
          <div className="mt-5 flex gap-3">
            <Button variant="ghost" className="flex-1" onClick={() => setEditing(false)}>
              {tr("Annuler")}
            </Button>
            <Button type="submit" className="flex-1">
              {tr("Enregistrer")}
            </Button>
          </div>
        </form>
      </BottomSheet>
    </PageTransition>
  );
}

function Row({ icon, title, detail, children }: { icon: ReactNode; title: string; detail: string; children?: ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      <div className="grid size-10 shrink-0 place-items-center rounded-full bg-sand/70 text-mocha [&>svg]:size-[18px] [&>svg]:stroke-[1.6]">
        {icon}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">{title}</p>
        <p className="text-xs leading-snug text-muted">{detail}</p>
      </div>
      {children}
    </div>
  );
}

function Step({ n, children }: { n: number; children: ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      <span className="grid size-6 shrink-0 place-items-center rounded-full bg-ink text-[11px] font-semibold text-ivory">{n}</span>
      <span>{children}</span>
    </div>
  );
}

function InfoLine({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-4 px-4 py-3">
      <span className="text-muted">{label}</span>
      <span className="text-right font-medium">{value}</span>
    </div>
  );
}
