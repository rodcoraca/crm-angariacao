import { useCallback, useEffect, useState } from "react";
import {
  carregarFichaLead,
  salvarFichaLead,
  salvarLeadFluxo,
  salvarObservacaoLead,
  transferirLead,
  validarEntradaTelefone
} from "../services/leadsService";
import { canManageLead, canTransferLead } from "../services/leadPermissionService";
import {
  carregarAgentesParaFicha,
  resolverNomeAgente
} from "../services/agentService";
import { notifyError, notifyInfo, notifySuccess } from "../../../components/ui/feedbackBus";
import { supabase } from "../../../supabase";
import { resolverContratoIdentidade } from "../utils/identityContract";

export function useFichaLead({ leadId, user, mode = "edit" }) {
  const [lead, setLead] = useState(null);
  const [form, setForm] = useState(null);
  const [providerLead, setProviderLead] = useState(null);
  const [agentes, setAgentes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [transferindo, setTransferindo] = useState(false);
  const [telefoneErro, setTelefoneErro] = useState("");

  const carregar = useCallback(async () => {
    if (mode === "create") {
      const contrato = resolverContratoIdentidade(user);
      const responsavelId = contrato.responsavelId;
      setLead({
        id: null,
        agente_id: responsavelId,
        created_at: null,
        status: "novo",
        tipo: "morno",
        empresa_id: user?.perfil?.empresa_id || user?.user_metadata?.empresa_id || null
      });
      setForm({
        nome: "",
        telefone: "",
        telefone_nao_disponivel: false,
        tipo: "morno",
        origem: "",
        observacoes: "",
        imovel_interesse: "",
        referencia_imovel: "",
        tipo_cliente: "",
        status: "novo",
        agente_id: responsavelId || "",
        data_visita: "",
        hora_visita: "",
        local_visita: "",
        status_visita: "",
        lembrete_ativo: false,
        data_lembrete: "",
        hora_lembrete: "",
        lembrete_opcao: "0"
      });
      const agentesData = await carregarAgentesParaFicha(responsavelId, user);
      setAgentes(agentesData);
      setLoading(false);
      return;
    }

    setLoading(true);

    const result = await carregarFichaLead(leadId, user);

    if (result.error) {
      notifyError(result.error.message);
      setLoading(false);
      return;
    }

    setLead(result.lead);
    setForm(result.form);
    setProviderLead(result.providerLead || null);

    try {
      const { data: alertResult, error: alertError } = await supabase.rpc(
        "mark_lead_assignment_alert_viewed",
        { p_lead_id: leadId }
      );

      if (!alertError && alertResult?.status === "viewed") {
        window.dispatchEvent(new Event("osflow:agenda-alert-viewed"));
      }
    } catch (alertException) {
      console.warn("[LeadFicha] Falha ao confirmar visualização do alerta:", alertException);
    }

    const agentesData = await carregarAgentesParaFicha(result.lead?.agente_id, user);
    setAgentes(agentesData);
    setLoading(false);
  }, [leadId, user, mode]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  function atualizar(campo, valor) {
    setForm((prev) => ({ ...prev, [campo]: valor }));
  }

  function handleTelefoneChange(valor) {
    if (form?.telefone_nao_disponivel) {
      setForm((prev) => ({ ...prev, telefone: "" }));
      setTelefoneErro("");
      return;
    }

    const { telefone, erro } = validarEntradaTelefone(valor);
    setForm((prev) => ({ ...prev, telefone, telefone_nao_disponivel: false }));
    setTelefoneErro(erro);
  }

  function handleTelefoneNaoDisponivelChange(checked) {
    const marcado = Boolean(checked);
    setForm((prev) => ({
      ...prev,
      telefone: marcado ? "" : prev.telefone || "",
      telefone_nao_disponivel: marcado
    }));
    setTelefoneErro("");
  }

  function nomeAgente(agenteId) {
    return resolverNomeAgente(agentes, agenteId, user);
  }

  async function salvar({ observacao = "", formOverride = null } = {}) {
    setSalvando(true);

    if (mode === "create") {
      if (!["comprador", "vendedor"].includes(form.tipo_cliente)) {
        setSalvando(false);
        notifyError("Selecione o tipo de cliente.");
        return { error: { message: "Selecione o tipo de cliente." } };
      }
      const result = await salvarLeadFluxo({
          nome: form.nome,
          telefone: form.telefone,
          telefone_nao_disponivel: form.telefone_nao_disponivel,
          tipo: form.tipo,
          origem: form.origem,
          observacao: form.observacoes,
          imovel_interesse: form.imovel_interesse,
          referencia_imovel: form.referencia_imovel,
          tipo_cliente: form.tipo_cliente,
          status: form.status,
          data_visita: form.data_visita,
          hora_visita: form.hora_visita,
          local_visita: form.local_visita,
          status_visita: form.status_visita,
          lembrete_ativo: form.lembrete_ativo,
          data_lembrete: form.data_lembrete,
          hora_lembrete: form.hora_lembrete,
          lembrete_opcao: form.lembrete_opcao,
          user,
          agente_id: form.agente_id || undefined
        });
      setSalvando(false);
      if (result.error) {
        notifyError(result.id
          ? `A Lead foi criada, mas não foi possível concluir o registo: ${result.error.message}`
          : result.error.message);
        return { ...result, partialCreated: Boolean(result.id) };
      }
      if (result.duplicateLead) {
        notifyInfo("Já existe uma lead com este telefone. A abrir a ficha existente.");
        return { error: null, duplicateLead: result.duplicateLead };
      }
      notifySuccess("Lead cadastrada com sucesso.");
      return { error: null, id: result.id };
    }

    const formAtual = formOverride || form;
    const observacaoTexto = String(observacao || "").trim();
    let resultadoObservacao = null;
    if (observacaoTexto) {
      resultadoObservacao = await salvarObservacaoLead(leadId, observacaoTexto, user);
      if (resultadoObservacao.error) {
        setSalvando(false);
        notifyError(resultadoObservacao.error.message);
        return resultadoObservacao;
      }
    }

    const camposCadastraisAlterados =
      lead?.nome !== form.nome ||
      (lead?.telefone || "") !== (form.telefone || "") ||
      Boolean(lead?.telefone_nao_disponivel) !== Boolean(form.telefone_nao_disponivel) ||
      lead?.tipo !== form.tipo ||
      (lead?.tipo_cliente || "") !== (form.tipo_cliente || "") ||
      (lead?.origem || "") !== (form.origem || "") ||
      lead?.status !== form.status ||
      (lead?.data_visita || "") !== (form.data_visita || "") ||
      (lead?.hora_visita || "") !== (form.hora_visita || "") ||
      (lead?.local_visita || "") !== (form.local_visita || "") ||
      (lead?.status_visita || "") !== (form.status_visita || "");

    let result = { error: null };
    if (camposCadastraisAlterados || formAtual.lembrete_ativo || formAtual.lembrete_opcao !== "0") {
      result = await salvarFichaLead({
        leadId,
        atualizarCadastro: camposCadastraisAlterados,
        preservarObservacoes: true,
        form: {
          ...formAtual,
          observacoes: resultadoObservacao?.observacoes ?? lead?.observacoes ?? ""
        },
        user
      });
    }

    setSalvando(false);
    if (result.error) {
      notifyError(observacaoTexto
        ? `A observação foi guardada, mas as restantes alterações falharam: ${result.error.message}`
        : result.error.message);
      return { ...result, observacaoGuardada: Boolean(observacaoTexto) };
    }
    if (observacaoTexto) {
      notifySuccess("Observação registada no histórico.");
    } else {
      notifySuccess("Ficha da lead atualizada com sucesso.");
    }
    return resultadoObservacao?.error ? resultadoObservacao : { error: null };
  }

  async function transferirAgente(agenteId) {
    if (mode === "create") {
      setLead((prev) => ({ ...prev, agente_id: agenteId || null }));
      setForm((prev) => ({ ...prev, agente_id: agenteId || "" }));
      return;
    }

    setTransferindo(true);
    const result = await transferirLead({ leadId, agenteId, user });
    setTransferindo(false);

    if (result.error) {
      notifyError(result.error.message);
      return result;
    }

    setLead((prev) => ({ ...prev, agente_id: agenteId || null }));
    setForm((prev) => ({ ...prev, agente_id: agenteId || "" }));
    notifySuccess("Responsável da lead transferido com sucesso.");
    return result;
  }

  return {
    lead,
    form,
    providerLead,
    agentes,
    loading,
    salvando,
    transferindo,
    telefoneErro,
    atualizar,
    handleTelefoneChange,
    handleTelefoneNaoDisponivelChange,
    nomeAgente,
    salvar,
    transferirAgente,
    canManageLead: (leadAtual) => canManageLead(user, leadAtual),
    canTransferLead: (leadAtual) => canTransferLead(user, leadAtual)
  };
}
