// Início do portal: nome do cliente e situação do diagnóstico.
import { abrirPortal, supabase, formatarData } from '/consultoria/portal.js';

const slug = location.pathname.split('/')[2];
const contexto = await abrirPortal(slug);

if (contexto) {
  const { cliente, papel } = contexto;
  document.getElementById('cliente-nome').textContent = cliente.nome;

  const caixa = document.getElementById('caixa-diagnostico');
  const acao = document.getElementById('acao-diagnostico');
  const tag = document.getElementById('tag-diagnostico');

  const { data: linha } = await supabase
    .from('consultoria_respostas')
    .select('status, enviado_em')
    .eq('cliente_id', cliente.id)
    .eq('formulario', 'diagnostico')
    .maybeSingle();

  if (papel === 'consultor') {
    document.getElementById('eyebrow').textContent = 'Portal de acompanhamento · visão do consultor';
    caixa.href = 'respostas/';
    acao.textContent = 'Ver respostas →';
  } else if (linha?.status === 'enviado') {
    acao.textContent = 'Ver formulário →';
    document.getElementById('proxima-tarefa').textContent = 'A definir';
  }

  // A caixa 03 só abre quando o quadro de delegação existe no banco.
  const { data: delegacao } = await supabase
    .from('consultoria_respostas')
    .select('status')
    .eq('cliente_id', cliente.id)
    .eq('formulario', 'delegacao')
    .maybeSingle();
  if (delegacao) {
    document.getElementById('caixa-plano').classList.remove('is-soon');
    document.getElementById('tag-plano').hidden = true;
    const acaoPlano = document.getElementById('acao-plano');
    acaoPlano.hidden = false;
    if (papel === 'consultor') acaoPlano.textContent = 'Ver delegação →';
    else if (delegacao.status === 'enviado') acaoPlano.textContent = 'Ver delegação →';
    else document.getElementById('proxima-tarefa').textContent = 'Escolher quem assume cada tarefa';
  }

  if (linha?.status === 'enviado') {
    tag.textContent = `Enviado em ${formatarData(linha.enviado_em)}`;
    tag.hidden = false;
  } else if (linha) {
    tag.textContent = 'Em andamento';
    tag.hidden = false;
  }
}
