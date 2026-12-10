/* ============================================================
   CONFIGURAÇÃO — é só mexer aqui
   ============================================================ */
const CONFIG = {
  // Endereço do vídeo vertical (.mp4). Vazio = mostra "Vídeo em produção".
  // Pode ser um arquivo nesta pasta ("video.mp4") ou um link direto de MP4.
  videoSrc: "",

  // Imagem mostrada antes do vídeo carregar (opcional).
  poster: "",

  // Quando o botão aparece:
  // - buttonAtSeconds: minuto exato em segundos (ex.: 7 min 30 s = 450). Tem prioridade.
  // - se ficar null, usa buttonBeforeEndSeconds (60 = falta 1 minuto para acabar).
  buttonAtSeconds: null,
  buttonBeforeEndSeconds: 60,

  whatsappNumber: "5586995006787",

  // PROVISÓRIA — a frase padrão ainda vai ser definida.
  whatsappMessage:
    "Oi! Assisti ao vídeo completo e entendi como o método funciona. " +
    "Tenho certeza de que é o que meu escritório precisa e quero entrar na parceria. " +
    "Podemos conversar sobre os valores?",

  buttonLabel: "Quero fechar minha parceria",

  // Quem já liberou o botão uma vez vê ele direto ao voltar.
  storageKey: "escalaadv_botao_liberado",
};

/* ============================================================ */

const video = document.getElementById("vsl");
const placeholder = document.getElementById("placeholder");
const soundOverlay = document.getElementById("soundOverlay");
const pauseOverlay = document.getElementById("pauseOverlay");
const progressBar = document.getElementById("progressBar");
const cta = document.getElementById("cta");
const whatsappBtn = document.getElementById("whatsappBtn");
const whatsappLabel = document.getElementById("whatsappLabel");

let started = false; // já tocou com som
let unlocked = false;

function track(event, params, custom) {
  if (typeof window.fbq !== "function") return;
  window.fbq(custom ? "trackCustom" : "track", event, params || {});
}

function storageGet() {
  try { return localStorage.getItem(CONFIG.storageKey) === "1"; } catch (e) { return false; }
}
function storageSet() {
  try { localStorage.setItem(CONFIG.storageKey, "1"); } catch (e) { /* modo anônimo etc. */ }
}

function unlockAt() {
  if (typeof CONFIG.buttonAtSeconds === "number") return CONFIG.buttonAtSeconds;
  if (!isFinite(video.duration) || video.duration <= 0) return Infinity;
  return Math.max(0, video.duration - CONFIG.buttonBeforeEndSeconds);
}

function showButton(fromWatching) {
  if (unlocked) return;
  unlocked = true;
  cta.hidden = false;
  if (fromWatching) {
    storageSet();
    track("BotaoLiberado", { segundo: Math.round(video.currentTime) }, true);
  }
}

// Link e texto do botão
whatsappLabel.textContent = CONFIG.buttonLabel;
whatsappBtn.href =
  "https://wa.me/" + CONFIG.whatsappNumber + "?text=" + encodeURIComponent(CONFIG.whatsappMessage);
whatsappBtn.addEventListener("click", () => {
  track("Contact", { content_name: "escalaadv" });
});

if (storageGet()) showButton(false);

if (!CONFIG.videoSrc) {
  // Ainda sem vídeo
  video.hidden = true;
  placeholder.hidden = false;
} else {
  if (CONFIG.poster) video.poster = CONFIG.poster;
  video.src = CONFIG.videoSrc;
  video.muted = true;

  // Autoplay sem som com o convite para ouvir
  const tryAutoplay = video.play();
  if (tryAutoplay && tryAutoplay.catch) {
    tryAutoplay.catch(() => { /* navegador bloqueou: o overlay continua pedindo o toque */ });
  }
  soundOverlay.hidden = false;

  soundOverlay.addEventListener("click", () => {
    started = true;
    soundOverlay.hidden = true;
    video.currentTime = 0;
    video.muted = false;
    video.play();
    track("VideoIniciado", {}, true);
  });

  // Toque no vídeo pausa; toque no overlay retoma
  video.addEventListener("click", () => {
    if (started && !video.paused) video.pause();
  });
  pauseOverlay.addEventListener("click", () => video.play());

  video.addEventListener("pause", () => {
    if (started && !video.ended) pauseOverlay.hidden = false;
  });
  video.addEventListener("play", () => { pauseOverlay.hidden = true; });

  video.addEventListener("timeupdate", () => {
    if (isFinite(video.duration) && video.duration > 0) {
      progressBar.style.width = (video.currentTime / video.duration) * 100 + "%";
    }
    // Só conta o tempo assistido com som (depois do toque)
    if (started && video.currentTime >= unlockAt()) showButton(true);
  });

  video.addEventListener("ended", () => {
    if (started) {
      showButton(true);
      track("VideoConcluido", {}, true);
    }
  });

  // Ao sair da página, pausa; ao voltar, a pessoa toca para continuar
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && started) video.pause();
  });
}
