"use client";

import Image from "next/image";
import { useTranslations } from "next-intl";
import { useEffect, useState, useSyncExternalStore } from "react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISS_STORAGE_KEY = "agrifarm-pwa-install-dismissed";

const noopSubscribe = () => () => {};

function getIsStandalone(): boolean {
  if (typeof window === "undefined") return true;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    ("standalone" in navigator &&
      Boolean((navigator as Navigator & { standalone?: boolean }).standalone))
  );
}

function getIsIOSSafari(): boolean {
  if (typeof window === "undefined") return false;
  const ua = window.navigator.userAgent;
  const iosDevice = /iPad|iPhone|iPod/.test(ua) && !("MSStream" in window);
  const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
  return iosDevice && isSafari;
}

function getIsDismissed(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return window.sessionStorage.getItem(DISMISS_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export function PwaInstallPrompt() {
  const t = useTranslations("pwa");
  const isStandaloneEnv = useSyncExternalStore(
    noopSubscribe,
    getIsStandalone,
    () => true
  );
  const isIOS = useSyncExternalStore(
    noopSubscribe,
    getIsIOSSafari,
    () => false
  );
  const initiallyDismissed = useSyncExternalStore(
    noopSubscribe,
    getIsDismissed,
    () => true
  );

  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setDeferredPrompt(null);
      setInstalled(true);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);

    return () => {
      window.removeEventListener(
        "beforeinstallprompt",
        handleBeforeInstallPrompt
      );
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  if (
    isStandaloneEnv ||
    installed ||
    initiallyDismissed ||
    dismissed ||
    (!deferredPrompt && !isIOS)
  ) {
    return null;
  }

  function handleDismiss() {
    setDismissed(true);
    try {
      window.sessionStorage.setItem(DISMISS_STORAGE_KEY, "1");
    } catch {
      // Ignore storage errors
    }
  }

  async function handleInstall() {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === "accepted") {
      setDeferredPrompt(null);
      setInstalled(true);
    } else {
      handleDismiss();
    }
  }

  return (
    <aside
      aria-label={t("installTitle")}
      className="animate-pop-in fixed right-4 bottom-4 left-4 z-50 mx-auto max-w-md rounded-2xl border border-border bg-surface-solid/95 p-3.5 shadow-[0_18px_40px_-16px_rgba(20,56,36,0.38)] backdrop-blur-md sm:left-auto sm:w-96"
    >
      <div className="flex items-start gap-3">
        <Image
          src="/icon-192x192.png"
          alt="AgriFarm"
          width={44}
          height={44}
          className="h-11 w-11 shrink-0 rounded-full"
        />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-foreground">
            {t("installTitle")}
          </p>
          <p className="mt-0.5 text-xs leading-relaxed text-muted">
            {deferredPrompt ? t("installDesc") : t("iosHint")}
          </p>
          <div className="mt-2.5 flex items-center gap-2">
            {deferredPrompt && (
              <button
                type="button"
                onClick={handleInstall}
                className="btn-agri btn-agri-primary px-4 py-1.5 text-xs font-semibold text-white"
              >
                {t("installButton")}
              </button>
            )}
            <button
              type="button"
              onClick={handleDismiss}
              className="btn-agri btn-agri-outline border border-border bg-surface-solid px-3.5 py-1.5 text-xs font-medium text-muted hover:text-foreground"
            >
              {t("notNow")}
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
}
