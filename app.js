const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

document.querySelectorAll("[data-clock]").forEach((el) => {
  el.textContent = new Date().toLocaleTimeString("ru-RU", {
    hour: "2-digit",
    minute: "2-digit",
  });
});

const nav = document.querySelector(".nav");
const menu = document.querySelector(".nav-toggle");
const links = document.querySelector(".nav-links");
if (menu && links) {
  menu.addEventListener("click", () => {
    const open = links.classList.toggle("is-open");
    menu.setAttribute("aria-expanded", open ? "true" : "false");
  });
  links.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => {
      links.classList.remove("is-open");
      menu.setAttribute("aria-expanded", "false");
    });
  });
}
window.addEventListener("scroll", () => {
  nav.classList.toggle("is-stuck", window.scrollY > 8);
}, { passive: true });

const chat = document.querySelector("#chat");
const reply = document.querySelector("#reply");
const caption = document.querySelector("#caption");
const stepper = document.querySelector("#stepper");
const toast = document.querySelector("#toast");

const STEPS = {
  create: ["Меню", "Название", "Анонимность", "Срок", "Вопрос", "Тип", "Варианты", "Публикация"],
  take: ["ID опроса", "Один вариант", "Несколько", "Готово"],
  stats: ["Карточка", "Проценты", "CSV", "Закрытие"],
};

const HELP = "📖 Справка<br><br>• Создать опрос — название, анонимность, срок, вопросы и варианты<br>• Мои опросы — список, статистика, экспорт CSV, закрытие<br>• Пройти опрос — введите ID опроса<br><br>Команды: /start, /create, /my_surveys, /help<br><br>После публикации вы получите ID и ссылку вида:<br>t.me/quizer1bot?start=survey_&lt;ID&gt;";

let token = 0;
let current = "create";
let toastTimer = 0;

function alive(my) {
  return my === token;
}
function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
function esc(value) {
  return String(value).replace(/[&<>]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[ch]));
}
function scrollChat() {
  chat.scrollTo({ top: chat.scrollHeight, behavior: reduce ? "auto" : "smooth" });
}
function addMsg(kind, html) {
  const el = document.createElement("div");
  el.className = `msg msg-${kind}`;
  el.innerHTML = html;
  chat.appendChild(el);
  scrollChat();
  return el;
}
function showToast(text) {
  toast.textContent = text;
  toast.classList.add("is-on");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("is-on"), 1700);
}
function setCaption(text) {
  caption.textContent = text;
}
function setSteps(name, index) {
  stepper.innerHTML = STEPS[name].map((label, i) => {
    const state = i < index ? "is-done" : i === index ? "is-now" : "";
    return `<li class="${state}"><span>${i + 1}</span>${label}</li>`;
  }).join("");
}
function clearPhone() {
  chat.innerHTML = "";
  reply.innerHTML = "";
  reply.hidden = true;
  toast.classList.remove("is-on");
}
function setReply(items, onPick) {
  reply.innerHTML = "";
  reply.hidden = items.length === 0;
  items.forEach((item) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = item.t;
    if (item.wide) button.classList.add("wide");
    button.addEventListener("click", () => onPick(item));
    reply.appendChild(button);
  });
}
function choose(my, items) {
  return new Promise((resolve) => {
    if (!alive(my)) return;
    setReply(items, (item) => {
      if (!alive(my)) return;
      addMsg("user", esc(item.t));
      setReply([]);
      resolve(item.v);
    });
  });
}
async function bot(my, html) {
  if (!alive(my)) return null;
  if (!reduce) {
    const typing = addMsg("bot", '<span class="typing" aria-hidden="true"><i></i><i></i><i></i></span>');
    await wait(420);
    typing.remove();
  }
  if (!alive(my)) return null;
  return addMsg("bot", html);
}
function inlineChoice(my, message, items, mode) {
  return new Promise((resolve) => {
    if (!alive(my) || !message) return;
    const box = document.createElement("div");
    box.className = "inline";
    const selected = new Set();
    items.forEach((item) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = item.t;
      button.addEventListener("click", () => {
        if (!alive(my) || button.disabled) return;
        if (mode === "single") {
          button.classList.add("is-picked");
          box.querySelectorAll("button").forEach((node) => {
            node.disabled = true;
          });
          resolve(item.v);
          return;
        }
        if (selected.has(item.v)) selected.delete(item.v);
        else selected.add(item.v);
        button.classList.toggle("is-on", selected.has(item.v));
        button.textContent = `${selected.has(item.v) ? "✓ " : ""}${item.t}`;
      });
      box.appendChild(button);
    });
    if (mode === "multi") {
      const next = document.createElement("button");
      next.type = "button";
      next.className = "next";
      next.textContent = "Далее";
      next.addEventListener("click", () => {
        if (!selected.size) {
          showToast("Выберите хотя бы один вариант");
          return;
        }
        box.querySelectorAll("button").forEach((node) => {
          node.disabled = true;
        });
        resolve([...selected]);
      });
      box.appendChild(next);
    }
    message.appendChild(box);
    scrollChat();
  });
}

