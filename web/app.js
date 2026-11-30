
"use strict";

/* SHIVORA — Interactive prototype */

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => document.querySelectorAll(selector);

const commandInput = $("#commandInput");
const sendButton = $("#sendButton");
const responseArea = $("#responseArea");
const core = $(".core");
const coreLabel = $(".core-label-bottom");

/* Date */

$("#today").textContent = new Intl.DateTimeFormat("en-IN", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric"
}).format(new Date());

/* Particle environment */

const canvas = $("#particleCanvas");
const ctx = canvas.getContext("2d");

let particles = [];
let animationFrame;

function resizeCanvas() {
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = window.innerWidth * ratio;
  canvas.height = window.innerHeight * ratio;
  canvas.style.width = `${window.innerWidth}px`;
  canvas.style.height = `${window.innerHeight}px`;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);

  particles = Array.from(
    { length: Math.min(75, Math.floor(window.innerWidth / 16)) },
    () => ({
      x: Math.random() * window.innerWidth,
      y: Math.random() * window.innerHeight,
      radius: Math.random() * 1.4 + 0.3,
      speed: Math.random() * 0.25 + 0.08,
      opacity: Math.random() * 0.45 + 0.1
    })
  );
}

function animateParticles() {
  ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

  particles.forEach((particle) => {
    particle.y -= particle.speed;

    if (particle.y < -5) {
      particle.y = window.innerHeight + 5;
      particle.x = Math.random() * window.innerWidth;
    }

    ctx.beginPath();
    ctx.arc(
      particle.x,
      particle.y,
      particle.radius,
      0,
      Math.PI * 2
    );

    ctx.fillStyle = `rgba(119, 213, 255, ${particle.opacity})`;
    ctx.fill();
  });

  animationFrame = requestAnimationFrame(animateParticles);
}

resizeCanvas();
animateParticles();

window.addEventListener("resize", resizeCanvas);

/* Local user context */

const STORAGE_KEY = "shivora_user_context";

function loadContext() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {
      goals: [],
      memories: []
    };
  } catch {
    return { goals: [], memories: [] };
  }
}

function saveContext(context) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(context));
}

/* Interface state */

function setCoreState(state) {
  if (!core || !coreLabel) return;

  core.classList.remove("thinking", "responding");

  if (state === "thinking") {
    core.classList.add("thinking");
    coreLabel.textContent = "PROCESSING REQUEST";
  } else if (state === "responding") {
    core.classList.add("responding");
    coreLabel.textContent = "RESPONSE GENERATED";
  } else {
    coreLabel.textContent = "READY TO CONNECT";
  }
}

function showResponse(title, content) {
  responseArea.replaceChildren();

  const heading = document.createElement("strong");
  heading.textContent = title;

  const body = document.createElement("div");
  body.style.marginTop = "9px";
  body.textContent = content;

  responseArea.append(heading, body);
  responseArea.classList.add("visible");
  responseArea.scrollIntoView({
    behavior: "smooth",
    block: "nearest"
  });
}

/* Request understanding — local prototype rules */

function understandRequest(rawText) {
  const text = rawText.toLowerCase();

  if (
    text.includes("gate") ||
    text.includes("study plan") ||
    text.includes("revision") ||
    text.includes("timetable")
  ) {
    return {
      type: "study",
      title: "Your learning pathway",
      content:
        "Let's turn your preparation into a structured routine.\n\n" +
        "1. Choose one subject and define a measurable topic target.\n" +
        "2. Study the core concepts before attempting questions.\n" +
        "3. Solve previous-year questions and record mistakes.\n" +
        "4. Revise difficult concepts using active recall.\n" +
        "5. Take a timed test and analyse your performance.\n\n" +
        "This is a starter framework, not a personalised timetable yet. " +
        "Tell SHIVORA your exam date and available daily study hours to refine it."
    };
  }

  if (
    text.includes("explain") ||
    text.includes("concept") ||
    text.includes("understand") ||
    text.includes("teach me")
  ) {
    return {
      type: "concept",
      title: "Let's understand it properly",
      content:
        "SHIVORA's learning workflow:\n\n" +
        "1. Identify the exact concept.\n" +
        "2. Break it into smaller ideas.\n" +
        "3. Connect the theory to a practical example.\n" +
        "4. Test your understanding with questions.\n\n" +
        "Which exact concept or topic should we explore?"
    };
  }

  if (
    text.includes("goal") ||
    text.includes("achieve") ||
    text.includes("this week") ||
    text.includes("target")
  ) {
    return {
      type: "goal",
      title: "Let's define your next milestone",
      content:
        "A useful goal needs three things:\n\n" +
        "1. A clear outcome.\n" +
        "2. A deadline.\n" +
        "3. A measurable next action.\n\n" +
        "Write your goal in the format: I want to achieve [outcome] by [date]. " +
        "You can then save it in your personal goals."
    };
  }

  if (
    text.includes("remember") ||
    text.includes("memory") ||
    text.includes("my preferences")
  ) {
    return {
      type: "memory",
      title: "Your personal context",
      content:
        "SHIVORA can store information you explicitly choose to save in this browser. " +
        "Your local prototype memory is available in the True Mirror section. " +
        "No cloud synchronisation is implemented yet."
    };
  }

  return {
    type: "general",
    title: "Let's clarify your intention",
    content:
      "I have received your request. This prototype currently supports " +
      "basic local workflows for study planning, concept learning, goals and memory. " +
      "It does not yet use a live AI model. Try one of those workflows or make your request more specific."
  };
}

