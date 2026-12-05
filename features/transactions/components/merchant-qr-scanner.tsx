"use client";

import { useCallback, useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { Html5Qrcode } from "html5-qrcode";
import { Camera, CameraOff, Coins, RefreshCw, Stamp } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { lookupScannedCardAction, type ScannedLoyaltyCard } from "@/features/transactions/actions/lookup-scanned-card";
import { addPointsAction, addStampAction } from "@/features/transactions/actions/loyalty-operations";

export function MerchantQrScanner({ locale }: { locale: "fr" | "ar-TN" }) {
  const fr = locale === "fr";
  const processingRef = useRef(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [manualValue, setManualValue] = useState("");
  const [lookupValue, setLookupValue] = useState("");
  const [card, setCard] = useState<ScannedLoyaltyCard | null>(null);
  const [selectedCardId, setSelectedCardId] = useState<string>("");
  const [feedback, setFeedback] = useState("");
  const [points, setPoints] = useState("10");
  const [isPending, startTransition] = useTransition();

  const lookup = useCallback(async (value: string) => {
    if (processingRef.current) return;
    processingRef.current = true;
    setLookupValue(value);
    setFeedback("");
    try {
      const result = await lookupScannedCardAction(value);
      if (result.success) {
        setCard(result.card);
        setSelectedCardId(result.card.cards.find((item) => item.cardStatus === "active" && (item.programStatus === "active" || item.programStatus === "transitioning"))?.cardId ?? result.card.cards[0]?.cardId ?? "");
        setFeedback(result.message);
      } else {
        setCard(null);
        setFeedback(result.message);
      }
    } catch {
      setCard(null);
      setFeedback(fr ? "Erreur pendant la lecture de la carte. Réessayez." : "صار خطأ أثناء قراءة البطاقة. عاود جرّب.");
    } finally {
      processingRef.current = false;
    }
  }, [fr]);

  useEffect(() => {
    if (!cameraActive) return;
    let cancelled = false;
    let decodedHandled = false;
    const scanner = new Html5Qrcode("fidigo-qr-reader");

    const startPromise = scanner.start(
      { facingMode: "environment" },
      { fps: 10, qrbox: { width: 240, height: 240 }, aspectRatio: 1 },
      async (decodedText) => {
        if (decodedHandled || processingRef.current) return;
        decodedHandled = true;
        setCameraActive(false);
        await lookup(decodedText);
      },
      () => undefined,
    );

    startPromise.catch(() => {
      if (!cancelled) {
        setFeedback(fr ? "Impossible d'ouvrir la caméra. Autorisez son accès ou utilisez la saisie manuelle." : "تعذّر فتح الكاميرا. اسمح باستعمالها أو استعمل الإدخال اليدوي.");
        setCameraActive(false);
      }
    });

    return () => {
      cancelled = true;
      // html5-qrcode must finish starting and stop the camera before its DOM is cleared.
      void (async () => {
        try {
          await startPromise;
        } catch {
          // Camera startup can fail when permission is denied or the device is unavailable.
        }
        try {
          if (scanner.isScanning) await scanner.stop();
        } catch {
          // The scanner may already have stopped.
        }
        try {
          scanner.clear();
        } catch {
          // The reader may already have been cleared.
        }
      })();
    };
  }, [cameraActive, fr, lookup]);

  function submitManual(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (manualValue.trim()) startTransition(() => { void lookup(manualValue); });
  }

  const selectedCard = card?.cards.find((item) => item.cardId === selectedCardId) ?? card?.cards[0] ?? null;

  function runLoyaltyOperation(operation: () => Promise<{ success: boolean; message: string }>) {
    startTransition(async () => {
      const result = await operation();
      setFeedback(result.message);
      if (result.success && card) {
        const refreshed = await lookupScannedCardAction(lookupValue);
        if (refreshed.success) {
          setCard(refreshed.card);
          setSelectedCardId(refreshed.card.cards.find((item) => item.cardId === selectedCardId)?.cardId ?? refreshed.card.cards[0]?.cardId ?? "");
        }
      }
    });
  }

  return (
    <section className="mx-auto w-full max-w-3xl space-y-5">
      <div>
        <p className="text-sm font-medium text-primary">{fr ? "Espace commerçant" : "فضاء التاجر"}</p>
        <h1 className="mt-1 text-2xl font-semibold">{fr ? "Scanner QR" : "مسح QR"}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{fr ? "Scannez le QR code de la carte Fidigo pour retrouver rapidement un client." : "امسح رمز QR متاع بطاقة Fidigo باش تلقى الحريف بسرعة."}</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{fr ? "Lecteur de carte" : "قارئ البطاقة"}</CardTitle>
          <CardDescription>{fr ? "Placez le QR code dans le cadre. La caméra arrière est privilégiée sur téléphone." : "حط رمز QR داخل الإطار. نستعمل الكاميرا الخلفية في الهاتف."}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div id="fidigo-qr-reader" className="mx-auto min-h-0 w-full max-w-md overflow-hidden rounded-xl border bg-muted/30" />
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={() => { setCard(null); setFeedback(""); setCameraActive(true); }} disabled={cameraActive}>
              <Camera aria-hidden="true" /> {fr ? "Activer la caméra" : "شغّل الكاميرا"}
            </Button>
            {cameraActive ? <Button type="button" variant="outline" onClick={() => setCameraActive(false)}><CameraOff aria-hidden="true" /> {fr ? "Arrêter" : "إيقاف"}</Button> : null}
          </div>
          <div className="relative flex items-center gap-3">
            <div className="h-px flex-1 bg-border" />
            <span className="text-xs text-muted-foreground">{fr ? "ou saisir le code manuellement" : "أو أدخل الرمز يدوياً"}</span>
            <div className="h-px flex-1 bg-border" />
          </div>
          <form onSubmit={submitManual} className="flex flex-col gap-2 sm:flex-row">
            <Input value={manualValue} onChange={(event) => setManualValue(event.target.value)} placeholder={fr ? "Token QR ou lien de carte" : "رمز QR أو رابط البطاقة"} />
            <Button type="submit" variant="outline" disabled={isPending || !manualValue.trim()}>{fr ? "Rechercher" : "بحث"}</Button>
          </form>
          {feedback ? <p role="status" aria-live="polite" className="rounded-lg bg-muted p-3 text-sm">{feedback}</p> : null}
        </CardContent>
      </Card>

      {card && selectedCard ? (
        <Card>
          <CardHeader className="space-y-2">
            <div className="flex items-start justify-between gap-3">
              <div><CardTitle>{card.customerName}</CardTitle><CardDescription dir="ltr" className="text-start">{card.customerPhone}</CardDescription></div>
              <Badge variant="outline">{card.cards.length} {fr ? "programme(s)" : "برنامج"}</Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <label className="block text-sm font-semibold">
              {fr ? "Programme à créditer" : "البرنامج المراد إضافة النقاط إليه"}
              <select className="mt-2 h-11 w-full rounded-md border border-input bg-background px-3 text-sm font-normal"
                value={selectedCard.cardId} onChange={(event) => setSelectedCardId(event.target.value)}>
                {card.cards.map((item) => (
                  <option key={item.cardId} value={item.cardId}>
                    {item.programName} · {item.programType === "points" ? (fr ? "Points" : "نقاط") : (fr ? "Tampons" : "طوابع")}
                    {item.programStatus === "transitioning" ? (fr ? " · Transition" : " · انتقالي") : ""}
                    {item.programStatus === "closed" || item.programStatus === "archived" ? (fr ? " · Clôturé" : " · مسكّر") : ""}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex items-center justify-between gap-2 rounded-lg border p-3">
              <div><p className="font-semibold">{selectedCard.programName}</p><p className="text-xs text-muted-foreground">{selectedCard.programType === "points" ? (fr ? "Programme à points" : "برنامج نقاط") : (fr ? "Programme à tampons" : "برنامج طوابع")}</p></div>
              <Badge variant={selectedCard.cardStatus === "active" ? "success" : "destructive"}>{selectedCard.cardStatus === "active" ? (fr ? "Carte active" : "بطاقة نشيطة") : (fr ? "Carte bloquée" : "بطاقة محظورة")}</Badge>
            </div>
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-muted p-4">
              <div><p className="text-xs text-muted-foreground">{fr ? "Points" : "النقاط"}</p><p className="text-2xl font-semibold">{selectedCard.pointsBalance}</p></div>
              <div><p className="text-xs text-muted-foreground">{fr ? "Tampons" : "الطوابع"}</p><p className="text-2xl font-semibold">{selectedCard.stampsBalance}{selectedCard.programType === "stamps" ? " / " + selectedCard.stampsTarget : ""}</p></div>
            </div>
            {selectedCard.cardStatus === "active" && (selectedCard.programStatus === "active" || selectedCard.programStatus === "transitioning") ? (
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                {selectedCard.programType === "points" ? (
                  <label className="min-w-0 flex-1 text-sm">{fr ? "Points à ajouter" : "النقاط المراد إضافتها"}<Input className="mt-1" type="number" min="1" max="1000000" step="1" value={points} onChange={(event) => setPoints(event.target.value)} /></label>
                ) : null}
                <div className="flex flex-1 flex-wrap gap-2">
                  {selectedCard.programType === "points" ? (
                    <Button type="button" disabled={isPending || !Number.isSafeInteger(Number(points)) || Number(points) < 1} onClick={() => runLoyaltyOperation(() => addPointsAction({ loyaltyCardId: selectedCard.cardId, points: Number(points) }))}><Coins aria-hidden="true" /> {fr ? "Ajouter les points" : "زيد النقاط"}</Button>
                  ) : (
                    <Button type="button" disabled={isPending} onClick={() => runLoyaltyOperation(() => addStampAction({ loyaltyCardId: selectedCard.cardId }))}><Stamp aria-hidden="true" /> {fr ? "Ajouter un tampon" : "زيد طابع"}</Button>
                  )}
                </div>
              </div>
            ) : (
              <p className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm">{fr ? "Cette carte ne permet plus d'opération." : "البطاقة هاذي ما عادش تنجم تعمل عليها عمليات."}</p>
            )}
            <Button type="button" variant="outline" disabled={isPending} onClick={() => { setCard(null); setSelectedCardId(""); setFeedback(""); setManualValue(""); }}><RefreshCw aria-hidden="true" /> {fr ? "Scanner un autre client" : "امسح حريف آخر"}</Button>
          </CardContent>
        </Card>
      ) : null}
                <div className="flex flex-1 flex-wrap gap-2">
                  {card.programType === "points" ? (
                    <Button type="button" disabled={isPending || !Number.isSafeInteger(Number(points)) || Number(points) < 1} onClick={() => runLoyaltyOperation(() => addPointsAction({ loyaltyCardId: card.cardId, points: Number(points) }))}><Coins aria-hidden="true" /> {fr ? "Ajouter les points" : "زيد النقاط"}</Button>
                  ) : (
                    <Button type="button" disabled={isPending} onClick={() => runLoyaltyOperation(() => addStampAction({ loyaltyCardId: card.cardId }))}><Stamp aria-hidden="true" /> {fr ? "Ajouter un tampon" : "زيد طابع"}</Button>
                  )}
                  <Button type="button" variant="outline" disabled={isPending} onClick={() => { setCard(null); setFeedback(""); setManualValue(""); }}><RefreshCw aria-hidden="true" /> {fr ? "Scanner un autre client" : "امسح حريف آخر"}</Button>
                </div>
              </div>
            ) : (
              <p className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm">{fr ? "Cette carte est bloquée. Aucune opération ne peut être effectuée." : "البطاقة محظورة. ما تنجمش تعمل عليها عملية."}</p>
            )}
          </CardContent>
        </Card>
      ) : null}
    </section>
  );
}