async function flowCreate(my) {
  const presets = [
    { q: "Куда идём?", type: "single", alt: "multiple", options: ["Кофейня", "Парк", "Кино"] },
    { q: "Что взять с собой?", type: "multiple", alt: "single", options: ["Плед", "Термос"] },
    { q: "Во сколько встречаемся?", type: "single", alt: "multiple", options: ["18:00", "19:00"] },
  ];

  pass: while (alive(my)) {
    setSteps("create", 0);
    setCaption("Четыре кнопки главного меню. «Помощь» повторяет справку, остальные открывают свой сценарий.");
    await bot(my, "Привет! Я бот для создания и прохождения опросов.<br>Выберите действие в меню.");
    if (!alive(my)) return;
    const menu = await choose(my, [
      { t: "Создать опрос", v: "create" },
      { t: "Мои опросы", v: "stats" },
      { t: "Пройти опрос", v: "take" },
      { t: "Помощь", v: "help" },
    ]);
    if (!alive(my)) return;
    if (menu === "stats" || menu === "take") {
      startFlow(menu);
      return;
    }
    if (menu === "help") {
      await bot(my, HELP);
      continue;
    }

    setSteps("create", 1);
    setCaption("Название короче двух символов бот не примет и попросит ввести его ещё раз.");
    await bot(my, "Введите название опроса:");
    const title = await choose(my, [
      { t: "Куда пойдём вечером?", v: "Куда пойдём вечером?", wide: true },
      { t: "Отмена", v: "cancel", wide: true },
    ]);
    if (!alive(my)) return;
    if (title === "cancel") {
      await bot(my, "Отменено.");
      continue;
    }

    setSteps("create", 2);
    setCaption("В анонимном опросе имена не попадают ни в статистику, ни в CSV. Сами ответы бот сохраняет.");
    await bot(my, "Сделать опрос анонимным?<br><span class='dim'>При анонимности имена участников не показываются в статистике.</span>");
    const anonPick = await choose(my, [
      { t: "Да", v: "yes" },
      { t: "Нет", v: "no" },
      { t: "Отмена", v: "cancel", wide: true },
    ]);
    if (!alive(my)) return;
    if (anonPick === "cancel") {
      await bot(my, "Отменено.");
      continue;
    }

    setSteps("create", 3);
    setCaption("Срок пишется как ДД.ММ.ГГГГ ЧЧ:ММ и должен быть в будущем. Иначе бот просит дату ещё раз.");
    await bot(my, "Укажите срок закрытия в формате ДД.ММ.ГГГГ ЧЧ:ММ<br>или нажмите «Без ограничения».<br><span class='dim'>Пример: 31.12.2026 23:59</span>");
    const deadline = await choose(my, [
      { t: "31.12.2026 23:59", v: "31.12.2026 23:59", wide: true },
      { t: "Без ограничения", v: "none", wide: true },
      { t: "Отмена", v: "cancel", wide: true },
    ]);
    if (!alive(my)) return;
    if (deadline === "cancel") {
      await bot(my, "Отменено.");
      continue;
    }

    await bot(my, "Черновик опроса создан (ID 42).<br>Введите текст первого вопроса:");
    let count = 0;
    const made = [];
    let publish = false;

    questions: while (alive(my) && count < presets.length) {
      const preset = presets[count];
      setSteps("create", 4);
      setCaption("Черновик уже записан. Если сейчас нажать «Отмена», участники этот опрос пройти не смогут: он останется неопубликованным.");
      const question = await choose(my, [
        { t: preset.q, v: preset.q, wide: true },
        { t: "Отмена", v: "cancel", wide: true },
      ]);
      if (!alive(my)) return;
      if (question === "cancel") {
        await bot(my, "Отменено.");
        break questions;
      }

      setSteps("create", 5);
      setCaption("«Один вариант» — ответ с одного нажатия. «Несколько вариантов» — галочки и отдельная кнопка «Далее».");
      await bot(my, "Выберите тип вопроса:");
      const typeLabels = {
        single: "Один вариант",
        multiple: "Несколько вариантов",
      };
      const pickedType = await choose(my, [
        { t: typeLabels[preset.type], v: preset.type },
        { t: typeLabels[preset.alt], v: preset.alt },
        { t: "Отмена", v: "cancel", wide: true },
      ]);
      if (!alive(my)) return;
      if (pickedType === "cancel") {
        await bot(my, "Отменено.");
        break questions;
      }

      setSteps("create", 6);
      setCaption("Нужно минимум два варианта. Кнопка «Готово» появляется только после второго.");
      await bot(my, "Введите вариант ответа (минимум 2).<br>После двух и более вариантов нажмите «Готово».");
      const options = [];
      while (alive(my)) {
        const buttons = [];
        if (options.length < preset.options.length) {
          buttons.push({ t: preset.options[options.length], v: "add", wide: true });
        }
        if (options.length >= 2) buttons.push({ t: "Готово", v: "done", wide: true });
        buttons.push({ t: "Отмена", v: "cancel", wide: true });
        const option = await choose(my, buttons);
        if (!alive(my)) return;
        if (option === "cancel") {
          await bot(my, "Отменено.");
          break questions;
        }
        if (option === "done") break;
        options.push(preset.options[options.length]);
        await bot(my, `Вариант ${options.length} добавлен. Введите следующий или нажмите «Готово».`);
      }
      if (!alive(my)) return;

      count += 1;
      made.push(`${question} — ${typeLabels[pickedType].toLowerCase()}`);
      setSteps("create", 7);
      setCaption("Вопросов может быть сколько угодно. В демо их три, чтобы сценарий не растягивался.");
      await bot(my, "Добавить ещё вопрос или опубликовать опрос?");
      const moreButtons = [];
      if (count < presets.length) moreButtons.push({ t: "Ещё вопрос", v: "more" });
      moreButtons.push({ t: "Опубликовать", v: "pub" });
      moreButtons.push({ t: "Отмена", v: "cancel", wide: true });
      const more = await choose(my, moreButtons);
      if (!alive(my)) return;
      if (more === "cancel") {
        await bot(my, "Отменено.");
        break questions;
      }
      if (more === "more") {
        await bot(my, "Введите текст следующего вопроса:");
        continue;
      }

      const when = deadline === "none" ? "без ограничения" : deadline;
      await bot(my, `✅ Опрос «${esc(title)}» опубликован!<br><br>ID: <b>42</b><br>Ссылка для участников:<br><span class="link">t.me/quizer1bot?start=survey_42</span><br><br>Анонимный: ${anonPick === "yes" ? "да" : "нет"}<br>Срок: ${esc(when)}<br>Вопросов: ${count}<br><span class="dim">${made.map(esc).join("<br>")}</span><br><br>Участники могут пройти опрос по ссылке или через «Пройти опрос».`);
      setCaption("Ссылка открывает бота quiz — @quizer1bot. Статус опроса становится published.");
      publish = true;
      const again = await choose(my, [
        { t: "Создать ещё", v: "again", wide: true },
        { t: "Как отвечают", v: "take", wide: true },
      ]);
      if (!alive(my)) return;
      if (again === "take") {
        startFlow("take");
        return;
      }
      break questions;
    }
    if (!publish && alive(my)) continue pass;
  }
}

