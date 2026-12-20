import type { NotificationSendPayload } from "../types.ts";
import { buildOsflowEmailLayout } from "./layouts/osflowLayout.ts";

type DemoRequestTemplatePayload = {
  id?: string | null;
  nome: string;
  empresa: string;
  telefone: string;
  email: string;
  numero_consultores: number;
};

function escapeHtml(value: unknown) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function buildDemoRequestNotification(
  payload: DemoRequestTemplatePayload
): Omit<NotificationSendPayload, "empresaId" | "type"> {
  const subject = "Novo Pedido de Demonstração - OSFlow";
  const recipient = Deno.env.get("DEMO_REQUEST_NOTIFICATION_TO")?.trim() || "comercial@osflow.pt";

  const text = [
    "Novo Pedido de Demonstração - OSFlow",
    "",
    `Nome: ${payload.nome}`,
    `Empresa: ${payload.empresa}`,
    `Email: ${payload.email}`,
    `Telefone: ${payload.telefone}`,
    `Nº Consultores: ${payload.numero_consultores}`
  ].join("\n");

  const html = buildOsflowEmailLayout({
    title: subject,
    preheader: "Novo pedido de demonstração recebido pela OSFlow.",
    children: `
      <h1 style="margin:0 0 16px; font-size:22px; line-height:1.25; color:#ea6a16; font-weight:700;">Novo pedido de demonstração</h1>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%; border-collapse:separate; border-spacing:0; background:#fffaf5; border:1px solid #f1dfd2; border-radius:12px; overflow:hidden;">
        <tr><td style="padding:12px 18px; border-bottom:1px solid #f1dfd2; color:#526173; font-size:13px;">Nome:</td><td style="padding:12px 18px; border-bottom:1px solid #f1dfd2; color:#172033; font-size:13px; font-weight:700;">${escapeHtml(payload.nome)}</td></tr>
        <tr><td style="padding:12px 18px; border-bottom:1px solid #f1dfd2; color:#526173; font-size:13px;">Empresa:</td><td style="padding:12px 18px; border-bottom:1px solid #f1dfd2; color:#172033; font-size:13px; font-weight:700;">${escapeHtml(payload.empresa)}</td></tr>
        <tr><td style="padding:12px 18px; border-bottom:1px solid #f1dfd2; color:#526173; font-size:13px;">Email:</td><td style="padding:12px 18px; border-bottom:1px solid #f1dfd2; color:#172033; font-size:13px; font-weight:700;">${escapeHtml(payload.email)}</td></tr>
        <tr><td style="padding:12px 18px; border-bottom:1px solid #f1dfd2; color:#526173; font-size:13px;">Telefone:</td><td style="padding:12px 18px; border-bottom:1px solid #f1dfd2; color:#172033; font-size:13px; font-weight:700;">${escapeHtml(payload.telefone)}</td></tr>
        <tr><td style="padding:12px 18px; color:#526173; font-size:13px;">Nº Consultores:</td><td style="padding:12px 18px; color:#172033; font-size:13px; font-weight:700;">${escapeHtml(payload.numero_consultores)}</td></tr>
      </table>
    `
  });

  return {
    recipient,
    subject,
    html,
    text,
    metadata: {
      demoRequestId: payload.id || null,
      source: "landing_request_demo"
    }
  };
}
