// Página do consultor: lê as respostas do diagnóstico, agrupadas pelos blocos do formulário.
import { abrirPortal, supabase, formatarData } from '/consultoria/portal.js';

const slug = location.pathname.split('/')[2];
const lista = document.getElementById('lista');
const resumo = document.getElementById('resumo');
const botaoImprimir = document.getElementById('imprimir');

function el(tag, classe, texto) {
  const node = document.createElement(tag);
  if (classe) node.className = classe;
  if (texto !== undefined) node.textContent = texto;
  return node;
}

function itemResposta(numero, item) {
  const caixa = el('div', 'resp');
  const pergunta = el('p', 'resp-q');
  pergunta.append(el('span', 'q-num', `${numero}. `), item.pergunta);
  caixa.append(pergunta);

  const resposta = item.resposta?.trim();
  caixa.append(resposta ? el('p', 'resp-a', resposta) : el('p', 'resp-a is-vazia', 'Sem resposta'));

  if (item.detalheRotulo) {
    const detalhe = item.detalhe?.trim();
    const linha = el('p', 'resp-a resp-detalhe');
    linha.append(el('span', 'resp-detalhe-rotulo', `${item.detalheRotulo} `), detalhe || '—');
    caixa.append(linha);
  }
  return caixa;
}

function desenhar(linha) {
  lista.replaceChildren();
  if (!linha) {
    resumo.textContent = 'Ainda não há respostas. Elas aparecem aqui assim que o formulário começar a ser preenchido.';
    botaoImprimir.hidden = true;
    return;
  }

  const itens = Object.entries(linha.respostas || {}).sort(([a], [b]) => Number(a) - Number(b));
  const respondidas = itens.filter(([, i]) => i.resposta?.trim()).length;
  const situacao =
    linha.status === 'enviado'
      ? `Enviado em ${formatarData(linha.enviado_em)}`
      : `Rascunho em andamento, atualizado em ${formatarData(linha.updated_at)}`;
  resumo.textContent = `${situacao}. ${respondidas} de ${itens.length} perguntas respondidas.`;
  botaoImprimir.hidden = false;

  let blocoAtual = null;
  let secao = null;
  itens.forEach(([numero, item]) => {
    if (item.bloco !== blocoAtual) {
      blocoAtual = item.bloco;
      secao = el('section', 'form-block');
      secao.append(el('h2', '', blocoAtual));
      lista.append(secao);
    }
    secao.append(itemResposta(numero, item));
  });
}

const contexto = await abrirPortal(slug);
if (contexto) {
  if (contexto.papel !== 'consultor') {
    location.replace('../');
  } else {
    document.getElementById('titulo').textContent = `Respostas · ${contexto.cliente.nome}`;
    const { data, error } = await supabase
      .from('consultoria_respostas')
      .select('respostas, status, enviado_em, updated_at')
      .eq('cliente_id', contexto.cliente.id)
      .eq('formulario', 'diagnostico')
      .maybeSingle();
    if (error) resumo.textContent = 'Não foi possível carregar as respostas. Atualize a página.';
    else desenhar(data);
    botaoImprimir.addEventListener('click', () => window.print());
  }
}
