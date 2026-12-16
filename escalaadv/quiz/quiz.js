// Mesmo projeto Supabase do portal (chave pública; a tabela só aceita inserção).
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "../../consultoria/config.js";

/* ============================================================
   CONFIGURAÇÃO — perguntas e corte
   "corta: true" = quem escolhe essa opção não chega ao WhatsApp
   ============================================================ */
const WHATSAPP_NUMBER = "5586995006787";

const QUESTIONS = [
  {
    id: "papel",
    title: "Você é advogado(a) ou responde pelo escritório?",
    options: [
      { label: "Sou sócio(a) ou dono(a) do escritório" },
      { label: "Sou advogado(a), mas não decido sozinho(a)" },
      { label: "Não sou da área", corta: true, encerra: true },
    ],
  },
  {
    id: "area",
    title: "Qual é a principal área de atuação do escritório?",
    options: [
      { label: "Previdenciário" },
      { label: "Trabalhista" },
      { label: "Família" },
      { label: "Cível / Consumidor" },
      { label: "Outra" },
    ],
  },
  {
    id: "equipe",
    title: "Quantas pessoas trabalham no escritório?",
    options: [
      { label: "Só eu" },
      { label: "2 a 5" },
      { label: "6 a 15" },
      { label: "Mais de 15" },
    ],
  },
  {
    id: "contratos",
    title: "Quantos contratos novos vocês fecham por mês?",
    options: [
      { label: "Até 5" },
      { label: "6 a 15" },
      { label: "16 a 40" },
      { label: "Mais de 40" },
    ],
  },
  {
    id: "atendimento",
    title: "Quem atende hoje os contatos que chegam?",
    options: [
      { label: "Eu mesmo(a)" },
      { label: "Secretária ou recepção" },
      { label: "Equipe comercial" },
      { label: "Ninguém fixo" },
    ],
  },
  {
    id: "anuncios",
    title: "O escritório já investe em anúncios?",
    options: [
      { label: "Nunca investiu" },
      { label: "Já investiu e parou" },
      { label: "Investe hoje" },
    ],
  },
  {
    id: "investimento",
    title: "Quanto o escritório pode investir por mês em tráfego, somando agência e verba das campanhas?",
    options: [
      { label: "Até R$ 2 mil", corta: true },
      { label: "De R$ 2 mil a R$ 5 mil", corta: true },
      { label: "De R$ 5 mil a R$ 10 mil" },
      { label: "De R$ 10 mil a R$ 20 mil" },
      { label: "Mais de R$ 20 mil" },
    ],
  },
];

/* ============================================================ */

const $ = (id) => document.getElementById(id);
const sections = ["stepQuestion", "stepContact", "stepQualified", "stepUnqualified"];
const answers = {}; // id -> opção escolhida
let index = 0;
let sent = false;

function track(event, params, custom) {
  if (typeof window.fbq !== "function") return;
  window.fbq(custom ? "trackCustom" : "track", event, params || {});
}

function show(sectionId, titleId) {
  sections.forEach((id) => { $(id).hidden = id !== sectionId; });
  if (titleId) $(titleId).focus({ preventScroll: true });
  window.scrollTo(0, 0);
}

function setProgress(done) {
  $("progressBar").style.width = (done / (QUESTIONS.length + 1)) * 100 + "%";
}

function renderQuestion(focus) {
  const q = QUESTIONS[index];
  $("stepCount").textContent = `Pergunta ${index + 1} de ${QUESTIONS.length}`;
  $("questionTitle").textContent = q.title;
  $("options").replaceChildren(
    ...q.options.map((option) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "option" + (answers[q.id] === option ? " selected" : "");
      btn.textContent = option.label;
      btn.addEventListener("click", () => choose(q, option));
      return btn;
    })
  );
  $("backBtn").hidden = index === 0;
  setProgress(index);
  show("stepQuestion", focus ? "questionTitle" : null);
}

function choose(question, option) {
  answers[question.id] = option;
  if (option.encerra) return finishUnqualified();
  index += 1;
  if (index < QUESTIONS.length) return renderQuestion(true);
  setProgress(QUESTIONS.length);
  $("backBtn").hidden = false;
  show("stepContact", "contactTitle");
}

$("backBtn").addEventListener("click", () => {
  index = Math.max(0, index - 1);
  renderQuestion(true);
});

function finishUnqualified() {
  $("backBtn").hidden = true;
  setProgress(QUESTIONS.length + 1);
  track("QuizNaoQualificado", {}, true);
  show("stepUnqualified", "unqualifiedTitle");
}

function adOrigin() {
  const params = new URLSearchParams(location.search);
  const origin = {};
  ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "fbclid"].forEach((key) => {
    if (params.get(key)) origin[key] = params.get(key).slice(0, 250);
  });
  return origin;
}

// Se o banco estiver fora, o lead segue para o WhatsApp do mesmo jeito.
function save(lead) {
  fetch(`${SUPABASE_URL}/rest/v1/quiz_leads`, {
    method: "POST",
    headers: {
      apikey: SUPABASE_ANON_KEY,
      "Content-Type": "application/json",
      Prefer: "return=minimal",
    },
    body: JSON.stringify(lead),
    keepalive: true,
  })
    .then((res) => { if (!res.ok) console.error("quiz: resposta não salva", res.status); })
    .catch((err) => console.error("quiz: resposta não salva", err));
}

const phoneInput = $("contactForm").elements.whatsapp;
phoneInput.addEventListener("input", () => phoneInput.setCustomValidity(""));

$("contactForm").addEventListener("submit", (event) => {
  event.preventDefault();
  if (sent) return;
  const form = event.currentTarget.elements;

  const phone = form.whatsapp.value.replace(/\D/g, "");
  if (phone.length < 10 || phone.length > 13) {
    form.whatsapp.setCustomValidity("Informe o WhatsApp com DDD.");
    form.whatsapp.reportValidity();
    return;
  }
  const nome = form.nome.value.trim();
  const cidade = form.cidade.value.trim();
  if (nome.length < 2) return form.nome.focus();
  if (cidade.length < 2) return form.cidade.focus();
  sent = true;

  const qualified = !Object.values(answers).some((option) => option.corta);
  const previdenciario = answers.area.label === "Previdenciário";

  if (!form.site.value) {
    save({
      nome,
      whatsapp: phone,
      cidade_uf: cidade,
      area: answers.area.label,
      investimento: answers.investimento.label,
      qualificado: qualified,
      previdenciario,
      respostas: Object.fromEntries(Object.entries(answers).map(([id, option]) => [id, option.label])),
      origem: adOrigin(),
    });
  }

  if (!qualified) return finishUnqualified();

  const message = [
    `Oi! Sou ${nome}, de ${cidade}. Assisti ao vídeo, respondi o questionário e quero fechar a parceria com a Empório. Podemos conversar sobre os valores?`,
    "",
    `Área: ${answers.area.label}`,
    `Equipe: ${answers.equipe.label}`,
    `Contratos novos por mês: ${answers.contratos.label}`,
    `Investimento mensal em tráfego: ${answers.investimento.label}`,
  ].join("\n");
  $("whatsappBtn").href = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;

  $("backBtn").hidden = true;
  setProgress(QUESTIONS.length + 1);
  track("Lead", { content_name: "quiz_escalaadv", content_category: previdenciario ? "previdenciario" : "outra_area" });
  show("stepQualified", "qualifiedTitle");
});

$("whatsappBtn").addEventListener("click", () => {
  track("Contact", { content_name: "quiz_escalaadv" });
});

renderQuestion(false);
