import type { NotificationSendPayload } from "../types.ts";
import { buildOsflowEmailLayout } from "./layouts/osflowLayout.ts";

type LeadAssignmentPayload = {
  leadName: string;
  leadId: string;
  responsavelName: string;
  responsavelId: string;
  origem?: string | null;
  alertId: string;
  recipient: string;
};

function escapeHtml(value: unknown) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function buildLeadAssignmentNotification(
  payload: LeadAssignmentPayload
): NotificationSendPayload {
  const subject = "Nova lead atribuída no OSFlow";
  const leadName = escapeHtml(payload.leadName || "Lead sem nome");
  const responsibleName = escapeHtml(payload.responsavelName || "");
  const origin = escapeHtml(payload.origem || "CRM");

  const html = buildOsflowEmailLayout({
    title: subject,
    preheader: "Foi-lhe atribuída uma nova lead.",
    children: `
      <h1 style="margin:0 0 16px; font-size:22px; line-height:1.25; color:#ea6a16; font-weight:700;">${subject}</h1>
      <p style="margin:0 0 14px; font-size:15px; line-height:1.65; color:#243447;">${responsibleName ? `Olá ${responsibleName},` : "Olá,"}</p>
      <p style="margin:0 0 20px; font-size:15px; line-height:1.65; color:#243447;">Foi-lhe atribuída a lead <strong>${leadName}</strong>.</p>
      <p style="margin:0 0 16px; font-size:13px; line-height:1.6; color:#526173;">Origem: ${origin}</p>
      <p style="margin:0; font-size:13px; line-height:1.6; color:#526173;">Abra a ficha da lead no OSFlow para consultar os dados e iniciar o acompanhamento.</p>
    `
  });

  const text = [
    subject,
    "",
    responsibleName ? `Olá ${responsibleName},` : "Olá,",
    "",
    `Foi-lhe atribuída a lead ${payload.leadName || "Lead sem nome"}.`,
    `Origem: ${payload.origem || "CRM"}`,
    "",
    "Abra a ficha da lead no OSFlow para iniciar o acompanhamento.",
    "",
    "Equipa OSFlow"
  ].join("\n");

  return {
    type: "lead_assignment_email",
    recipient: payload.recipient,
    subject,
    html,
    text,
    metadata: {
      alertId: payload.alertId,
      leadId: payload.leadId,
      responsavelId: payload.responsavelId,
      source: "lead_assignment",
      origin: payload.origem || "CRM"
    }
  };
}