/* Command execution */

function processCommand() {
  const text = commandInput.value.trim();

  if (!text) {
    showResponse("A little more context is needed", "Type or dictate what you want SHIVORA to help you accomplish.");
    commandInput.focus();
    return;
  }

  sendButton.disabled = true;
  sendButton.querySelector("span").textContent = "PROCESSING";
  setCoreState("thinking");

  window.setTimeout(() => {
    const result = understandRequest(text);

    setCoreState("responding");
    showResponse(result.title, result.content);

    if (result.type === "goal") {
      const context = loadContext();

      if (!context.goals.includes(text)) {
        context.goals.push(text);
        saveContext(context);
      }
    }

    sendButton.disabled = false;
    sendButton.querySelector("span").textContent = "INITIATE";

    window.setTimeout(() => setCoreState("ready"), 2500);
  }, 650);
}

sendButton.addEventListener("click", processCommand);

commandInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    processCommand();
  }
});

/* Suggested commands */

$$(".suggestion-chip").forEach((button) => {
  button.addEventListener("click", () => {
    commandInput.value = button.dataset.prompt;
    commandInput.focus();
    commandInput.scrollIntoView({
      behavior: "smooth",
      block: "center"
    });
  });
});

/* Navigation */

const pageNames = {
  home: "COMMAND CENTRE",
  mentor: "LEARNING INTELLIGENCE",
  goals: "GOALS & EVOLUTION",
  memory: "TRUE MIRROR",
  horizon: "WORLD CONNECT"
};

function navigate(view) {
  if (!pageNames[view]) return;

  $$(".nav-link").forEach((link) => {
    link.classList.toggle("active", link.dataset.view === view);
  });

  $(".current-page").textContent = pageNames[view];

  if (view === "home") {
    $(".hero-section").scrollIntoView({ behavior: "smooth" });
    return;
  }

  const context = loadContext();

  const sections = {
    mentor: [
      "Learning intelligence",
      "Choose a subject, ask a question or practise a difficult concept. The current prototype provides structured learning workflows, not live AI tutoring."
    ],
    goals: [
      "Your goals",
      context.goals.length
        ? context.goals.map((goal, index) => `${index + 1}. ${goal}`).join("\n")
        : "You haven't saved a goal yet. Tell SHIVORA what you want to achieve."
    ],
    memory: [
      "True Mirror — local memory",
      context.memories.length
        ? context.memories.join("\n")
        : "Your saved personal context will appear here. Memory is currently stored only in this browser."
    ],
    horizon: [
      "World Connect",
      "This module is planned for relevant technology developments and opportunities. Live research and external data connections are not implemented yet."
    ]
  };

  const [title, content] = sections[view];
  showResponse(title, content);
}

$$("[data-view]").forEach((element) => {
  element.addEventListener("click", () => {
    navigate(element.dataset.view);
  });
});

/* Settings */

$("#settingsButton").addEventListener("click", () => {
  showResponse(
    "Privacy & prototype settings",
    "This prototype stores goals locally in your browser. It does not currently sync data to a server. Clear this browser's SHIVORA data using the control below."
  );

  const clearButton = document.createElement("button");
  clearButton.textContent = "Clear local SHIVORA data";
  clearButton.style.cssText =
    "margin-top:14px;padding:10px 13px;border-radius:8px;" +
    "border:1px solid rgba(101,231,255,.35);background:transparent;" +
    "color:#65e7ff;cursor:pointer;";

  clearButton.addEventListener("click", () => {
    localStorage.removeItem(STORAGE_KEY);
    showResponse("Local data cleared", "Your locally stored SHIVORA goals and memory have been cleared.");
  });

  responseArea.append(clearButton);
});

/* Initial state */

setCoreState("ready");
