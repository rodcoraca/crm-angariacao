import { mapAgendaLead, mapLembreteLead } from "../utils/mappers";

export function mapCockpitAgendaData(raw) {
  const { visitasHoje = [], lembretesHoje = [], alertasAtribuicao = [] } = raw || {};

  return [
    ...visitasHoje.map((lead) => ({ ...mapAgendaLead(lead, { tipo: "hoje", prioridade: "Alta", icone: "H" }), tipoAgenda: "compromisso", leadId: lead.id })),
    ...alertasAtribuicao.map(mapLembreteLead),
    ...lembretesHoje.map(mapLembreteLead)
  ];
}

export function mapCockpitFutureAgendaData(raw) {
  return (raw?.lembretesFuturos || []).map(mapLembreteLead);
}