async function flowTake(my) {
  let passed = false;
  while (alive(my)) {
    setSteps("take", 0);
    setCaption("Номер должен быть числом. Та же анкета открывается ссылкой start=survey_ID, без ручного ввода.");
    await bot(my, "Введите ID опроса:");
    const id = await choose(my, [
      { t: "42", v: "42" },
      { t: "7", v: "7" },
      { t: "Отмена", v: "cancel", wide: true },
    ]);
    if (!alive(my)) return;
    if (id === "cancel") {
      await bot(my, "Отменено.");
      continue;
    }
    if (id === "7") {
      await bot(my, "Опрос с таким ID не найден.");
      continue;
    }
    if (passed) {
      await bot(my, "Вы уже проходили этот опрос.");
      continue;
    }

    setSteps("take", 1);
    setCaption("Перед вопросами бот проверяет публикацию, срок, закрытие автором и то, что вы ещё не отвечали.");
    await bot(my, "Опрос «Куда пойдём вечером?»<br>Вопросов: 2<br>Не анонимный");
    const first = await bot(my, "Вопрос 1/2<br><br>Куда идём?");
    await inlineChoice(my, first, [
      { t: "Кофейня", v: "Кофейня" },
      { t: "Парк", v: "Парк" },
      { t: "Кино", v: "Кино" },
    ], "single");
    if (!alive(my)) return;
    showToast("Ответ принят");

    setSteps("take", 2);
    setCaption("Повторное нажатие снимает галочку. «Далее» без единого варианта бот не пропускает.");
    const second = await bot(my, "Вопрос 2/2<br><br>Что взять с собой?<br><span class='dim'>Можно выбрать несколько, затем «Далее».</span>");
    await inlineChoice(my, second, [
      { t: "Плед", v: "Плед" },
      { t: "Термос", v: "Термос" },
    ], "multi");
    if (!alive(my)) return;

    passed = true;
    setSteps("take", 3);
    setCaption("Ответ записывается один раз. Тот же человек не сможет пройти опрос снова.");
    await bot(my, "Спасибо! Ваши ответы сохранены.");
    const next = await choose(my, [
      { t: "Пройти снова", v: "again", wide: true },
      { t: "К статистике", v: "stats", wide: true },
    ]);
    if (!alive(my)) return;
    if (next === "stats") {
      startFlow("stats");
      return;
    }
  }
}

