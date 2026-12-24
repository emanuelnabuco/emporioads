// Quadro de atividades por setor: responsável do setor e, em cada atividade, quem faz,
// quem participa, quem aprova e a situação do passo a passo. Não há envio nem trava.
// Setores, atividades e nomes da equipe vêm do banco (formulario='delegacao'), nunca do código.
import { abrirPortal, supabase, formatarData } from '/consultoria/portal.js';

const slug = location.pathname.split('/')[2];
const form = document.getElementById('delegacao');
const lista = document.getElementById('lista');
const status = document.getElementById('status');
const aviso = document.getElementById('aviso');
const botaoImprimir = document.getElementById('imprimir');

const PASSOS = ['Não existe', 'Em escrita', 'Feito'];

function el(tag, props = {}, ...filhos) {
  const node = document.createElement(tag);
  Object.assign(node, props);
  filhos.forEach((f) => node.append(f));
  return node;
}

// Um valor salvo que saiu da lista continua visível, para não se perder ao salvar.
const comSalvos = (opcoes, ...valores) => [...opcoes, ...valores.filter((v) => v && !opcoes.includes(v))];

function seletor(opcoes, valor, aoMudar, comBranco = true) {
  const campo = el('select');
  if (comBranco) campo.append(el('option', { value: '' }, ''));
  comSalvos(opcoes, valor).forEach((o) => campo.append(el('option', { value: o }, o)));
  campo.value = valor || '';
  campo.addEventListener('change', () => aoMudar(campo.value));
  return campo;
}

const campo = (rotulo, controle) => el('label', { className: 'tarefa-campo' }, el('span', {}, rotulo), controle);

function participantes(equipe, tarefa) {
  const resumo = el('summary');
  resumo.setAttribute('aria-label', `Quem participa de ${tarefa.tarefa}`);
  const mostrar = () => { resumo.textContent = tarefa.participa.join(', '); };
  const caixas = el('div', { className: 'participa-opcoes' });
  comSalvos(equipe, ...tarefa.participa).forEach((nome) => {
    const caixa = el('input', { type: 'checkbox', checked: tarefa.participa.includes(nome) });
    caixa.addEventListener('change', () => {
      tarefa.participa = caixa.checked ? [...tarefa.participa, nome] : tarefa.participa.filter((n) => n !== nome);
      mostrar();
    });
    caixas.append(el('label', { className: 'option' }, caixa, nome));
  });
  mostrar();
  return el('div', { className: 'tarefa-campo' }, el('span', {}, 'Quem participa'), el('details', { className: 'participa' }, resumo, caixas));
}

function cartao(tarefa, equipe) {
  const obs = el('input', { type: 'text', value: tarefa.obs || '', placeholder: 'Observação (opcional)' });
  obs.setAttribute('aria-label', `Observação sobre ${tarefa.tarefa}`);
  obs.addEventListener('input', () => { tarefa.obs = obs.value; });

  const faz = seletor(equipe, tarefa.faz, (v) => { tarefa.faz = v; });
  const node = el(
    'div',
    { className: 'tarefa' },
    el('p', { className: 'tarefa-nome' }, tarefa.tarefa),
    el('p', { className: 'tarefa-hoje' }, tarefa.hoje ? `Hoje: ${tarefa.hoje}` : 'Hoje: a confirmar'),
    el(
      'div',
      { className: 'tarefa-escolhas' },
      campo('Quem faz', faz),
      participantes(equipe, tarefa),
      campo('Quem aprova', seletor(equipe, tarefa.aprova, (v) => { tarefa.aprova = v; })),
      campo('Passo a passo (POP)', seletor(PASSOS, tarefa.passo, (v) => { tarefa.passo = v; }, false)),
    ),
    obs,
  );
  return { node, faz };
}

function faltou(alvo, id, rotulo) {
  const texto = el('textarea', { rows: 3, id, value: alvo.faltou || '' });
  texto.addEventListener('input', () => { alvo.faltou = texto.value; });
  return el('div', { className: 'q' }, el('label', { htmlFor: id }, rotulo), texto);
}

function desenhar(dados) {
  lista.replaceChildren();
  dados.setores.forEach((setor, indice) => {
    const cartoes = dados.tarefas.filter((t) => t.setor === setor.nome).map((t) => ({ tarefa: t, ...cartao(t, dados.equipe) }));
    const responsavel = seletor(dados.equipe, setor.responsavel, (novo) => {
      // Quem seguia o responsável anterior passa a seguir o novo; as exceções ficam como estão.
      const anterior = setor.responsavel;
      setor.responsavel = novo;
      cartoes.filter((c) => c.tarefa.faz === anterior).forEach((c) => {
        c.tarefa.faz = novo;
        c.faz.value = novo;
      });
    });
    lista.append(
      el(
        'details',
        { className: 'form-block setor' },
        el('summary', {}, el('h2', {}, setor.nome), el('span', { className: 'setor-conta' }, `${cartoes.length} atividades`)),
        el('div', { className: 'setor-responsavel' }, campo('Responsável pelo setor', responsavel)),
        ...cartoes.map((c) => c.node),
        faltou(setor, `faltou-${indice}`, 'Falta alguma atividade neste setor?'),
      ),
    );
  });

  // Texto escrito no antigo campo geral continua visível.
  if (dados.faltou) lista.append(el('section', { className: 'form-block' }, faltou(dados, 'faltou-geral', 'Falta alguma atividade?')));
}

// Setor recolhido não sai na impressão, então abre todos antes de imprimir.
window.addEventListener('beforeprint', () => {
  lista.querySelectorAll('details.setor').forEach((s) => { s.open = true; });
});

function bloquear() {
  form.querySelectorAll('input, textarea, select').forEach((c) => { c.disabled = true; });
}

function mostrarAviso(texto) {
  aviso.textContent = texto;
  aviso.hidden = false;
}

async function iniciar({ cliente, papel }) {
  const { data: linha, error } = await supabase
    .from('consultoria_respostas')
    .select('id, respostas, updated_at')
    .eq('cliente_id', cliente.id)
    .eq('formulario', 'delegacao')
    .maybeSingle();
  if (error) {
    status.textContent = 'Não foi possível carregar as atividades. Atualize a página.';
    return;
  }
  if (!linha?.respostas.setores) {
    status.textContent = 'O quadro de atividades ainda não foi liberado.';
    return;
  }

  const dados = linha.respostas;
  desenhar(dados);

  if (papel === 'consultor') {
    mostrarAviso(`Somente leitura. Última alteração em ${formatarData(linha.updated_at)}.`);
    bloquear();
    botaoImprimir.hidden = false;
    botaoImprimir.addEventListener('click', () => window.print());
    return;
  }

  status.textContent = 'Tudo é salvo automaticamente. Você pode voltar e atualizar quando quiser.';

  let temporizador = null;
  let fila = Promise.resolve();

  async function gravar() {
    const resultado = await supabase
      .from('consultoria_respostas')
      .update({ respostas: dados, status: 'rascunho' })
      .eq('id', linha.id)
      .select('id');
    return !resultado.error && resultado.data.length > 0;
  }

  function salvar() {
    temporizador = null;
    fila = fila.then(async () => {
      status.textContent = 'Salvando…';
      if (await gravar()) {
        status.textContent = `Salvo às ${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}.`;
      } else {
        status.textContent = 'Não foi possível salvar agora. Suas escolhas continuam na tela; tentaremos de novo.';
        agendar(10000);
      }
    });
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
  form.addEventListener('submit', (evento) => evento.preventDefault());
}

const contexto = await abrirPortal(slug);
if (contexto) await iniciar(contexto);
