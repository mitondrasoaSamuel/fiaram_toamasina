import nodemailer from "nodemailer";

export type Courriel = { a: string; sujet: string; texte: string };

/**
 * Envoie un e-mail via SMTP. Sans SMTP_HOST (développement),
 * le message est écrit dans la console du serveur.
 */
export async function envoyerCourriel(c: Courriel) {
  if (!process.env.SMTP_HOST) {
    console.info(`[courriel non envoyé — SMTP non configuré]\nÀ : ${c.a}\nSujet : ${c.sujet}\n${c.texte}`);
    return;
  }
  const transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT ?? 587),
    secure: Number(process.env.SMTP_PORT) === 465,
    auth: process.env.SMTP_USER
      ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD }
      : undefined,
  });
  await transport.sendMail({
    from: process.env.SMTP_FROM,
    to: c.a,
    subject: c.sujet,
    text: c.texte,
  });
}
