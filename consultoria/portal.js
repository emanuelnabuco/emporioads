// Acesso ao portal de consultoria: login por link no e-mail e checagem de quem pode ver o portal.
// O controle real de acesso fica no banco (RLS); aqui só se decide o que mostrar.
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';

const { createClient } = window.supabase;
export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const gate = document.getElementById('gate');
const conteudo = document.getElementById('conteudo');

export function formatarData(iso) {
  return new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
}

function el(tag, props = {}, ...filhos) {
  const node = document.createElement(tag);
  Object.assign(node, props);
  filhos.forEach((f) => node.append(f));
  return node;
}

function mostrarGate(...filhos) {
  conteudo.hidden = true;
  gate.replaceChildren(el('div', { className: 'gate-card' }, ...filhos));
  gate.hidden = false;
}

async function sairDaConta() {
  await supabase.auth.signOut();
  location.replace(location.pathname);
}

function telaLogin() {
  const campo = el('input', { type: 'email', id: 'gate-email', required: true, autocomplete: 'email', placeholder: 'seu@email.com' });
  const botao = el('button', { type: 'submit', className: 'btn btn-primary' }, 'Receber link de acesso');
  const aviso = el('p', { className: 'gate-aviso', role: 'status' });
  const form = el(
    'form',
    { className: 'gate-form' },
    el('label', { htmlFor: 'gate-email' }, 'Seu e-mail'),
    campo,
    botao,
    aviso,
  );

  form.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    botao.disabled = true;
    aviso.textContent = 'Enviando…';
    const email = campo.value.trim().toLowerCase();
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: location.origin + location.pathname },
    });
    if (error) {
      botao.disabled = false;
      aviso.textContent = 'Não foi possível enviar agora. Aguarde um minuto e tente de novo.';
      return;
    }
    mostrarGate(
      el('h1', {}, 'Confira seu e-mail'),
      el('p', {}, `Enviamos um link de acesso para ${email}. Clique nele para entrar. Se não chegar em alguns minutos, olhe a caixa de spam.`),
      el('button', { type: 'button', className: 'btn btn-ghost btn-sm' }, 'Usar outro e-mail'),
    );
    gate.querySelector('button').addEventListener('click', telaLogin);
  });

  mostrarGate(
    el('span', { className: 'eyebrow-label' }, 'Portal de acompanhamento'),
    el('h1', {}, 'Entrar'),
    el('p', {}, 'Informe o e-mail cadastrado. Enviaremos um link para você entrar, sem precisar de senha.'),
    form,
  );
}

function telaSemAcesso(email) {
  const botao = el('button', { type: 'button', className: 'btn btn-ghost btn-sm' }, 'Entrar com outro e-mail');
  botao.addEventListener('click', sairDaConta);
  mostrarGate(
    el('h1', {}, 'Sem acesso'),
    el('p', {}, `O e-mail ${email} não tem acesso a este portal. Se for o e-mail errado, entre com outro.`),
    botao,
  );
}

function telaErro() {
  mostrarGate(
    el('h1', {}, 'Não foi possível carregar'),
    el('p', {}, 'Atualize a página em instantes. Se continuar, avise a empório.ads.'),
  );
}

// Devolve { cliente, papel, email } quando a pessoa logada tem acesso; senão mostra a tela adequada.
export async function abrirPortal(slug) {
  const { data: sessao } = await supabase.auth.getSession();
  if (!sessao.session) {
    telaLogin();
    return null;
  }
  const email = sessao.session.user.email.toLowerCase();

  const { data: cliente, error } = await supabase
    .from('consultoria_clientes')
    .select('id, nome, slug')
    .eq('slug', slug)
    .maybeSingle();
  if (error) {
    telaErro();
    return null;
  }
  if (!cliente) {
    telaSemAcesso(email);
    return null;
  }

  const { data: acesso, error: erroAcesso } = await supabase
    .from('consultoria_acessos')
    .select('papel')
    .eq('cliente_id', cliente.id)
    .eq('email', email)
    .maybeSingle();
  if (erroAcesso || !acesso) {
    erroAcesso ? telaErro() : telaSemAcesso(email);
    return null;
  }

  gate.hidden = true;
  conteudo.hidden = false;
  const botaoSair = document.getElementById('sair');
  if (botaoSair) {
    botaoSair.hidden = false;
    botaoSair.addEventListener('click', sairDaConta);
  }
  const voltar = document.getElementById('voltar');
  if (voltar) voltar.hidden = false;
  return { cliente, papel: acesso.papel, email };
}
