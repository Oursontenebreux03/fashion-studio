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
        ? "Stockage protégé : le navigateur ne supprimera pas vos données."
        : "Le navigateur a refusé pour l'instant. Installez l'app sur l'écran d'accueil puis réessayez.",
    );
  };

  const saveName = async () => {
    await updateProfile({ firstName: draftName.trim(), onboarded: true });
    setEditing(false);
    toast.show("Prénom enregistré.");
  };

  return (
    <PageTransition>
      <PageHeader eyebrow="Réglages" title="Profil" />

      <div className="space-y-8 px-5">
        {/* Identité */}
        <section>
          <Card className="flex items-center gap-4 p-4">
            <div className="grid size-14 shrink-0 place-items-center rounded-full bg-blush/70 font-display text-2xl text-ink">
              {profile?.firstName?.trim()?.[0]?.toUpperCase() ?? "✦"}
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-display text-2xl leading-tight" data-testid="profile-name">
                {profile?.firstName?.trim() || "Mon dressing"}
              </p>
              <p className="text-xs leading-snug text-muted">
                Dressing n° {profile?.dressingId.slice(0, 8) ?? "…"}
                <br />
                Créé le {profile ? new Date(profile.createdAt).toLocaleDateString("fr-FR") : "…"}
              </p>
            </div>
            <Button
              variant="secondary"
              size="sm"
              aria-label="Modifier le prénom"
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
          <SectionTitle eyebrow="Apparence" title="Thème" />
          <Segmented<ThemePreference>
            label="Thème"
            value={theme}
            onChange={(t) => setTheme(t)}
            options={[
              { value: "system", label: "Auto", icon: <SunMoon /> },
              { value: "light", label: "Clair", icon: <Sun /> },
              { value: "dark", label: "Sombre", icon: <Moon /> },
            ]}
          />
          <p className="mt-2 px-1 text-xs text-muted">« Auto » suit le réglage clair / sombre du téléphone.</p>
        </section>

        {/* Installation */}
        <section>
          <SectionTitle eyebrow="Écran d'accueil" title="Installer l'application" />
          <Card className="p-4">
            {!installer.ready ? (
              <div className="h-16" />
            ) : installer.standalone ? (
              <Row icon={<Smartphone />} title="Application installée" detail="Vous utilisez la version installée sur ce téléphone.">
                <Chip tone="success">Installée</Chip>
              </Row>
            ) : installer.canPrompt ? (
              <Row icon={<Download />} title="Ajouter à l'écran d'accueil" detail="Une icône, en plein écran, utilisable hors connexion.">
                <Button
                  size="sm"
                  onClick={async () => {
                    if (await installer.install()) toast.show("Application installée.");
                  }}
                >
                  Installer
                </Button>
              </Row>
            ) : installer.platform === "ios" ? (
              <div className="space-y-3 text-sm">
                <p className="leading-relaxed text-muted">
                  Sur iPhone, installez l&apos;app <strong className="text-ink">avant</strong> d&apos;ajouter vos
                  vêtements : Safari et l&apos;app installée ne partagent pas leurs données.
                </p>
                <Step n={1}>
                  Touchez <Share className="inline size-4 align-[-3px]" strokeWidth={1.7} /> <b>Partager</b> dans Safari
                </Step>
                <Step n={2}>
                  Choisissez <SquarePlus className="inline size-4 align-[-3px]" strokeWidth={1.7} />{" "}
                  <b>Sur l&apos;écran d&apos;accueil</b>
                </Step>
                <Step n={3}>Ouvrez « Fashion Studio » depuis son icône</Step>
              </div>
            ) : (
              <div className="space-y-3 text-sm">
                <p className="leading-relaxed text-muted">
                  Ouvrez le menu du navigateur (⋮) puis choisissez <b className="text-ink">Installer l&apos;application</b>{" "}
                  ou <b className="text-ink">Ajouter à l&apos;écran d&apos;accueil</b>.
                </p>
              </div>
            )}
          </Card>
        </section>

        {/* Stockage */}
        <section>
          <SectionTitle eyebrow="Sur ce téléphone" title="Données" />
          <Card className="divide-y divide-line">
            <div className="p-4">
              <Row
                icon={<HardDrive />}
                title="Espace utilisé"
                detail={
                  storage?.supported
                    ? `${formatBytes(storage.usage)} sur ${formatBytes(storage.quota)} disponibles`
                    : "Information non fournie par ce navigateur"
                }
              />
            </div>
            <div className="p-4">
              <Row
                icon={<ShieldCheck />}
                title="Stockage protégé"
                detail={
                  storage?.persisted
                    ? "Le navigateur ne supprimera pas vos données automatiquement."
                    : "Demandez au navigateur de conserver vos données durablement."
                }
              >
                {storage?.persisted ? (
                  <Chip tone="success">Actif</Chip>
                ) : (
                  <Button size="sm" variant="secondary" onClick={protect}>
                    Protéger
                  </Button>
                )}
              </Row>
            </div>
            <Link href="/profil/sauvegarde/" className="block p-4" data-testid="link-backup">
              <Row
                icon={<Archive />}
                title="Sauvegarde & restauration"
                detail={
                  lastBackup
                    ? `Dernière sauvegarde le ${new Date(lastBackup.at).toLocaleDateString("fr-FR")}`
                    : "Aucune sauvegarde : pensez à en faire une."
                }
              >
                <ChevronRight className="size-4 text-taupe" />
              </Row>
            </Link>
            <Link href="/style-dna/" className="block p-4">
              <Row icon={<Dna />} title="Mon Style DNA" detail="Couleurs, styles, confort et ce que l'app a appris.">
                <ChevronRight className="size-4 text-taupe" />
              </Row>
            </Link>
            <Link href="/meteo/" className="block p-4">
              <Row icon={<CloudSun />} title="Météo (facultative)" detail="Tenues adaptées à la température et à la pluie.">
                <ChevronRight className="size-4 text-taupe" />
              </Row>
            </Link>
            <Link href="/statistiques/" className="block p-4">
              <Row icon={<ChartPie />} title="Statistiques" detail="Répartition, couleurs, pièces oubliées, coût par utilisation.">
                <ChevronRight className="size-4 text-taupe" />
              </Row>
            </Link>
            <Link href="/dressing/categories/" className="block p-4">
              <Row icon={<Tags />} title="Catégories" detail="Renommer, ajouter, ordonner vos catégories.">
                <ChevronRight className="size-4 text-taupe" />
              </Row>
            </Link>
          </Card>
          <p className="mt-3 px-1 text-xs leading-relaxed text-muted">
            Vos vêtements, photos et tenues sont stockés uniquement sur ce téléphone. Aucun compte, aucun envoi vers
            Internet, aucun partage avec un autre dressing.
          </p>
        </section>

        {/* À propos */}
        <section>
          <SectionTitle eyebrow="À propos" title="Application" />
          <Card className="divide-y divide-line text-sm">
            <InfoLine label="Version" value={APP_VERSION} />
            <InfoLine label="Format des données" value={`v${DB_SCHEMA_VERSION}`} />
            <InfoLine label="Connexion" value={online ? "En ligne" : "Hors ligne — tout reste disponible"} />
          </Card>
        </section>
      </div>

      <BottomSheet open={editing} onClose={() => setEditing(false)} title="Votre prénom">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveName();
          }}
        >
          <input
            aria-label="Prénom"
            value={draftName}
            onChange={(e) => setDraftName(e.target.value)}
            maxLength={40}
            autoFocus
            className="h-12 w-full rounded-2xl border border-linen bg-cream px-4 text-base outline-none focus:border-mocha"
          />
          <div className="mt-5 flex gap-3">
            <Button variant="ghost" className="flex-1" onClick={() => setEditing(false)}>
              Annuler
            </Button>
            <Button type="submit" className="flex-1">
              Enregistrer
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
