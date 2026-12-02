// Formulário de diagnóstico: caminhos do tráfego pago, rascunho automático no banco e envio.
import { abrirPortal, supabase, formatarData } from '/consultoria/portal.js';

const slug = location.pathname.split('/')[2];
const form = document.getElementById('diagnostico');
const statusRascunho = document.getElementById('draft-status');
const botaoEnviar = document.getElementById('enviar');
const avisoEnviado = document.getElementById('aviso-enviado');

const TEXTO_PADRAO = 'As respostas são salvas automaticamente. Você pode fechar e continuar depois, entrando com o mesmo e-mail.';
const RAMO_POR_RESPOSTA = {
  'Sim, invisto atualmente': 'investe',
  'Já investi, mas parei': 'parou',
};

function mostrarRamo() {
  const resposta = new FormData(form).get('q62');
  form.querySelectorAll('[data-branch]').forEach((bloco) => {
    const ativo = bloco.dataset.branch === RAMO_POR_RESPOSTA[resposta];
    bloco.hidden = !ativo;
    bloco.disabled = !ativo;
  });
}

function rotuloDe(node) {
  const copia = node.cloneNode(true);
  copia.querySelectorAll('.q-num').forEach((n) => n.remove());
  return copia.textContent.trim();
}

// Foto das perguntas visíveis com as respostas. Guarda o texto da pergunta junto,
// para a leitura não depender da numeração do formulário.
function coletar() {
  const respostas = {};
  form.querySelectorAll('.q, .q-choice').forEach((bloco) => {
    if (bloco.closest('[data-branch][hidden]')) return;
    const numero = bloco.id.replace('bloco-q', '');
    const item = {
      bloco: bloco.closest('.form-block').querySelector('h2').textContent.trim(),
      pergunta: rotuloDe(bloco.querySelector('legend, label')),
    };
    if (bloco.classList.contains('q-choice')) {
      item.resposta = bloco.querySelector('input:checked')?.value ?? '';
      const detalhe = bloco.querySelector('textarea');
      if (detalhe) {
        item.detalheRotulo = rotuloDe(bloco.querySelector('.q-detail'));
        item.detalhe = detalhe.value.trim();
      }
    } else {
      item.resposta = bloco.querySelector('input, textarea').value.trim();
    }
    respostas[numero] = item;
  });
  return respostas;
}

function restaurar(respostas) {
  Object.entries(respostas || {}).forEach(([numero, item]) => {
    const bloco = document.getElementById(`bloco-q${numero}`);
    if (!bloco) return;
    if (bloco.classList.contains('q-choice')) {
      bloco.querySelectorAll('input[type=radio]').forEach((r) => {
        r.checked = r.value === item.resposta;
      });
      const detalhe = bloco.querySelector('textarea');
      if (detalhe) detalhe.value = item.detalhe || '';
    } else {
      bloco.querySelector('input, textarea').value = item.resposta || '';
    }
  });
}

function bloquear() {
  form.querySelectorAll('input, textarea, button').forEach((campo) => {
    campo.disabled = true;
  });
  botaoEnviar.hidden = true;
}

function mostrarEnviado(quando) {
  avisoEnviado.textContent = `Diagnóstico enviado em ${formatarData(quando)}. Obrigado! Entraremos em contato.`;
  avisoEnviado.hidden = false;
  statusRascunho.hidden = true;
  bloquear();
}

async function iniciar({ cliente, papel }) {
  if (papel === 'consultor') {
    location.replace('../respostas/');
    return;
  }

  const { data: linha, error } = await supabase
    .from('consultoria_respostas')
    .select('id, respostas, status, enviado_em')
    .eq('cliente_id', cliente.id)
    .eq('formulario', 'diagnostico')
    .maybeSingle();
  if (error) {
    statusRascunho.textContent = 'Não foi possível carregar suas respostas. Atualize a página.';
    bloquear();
    return;
  }

  let linhaId = linha?.id ?? null;
  let enviado = linha?.status === 'enviado';
  restaurar(linha?.respostas);
  mostrarRamo();
  if (enviado) {
    mostrarEnviado(linha.enviado_em);
    return;
  }

  let temporizador = null;
  let fila = Promise.resolve();

  async function gravar(status) {
    const respostas = coletar();
    if (!linhaId) {
      const novo = await supabase
        .from('consultoria_respostas')
        .insert({ cliente_id: cliente.id, formulario: 'diagnostico', respostas, status })
        .select('id, enviado_em')
        .single();
      if (!novo.error) {
        linhaId = novo.data.id;
        return novo.data;
      }
      if (novo.error.code !== '23505') return null;
      // Linha criada em outra aba ou aparelho: pega o id e segue como atualização.
      const existente = await supabase
        .from('consultoria_respostas')
        .select('id')
        .eq('cliente_id', cliente.id)
        .eq('formulario', 'diagnostico')
        .maybeSingle();
      if (!existente.data) return null;
      linhaId = existente.data.id;
    }
    const resultado = await supabase
      .from('consultoria_respostas')
      .update({ respostas, status })
      .eq('id', linhaId)
      .select('id, enviado_em');
    return resultado.error || !resultado.data.length ? null : resultado.data[0];
  }

  function salvarRascunho() {
    fila = fila.then(async () => {
      if (enviado) return;
      statusRascunho.textContent = 'Salvando…';
      const ok = await gravar('rascunho');
      if (ok) {
        statusRascunho.textContent = `Rascunho salvo às ${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}.`;
      } else {
        statusRascunho.textContent = 'Não foi possível salvar agora. Suas respostas continuam na tela; tentaremos de novo.';
        agendar(10000);
      }
    });
    return fila;
  }

  function agendar(espera = 1500) {
    clearTimeout(temporizador);
    temporizador = setTimeout(salvarRascunho, espera);
  }

  form.addEventListener('input', () => agendar());
  form.addEventListener('change', () => {
    mostrarRamo();
    agendar();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && temporizador) {
      clearTimeout(temporizador);
      salvarRascunho();
    }
  });

  form.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    if (enviado || !form.reportValidity()) return;
    if (!confirm('Depois de enviar, não será possível editar as respostas. Enviar agora?')) return;

    botaoEnviar.disabled = true;
    clearTimeout(temporizador);
    await fila;
    statusRascunho.textContent = 'Enviando…';
    const ok = await gravar('enviado');
    if (!ok) {
      botaoEnviar.disabled = false;
      statusRascunho.textContent = 'Não foi possível enviar agora. Suas respostas continuam na tela; tente de novo.';
      return;
    }
    enviado = true;
    mostrarEnviado(ok.enviado_em);
  });
}

const contexto = await abrirPortal(slug);
if (contexto) {
  statusRascunho.textContent = TEXTO_PADRAO;
  await iniciar(contexto);
}
