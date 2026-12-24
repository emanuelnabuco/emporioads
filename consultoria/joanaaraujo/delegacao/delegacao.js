// Quadro de delegação: a cliente escolhe o destino de cada tarefa e quem assume.
// Tarefas e nomes da equipe vêm do banco (linha formulario='delegacao'), nunca do código.
import { abrirPortal, supabase, formatarData } from '/consultoria/portal.js';

const slug = location.pathname.split('/')[2];
const form = document.getElementById('delegacao');
const lista = document.getElementById('lista');
const status = document.getElementById('status');
const aviso = document.getElementById('aviso');
const botaoEnviar = document.getElementById('enviar');
const botaoImprimir = document.getElementById('imprimir');

const CLASSIFICACOES = ['Manter', 'Delegar', 'Documentar', 'Documentar e delegar'];

function el(tag, props = {}, ...filhos) {
  const node = document.createElement(tag);
  Object.assign(node, props);
  filhos.forEach((f) => node.append(f));
  return node;
}

function seletor(rotulo, opcoes, valor, aoMudar) {
  const campo = el('select');
  campo.append(el('option', { value: '' }, 'Escolher…'));
  // Um valor salvo que saiu da lista continua visível, para não se perder ao salvar.
  const todas = valor && !opcoes.includes(valor) ? [...opcoes, valor] : opcoes;
  todas.forEach((o) => campo.append(el('option', { value: o }, o)));
  campo.value = valor || '';
  campo.addEventListener('change', () => aoMudar(campo.value));
  return el('label', { className: 'tarefa-campo' }, el('span', {}, rotulo), campo);
}

function cartao(tarefa, equipe, consultor) {
  const obs = el('input', { type: 'text', value: tarefa.obs || '', placeholder: 'Observação (opcional)' });
  obs.setAttribute('aria-label', `Observação sobre ${tarefa.tarefa}`);
  obs.addEventListener('input', () => { tarefa.obs = obs.value; });

  const caixa = el(
    'div',
    { className: 'tarefa' },
    el('p', { className: 'tarefa-nome' }, tarefa.tarefa),
    el('p', { className: 'tarefa-hoje' }, `Hoje: ${tarefa.hoje || 'a confirmar'}`),
    el(
      'div',
      { className: 'tarefa-escolhas' },
      seletor('O que fazer', CLASSIFICACOES, tarefa.classificacao, (v) => { tarefa.classificacao = v; }),
      seletor('Quem assume', equipe, tarefa.quem, (v) => { tarefa.quem = v; }),
    ),
    obs,
  );
  if (consultor && tarefa.sugestao && tarefa.classificacao !== tarefa.sugestao) {
    caixa.append(el('p', { className: 'tarefa-mudou' }, `Alterado. A sugestão era: ${tarefa.sugestao}.`));
  }
  return caixa;
}

function desenhar(dados, consultor) {
  lista.replaceChildren();
  let setorAtual = null;
  let secao = null;
  dados.tarefas.forEach((tarefa) => {
    if (tarefa.setor !== setorAtual) {
      setorAtual = tarefa.setor;
      secao = el('section', { className: 'form-block' }, el('h2', {}, setorAtual));
      lista.append(secao);
    }
    secao.append(cartao(tarefa, dados.equipe, consultor));
  });

  const faltou = el('textarea', { rows: 4, id: 'faltou', value: dados.faltou || '' });
  faltou.addEventListener('input', () => { dados.faltou = faltou.value; });
  lista.append(
    el(
      'section',
      { className: 'form-block' },
      el('div', { className: 'q' }, el('label', { htmlFor: 'faltou' }, 'Falta alguma tarefa que você faz hoje?'), faltou),
    ),
  );
}

function bloquear() {
  form.querySelectorAll('input, textarea, select').forEach((campo) => { campo.disabled = true; });
  botaoEnviar.hidden = true;
}

function mostrarAviso(texto) {
  aviso.textContent = texto;
  aviso.hidden = false;
}

async function iniciar({ cliente, papel }) {
  const consultor = papel === 'consultor';
  const { data: linha, error } = await supabase
    .from('consultoria_respostas')
    .select('id, respostas, status, enviado_em, updated_at')
    .eq('cliente_id', cliente.id)
    .eq('formulario', 'delegacao')
    .maybeSingle();
  if (error) {
    status.textContent = 'Não foi possível carregar as tarefas. Atualize a página.';
    return;
  }
  if (!linha) {
    status.textContent = 'O quadro de delegação ainda não foi liberado.';
    return;
  }

  const dados = linha.respostas;
  let enviado = linha.status === 'enviado';
  desenhar(dados, consultor);

  if (consultor) {
    mostrarAviso(
      enviado
        ? `Enviado em ${formatarData(linha.enviado_em)}.`
        : `Ainda não enviado. Última alteração em ${formatarData(linha.updated_at)}.`,
    );
    bloquear();
    botaoImprimir.hidden = false;
    botaoImprimir.addEventListener('click', () => window.print());
    return;
  }
  if (enviado) {
    mostrarAviso(`Delegação enviada em ${formatarData(linha.enviado_em)}. Obrigado!`);
    bloquear();
    return;
  }

  botaoEnviar.hidden = false;
  status.textContent = 'Suas escolhas são salvas automaticamente. Você pode continuar depois.';

  let temporizador = null;
  let fila = Promise.resolve();

  async function gravar(situacao) {
    const resultado = await supabase
      .from('consultoria_respostas')
      .update({ respostas: dados, status: situacao })
      .eq('id', linha.id)
      .select('id, enviado_em');
    return resultado.error || !resultado.data.length ? null : resultado.data[0];
  }

  function salvar() {
    temporizador = null;
    fila = fila.then(async () => {
      if (enviado) return;
      status.textContent = 'Salvando…';
      if (await gravar('rascunho')) {
        status.textContent = `Salvo às ${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}.`;
      } else {
        status.textContent = 'Não foi possível salvar agora. Suas escolhas continuam na tela; tentaremos de novo.';
        agendar(10000);
      }
    });
    return fila;
  }

  function agendar(espera = 1000) {
    clearTimeout(temporizador);
    temporizador = setTimeout(salvar, espera);
  }

  form.addEventListener('input', () => agendar());
  form.addEventListener('change', () => agendar());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && temporizador) {
      clearTimeout(temporizador);
      salvar();
    }
  });

  form.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    if (enviado) return;
    const semNome = dados.tarefas.filter((t) => !t.quem).length;
    const pergunta = semNome
      ? `${semNome} tarefas estão sem responsável. Depois de enviar, não será possível editar. Enviar mesmo assim?`
      : 'Depois de enviar, não será possível editar. Enviar agora?';
    if (!confirm(pergunta)) return;

    botaoEnviar.disabled = true;
    clearTimeout(temporizador);
    temporizador = null;
    await fila;
    status.textContent = 'Enviando…';
    const ok = await gravar('enviado');
    if (!ok) {
      botaoEnviar.disabled = false;
      status.textContent = 'Não foi possível enviar agora. Suas escolhas continuam na tela; tente de novo.';
      return;
    }
    enviado = true;
    status.textContent = '';
    mostrarAviso(`Delegação enviada em ${formatarData(ok.enviado_em)}. Obrigado!`);
    bloquear();
  });
}

const contexto = await abrirPortal(slug);
if (contexto) await iniciar(contexto);