async function flowStats(my) {
  setSteps("stats", 0);
  setCaption("В списке только опросы этого автора: название, ID, статус, анонимность, срок и число прохождений.");
  await bot(my, "Ваши опросы:");
  const card = await bot(my, "📋 «Куда пойдём вечером?»<br>ID: 42<br>Статус: <b class='st'>published</b><br>Анонимный: нет<br>Срок: без ограничения<br>Прохождений: 25");
  if (!alive(my) || !card) return;

  const actions = document.createElement("div");
  actions.className = "inline";
  const row = document.createElement("div");
  row.className = "inline-row";
  let busy = false;

  function actionButton(label, wide) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    (wide ? actions : row).appendChild(button);
    return button;
  }

  const statsBtn = actionButton("Статистика");
  const exportBtn = actionButton("Экспорт CSV");
  actions.appendChild(row);
  const closeBtn = actionButton("Закрыть опрос", true);
  card.appendChild(actions);
  scrollChat();

  statsBtn.addEventListener("click", async () => {
    if (!alive(my) || statsBtn.disabled || busy) return;
    busy = true;
    statsBtn.disabled = true;
    setSteps("stats", 1);
    setCaption("Процент — доля прохождений, где выбрали вариант. У вопроса с несколькими ответами сумма может превысить 100%.");
    await bot(my, "📊 Статистика: «Куда пойдём вечером?» (ID 42)<br>Статус: published<br>Анонимный: нет<br>Прохождений: 25");
    const bars = await bot(my, "❓ Куда идём?");
    if (!bars || !alive(my)) return;
    bars.insertAdjacentHTML("beforeend", `
      <div class="bar"><span style="--p:48%">Кофейня</span><em>12 · 48%</em><i></i></div>
      <div class="bar"><span style="--p:32%">Парк</span><em>8 · 32%</em><i></i></div>
      <div class="bar"><span style="--p:20%">Кино</span><em>5 · 20%</em><i></i></div>`);
    await bot(my, "❓ Что взять с собой?");
    const multi = await bot(my, "");
    if (!multi || !alive(my)) return;
    multi.innerHTML = `❓ Что взять с собой?
      <div class="bar"><span style="--p:60%">Плед</span><em>15 · 60%</em><i></i></div>
      <div class="bar"><span style="--p:40%">Термос</span><em>10 · 40%</em><i></i></div>`;
    await bot(my, "Участники:<br>— Анна (@anna)<br>— Марк<br><span class='dim'>В анонимном опросе этого списка нет: бот пишет, что имена скрыты.</span>");
    busy = false;
  });

  exportBtn.addEventListener("click", async () => {
    if (!alive(my) || exportBtn.disabled || busy) return;
    busy = true;
    exportBtn.disabled = true;
    setSteps("stats", 2);
    setCaption("Файл называется survey_ID_results.csv. В строке — прохождение, вопрос и выбранные варианты. Имя есть только если опрос не анонимный.");
    const file = await bot(my, "Экспорт результатов опроса ID 42");
    if (!file || !alive(my)) return;
    file.insertAdjacentHTML("beforeend", `
      <div class="file">
        <span>CSV</span>
        <div><strong>survey_42_results.csv</strong><small>вопрос · тип · ответ</small></div>
      </div>`);
    scrollChat();
    busy = false;
  });

  closeBtn.addEventListener("click", async () => {
    if (!alive(my) || closeBtn.disabled || busy) return;
    busy = true;
    closeBtn.disabled = true;
    setSteps("stats", 3);
    setCaption("Статус становится closed. Новая попытка пройти опрос получит ответ «Опрос закрыт автором».");
    const mark = card.querySelector(".st");
    if (mark) {
      mark.textContent = "closed";
      mark.classList.add("st-closed");
    }
    showToast("Опрос закрыт");
    await bot(my, "Опрос «Куда пойдём вечером?» (ID 42) закрыт. Новые прохождения недоступны.");
    busy = false;
  });
}

function startFlow(name) {
  current = name;
  token += 1;
  const my = token;
  document.querySelectorAll("[data-scene-tab]").forEach((tab) => {
    const on = tab.dataset.sceneTab === name;
    tab.classList.toggle("is-on", on);
    tab.setAttribute("aria-selected", on ? "true" : "false");
  });
  clearPhone();
  const runners = { create: flowCreate, take: flowTake, stats: flowStats };
  runners[name](my);
}

document.querySelectorAll("[data-scene-tab]").forEach((tab) => {
  tab.addEventListener("click", () => startFlow(tab.dataset.sceneTab));
});
document.querySelector("#replay").addEventListener("click", () => startFlow(current));
startFlow("create");
