"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

const DELAI_MS = 200;
const RECONNEXION_MS = 1500;

/** Reçoit les changements des autres postes et met l'écran à jour sans recharger la page. */
export function TempsReel() {
  const router = useRouter();

  useEffect(() => {
    let ferme = false;
    let socket: WebSocket | null = null;
    let reconnexion: ReturnType<typeof setTimeout> | undefined;
    let attente: ReturnType<typeof setTimeout> | undefined;

    const rafraichir = () => {
      clearTimeout(attente);
      attente = setTimeout(() => router.refresh(), DELAI_MS);
    };

    const connecter = () => {
      const protocole = location.protocol === "https:" ? "wss:" : "ws:";
      socket = new WebSocket(`${protocole}//${location.host}/temps-reel`);
      socket.onmessage = rafraichir;
      socket.onclose = () => {
        if (!ferme) reconnexion = setTimeout(connecter, RECONNEXION_MS);
      };
    };

    const visible = () => {
      if (document.visibilityState === "visible") rafraichir();
    };

    connecter();
    document.addEventListener("visibilitychange", visible);
    return () => {
      ferme = true;
      clearTimeout(reconnexion);
      clearTimeout(attente);
      document.removeEventListener("visibilitychange", visible);
      socket?.close();
    };
  }, [router]);

  return null;
}
