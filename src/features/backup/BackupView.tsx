"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { Archive, ArchiveRestore, Download, History, ShieldAlert, ShieldCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { SubHeader } from "@/components/layout/SubHeader";
import { Button } from "@/components/ui/Button";
import { Card, SectionTitle } from "@/components/ui/Card";
import { ConfirmSheet } from "@/components/ui/ConfirmSheet";
import { useToast } from "@/components/ui/Toast";
import { createBackup, saveBackupFile, type BackupFile } from "@/lib/backup/export";
import { applyRestore, BackupError, readBackup, type RestorePlan } from "@/lib/backup/import";
import { applyMerge } from "@/lib/backup/merge";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { getSafetySnapshot } from "@/lib/backup/safety";
import { getDB, setSetting, SettingKeys } from "@/lib/db";
import { formatBytes } from "@/lib/utils";
import { locale, tr } from "@/lib/i18n";

interface LastBackup {
  at: string;
  size: number;
  items: number;
  filename: string;
}

const fmtDateTime = (iso: string) =>
  new Date(iso).toLocaleString(locale(), { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });

/** Sauvegarder / restaurer le dressing (fichier ZIP), entièrement hors ligne. */
export function BackupView() {
  const router = useRouter();
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);

  const info = useLiveQuery(async () => {
    const db = getDB();
    const [items, images, last] = await Promise.all([db.items.count(), db.images.count(), db.settings.get(SettingKeys.lastBackup)]);
    const lastBackup = last?.value as LastBackup | undefined;
    // Sauvegarde jugée ancienne au-delà de 14 jours.
    const stale = !lastBackup || Date.now() - new Date(lastBackup.at).getTime() > 14 * 86_400_000;
    return { items, images, last: lastBackup, stale };
  });
  const safety = useLiveQuery(() => getSafetySnapshot().then((s) => (s ? { createdAt: s.createdAt, items: s.items } : null)));

  const [preparing, setPreparing] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [ready, setReady] = useState<BackupFile | null>(null);
  const [plan, setPlan] = useState<RestorePlan | null>(null);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [undoOpen, setUndoOpen] = useState(false);

  const prepare = async () => {
    setError(null);
    setPreparing(true);
    try {
      setReady(await createBackup((done, total) => setProgress({ done, total })));
    } catch (e) {
      console.error(e);
      setError(tr("La sauvegarde n'a pas pu être créée. Vérifiez l'espace libre du téléphone."));
    } finally {
      setPreparing(false);
      setProgress(null);
    }
  };

  // Second toucher : iPhone exige un geste direct pour ouvrir la feuille de partage.
  const saveFile = async () => {
    if (!ready) return;
    const outcome = await saveBackupFile(ready);
    if (outcome === "cancelled") return;
    const last: LastBackup = { at: ready.manifest.createdAt, size: ready.size, items: ready.manifest.counts.items, filename: ready.filename };
    await setSetting(SettingKeys.lastBackup, last);
    toast.show(outcome === "shared" ? tr("Sauvegarde partagée.") : tr("Sauvegarde téléchargée."));
    setReady(null);
  };

  const pickRestore = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setReading(true);
    try {
      setPlan(await readBackup(file));
    } catch (e) {
      setError(e instanceof BackupError ? e.message : tr("Ce fichier n'a pas pu être lu."));
    } finally {
      setReading(false);
    }
  };

  const restore = async (mode: "replace" | "merge") => {
    if (!plan) return;
    setRestoring(true);
    try {
      if (mode === "merge") {
        const r = await applyMerge(plan);
        toast.show(tr("Fusion terminée : {0} ajout{1}, {2} mise{3} à jour, {4} doublon{5} évité{6}.", r.added, r.added > 1 ? "s" : "", r.updated, r.updated > 1 ? "s" : "", r.duplicates, r.duplicates > 1 ? "s" : "", r.duplicates > 1 ? "s" : ""), { persistent: true });
      } else {
        await applyRestore(plan);
        toast.show(tr("Dressing restauré."));
      }
      setPlan(null);
      router.push("/dressing/");
    } catch (e) {
      console.error(e);
      setPlan(null);
      setError(tr("La restauration a échoué. Vos données actuelles n'ont pas été modifiées."));
    } finally {
      setRestoring(false);
    }
  };

  const undoRestore = async () => {
    const snap = await getSafetySnapshot();
    if (!snap) return;
    try {
      await applyRestore(await readBackup(snap.blob));
      setUndoOpen(false);
      toast.show(tr("Données d'avant la restauration rétablies."));
    } catch {
      setUndoOpen(false);
      setError(tr("Impossible de rétablir la copie de sécurité."));
    }
  };

  const stale = info?.stale ?? true;

  return (
    <>
      <SubHeader backHref="/profil/" backLabel={tr("Profil")} title={tr("Sauvegarde")} />
      <main className="page-in mx-auto max-w-lg space-y-8 px-5 pt-5 pb-[calc(var(--nav-height)+var(--safe-bottom)+32px)]">
        {/* État */}
        <Card className="flex items-start gap-4 p-4">
          <div className={`grid size-11 shrink-0 place-items-center rounded-full ${stale ? "bg-blush/70 text-ink" : "bg-success/15 text-success"}`}>
            {stale ? <ShieldAlert className="size-5" strokeWidth={1.6} /> : <ShieldCheck className="size-5" strokeWidth={1.6} />}
          </div>
          <div className="min-w-0 text-sm">
            <p className="font-medium" data-testid="last-backup">
              {info?.last ? tr("Dernière sauvegarde : {0}", fmtDateTime(info.last.at)) : tr("Aucune sauvegarde pour l'instant")}
            </p>
            <p className="mt-0.5 text-muted">
              {info?.last
                ? tr("{0} · {1} vêtement{2}", formatBytes(info.last.size), info.last.items, info.last.items > 1 ? "s" : "")
                : tr("Sauvegardez régulièrement : c'est la seule copie de votre dressing en dehors de ce téléphone.")}
            </p>
            {info && (
              <p className="mt-2 text-xs text-muted">
                {tr("Actuellement : {0} vêtement{1}, {2} photo{3}.", info.items, info.items > 1 ? "s" : "", info.images, info.images > 1 ? "s" : "")}
              </p>
            )}
          </div>
        </Card>

        {error && (
          <p className="rounded-2xl bg-danger/10 px-4 py-3 text-sm text-danger" role="alert">
            {error}
          </p>
        )}

        {/* Sauvegarder */}
        <section>
          <SectionTitle eyebrow={tr("Exporter")} title={tr("Sauvegarder")} />
          <p className="mb-4 text-sm leading-relaxed text-muted">
            {tr("Crée un fichier ZIP contenant tout votre dressing : vêtements, photos originales et détourées, catégories, tenues, calendrier, préférences. Fonctionne sans connexion.")}
          </p>
          {ready ? (
            <Card className="p-4">
              <p className="text-sm font-medium">{tr("Sauvegarde prête")}</p>
              <p className="mt-0.5 truncate text-xs text-muted" data-testid="backup-ready">
                {ready.filename} · {formatBytes(ready.size)}
              </p>
              <Button className="mt-4 w-full" onClick={saveFile} icon={<Download className="size-4" />}>
                {tr("Enregistrer le fichier")}
              </Button>
              <p className="mt-2 text-center text-xs text-muted">{tr("Choisissez « Enregistrer dans Fichiers », Drive, AirDrop…")}</p>
            </Card>
          ) : (
            <Button className="w-full" onClick={prepare} disabled={preparing} icon={<Archive className="size-4" />}>
              {preparing ? (progress && progress.total ? tr("Préparation… photos {0}/{1}", progress.done, progress.total) : tr("Préparation…")) : tr("Sauvegarder mon dressing")}
            </Button>
          )}
        </section>

        {/* Restaurer */}
        <section>
          <SectionTitle eyebrow={tr("Importer")} title={tr("Restaurer")} />
          <p className="mb-4 text-sm leading-relaxed text-muted">
            {tr("Remplace le dressing de ce téléphone par celui d'une sauvegarde. Le fichier est vérifié avant toute modification, et une copie de sécurité des données actuelles est faite automatiquement.")}
          </p>
          <input
            ref={fileRef}
            type="file"
            accept=".zip,application/zip,application/x-zip-compressed"
            className="hidden"
            data-testid="input-restore"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              pickRestore(f);
            }}
          />
          <Button variant="secondary" className="w-full" onClick={() => fileRef.current?.click()} disabled={reading} icon={<ArchiveRestore className="size-4" />}>
            {reading ? tr("Vérification du fichier…") : tr("Restaurer mon dressing")}
          </Button>
          {safety && (
            <button type="button" onClick={() => setUndoOpen(true)} className="mt-3 flex w-full items-center justify-center gap-1.5 text-xs font-medium text-mocha">
              <History className="size-3.5" />
              {tr("Revenir à l'état d'avant la dernière restauration")}
            </button>
          )}
        </section>

        {/* Transfert */}
        <section>
          <SectionTitle eyebrow={tr("Nouveau téléphone")} title={tr("Transférer")} />
          <Card className="divide-y divide-line text-sm">
            <Step n={1} title={tr("Sur l'ancien téléphone")}>{tr("Touchez « Sauvegarder mon dressing », puis enregistrez le fichier.")}</Step>
            <Step n={2} title={tr("Envoyez le fichier vers le nouveau téléphone")}>
              {tr("AirDrop ou Partage à proximité, Google Drive / iCloud Drive, e-mail, câble USB ou carte SD. Le fichier fonctionne entre iPhone et Android.")}
            </Step>
            <Step n={3} title={tr("Sur le nouveau téléphone")}>
              {tr("Installez l'application (Profil → Installer), puis ouvrez ici « Restaurer mon dressing » et choisissez le fichier.")}
            </Step>
          </Card>
          <p className="mt-3 text-xs leading-relaxed text-muted">
            {tr("Conservez une sauvegarde récente hors du téléphone : en cas de perte, de casse ou de réinitialisation, c'est elle qui permet de tout retrouver.")}
          </p>
        </section>
      </main>

      <BottomSheet open={plan !== null} onClose={() => !restoring && setPlan(null)} title={tr("Restaurer cette sauvegarde ?")}>
        {plan && (
          <div className="space-y-3 text-sm leading-relaxed text-muted" data-testid="restore-summary">
            <p>
              {tr("Sauvegarde du")}{" "}<b className="text-ink">{fmtDateTime(plan.manifest.createdAt)}</b>
              {plan.manifest.ownerName ? tr(" (dressing de {0})", plan.manifest.ownerName) : ""}{tr(" :")}{" "}
              <b className="text-ink">
                {tr("{0} vêtement{1}", plan.manifest.counts.items, plan.manifest.counts.items > 1 ? "s" : "")}
              </b>
              {tr(", {0} photos, {1} tenues.", plan.manifest.counts.images, plan.manifest.counts.outfits)}
            </p>
            {plan.otherDressing && (
              <p className="rounded-xl bg-blush/50 px-3 py-2 text-ink">{tr("Attention : cette sauvegarde provient d'un autre dressing.")}</p>
            )}
            {plan.warnings.map((w) => (
              <p key={w} className="text-xs">
                {w}
              </p>
            ))}
            <p className="text-xs">{tr("Le fichier a été vérifié. Une copie de sécurité de ce téléphone est faite juste avant.")}</p>
          </div>
        )}
        {plan && (
          <div className="mt-5 space-y-2">
            {plan.currentItems > 0 && (
              <Button className="w-full" disabled={restoring} onClick={() => restore("merge")}>
                {tr("Fusionner avec mon dressing")}
              </Button>
            )}
            <Button variant={plan.currentItems > 0 ? "secondary" : "primary"} className="w-full" disabled={restoring} onClick={() => restore("replace")}>
              {plan.currentItems > 0 ? tr("Tout remplacer ({0} vêtement{1} actuel{2})", plan.currentItems, plan.currentItems > 1 ? "s" : "", plan.currentItems > 1 ? "s" : "") : tr("Restaurer")}
            </Button>
            {plan.currentItems > 0 && (
              <p className="text-center text-[11px] leading-relaxed text-muted">
                {tr("Fusionner ajoute ce qui manque, garde la version la plus récente de chaque élément et évite les doublons.")}
              </p>
            )}
            <Button variant="ghost" className="w-full" disabled={restoring} onClick={() => setPlan(null)}>
              {tr("Annuler")}
            </Button>
          </div>
        )}
      </BottomSheet>

      <ConfirmSheet
        open={undoOpen}
        title={tr("Revenir en arrière ?")}
        confirmLabel={tr("Rétablir")}
        onCancel={() => setUndoOpen(false)}
        onConfirm={undoRestore}
      >
        {safety && (
          <>
            {tr("Les données présentes avant la restauration du {0} ({1} vêtement{2}) remplaceront le contenu actuel.", fmtDateTime(safety.createdAt), safety.items, safety.items > 1 ? "s" : "")}
          </>
        )}
      </ConfirmSheet>
    </>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-3 px-4 py-3.5">
      <span className="grid size-6 shrink-0 place-items-center rounded-full bg-ink text-[11px] font-semibold text-ivory">{n}</span>
      <div>
        <p className="font-medium">{title}</p>
        <p className="mt-0.5 text-xs leading-relaxed text-muted">{children}</p>
      </div>
    </div>
  );
}
