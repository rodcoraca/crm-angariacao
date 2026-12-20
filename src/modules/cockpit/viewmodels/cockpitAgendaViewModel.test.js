import { mapCockpitAgendaData } from "./cockpitAgendaViewModel";
import { mapLembreteLead } from "../utils/mappers";

describe("cockpit assignment alerts", () => {
  it("maps assignment alerts independently from conventional reminder dates", () => {
    const mapped = mapLembreteLead({
      id: "alert-1",
      lead_id: "lead-1",
      tipo: "atribuicao_lead",
      estado: "ativo",
      data_lembrete: "2099-12-31",
      hora_lembrete: "23:59",
      nome: "Lead Meta",
      telefone: "351912345678"
    });

    expect(mapped.tipoAgenda).toBe("alerta_atribuicao");
    expect(mapped.leadId).toBe("lead-1");
    expect(mapped.estado).toBe("Nova lead atribuída");
  });

  it("adds assignment alerts to the main Cockpit agenda", () => {
    const result = mapCockpitAgendaData({
      visitasHoje: [],
      lembretesHoje: [],
      alertasAtribuicao: [
        {
          id: "alert-1",
          lead_id: "lead-1",
          tipo: "atribuicao_lead",
          estado: "ativo",
          lead: { id: "lead-1", nome: "Lead Meta", telefone: "351912345678" }
        }
      ]
    });

    expect(result).toHaveLength(1);
    expect(result[0].tipoAgenda).toBe("alerta_atribuicao");
    expect(result[0].leadId).toBe("lead-1");
  });

  it("preserves conventional reminder mapping", () => {
    const mapped = mapLembreteLead({
      id: "reminder-1",
      lead_id: "lead-1",
      tipo: "lembrete",
      estado: "ativo",
      data_lembrete: "2026-12-20",
      hora_lembrete: "09:30",
      nome: "Lead Convencional",
      telefone: "351912345678"
    });

    expect(mapped.tipoAgenda).toBe("lembrete");
    expect(mapped.estado).toBe("Lembrete");
    expect(mapped.leadId).toBe("reminder-1");
  });
});
