(() => {
  "use strict";

  const STORAGE_KEY = "py-nav-progress-v1";
  const QUIZ_KEY = "py-nav-quiz-best-v1";
  const BASE_TITLE = "Python Навигатор — практическое руководство";
  const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

  const esc = (value) => String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[char]));

  const inline = (text) => esc(text)
    .replace(/\[\[(.+?)\]\]/g, "<code>$1</code>")
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");

  const plural = (n, forms) => {
    const mod10 = n % 10;
    const mod100 = n % 100;
    if (mod10 === 1 && mod100 !== 11) return forms[0];
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return forms[1];
    return forms[2];
  };

  const pad = (n) => String(n).padStart(2, "0");

  /* ---------- Course model ---------- */

  const modules = window.PY_MODULES || [];
  const lessons = [];
  const lessonMap = new Map();

  modules.forEach((module, moduleIndex) => {
    module.number = moduleIndex + 1;
    module.lessons.forEach((lesson) => {
      lesson.moduleId = module.id;
      lesson.moduleTitle = module.title;
      lesson.moduleNumber = module.number;
      lesson.number = lessons.length + 1;
      lessons.push(lesson);
      lessonMap.set(lesson.id, lesson);
    });
  });

  const loadRead = () => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return new Set(Array.isArray(parsed) ? parsed.filter((id) => typeof id === "string" && lessonMap.has(id)) : []);
    } catch (error) {
      return new Set();
    }
  };

  const saveRead = () => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(readSet)));
    } catch (error) {
      /* localStorage может быть недоступен — курс продолжит работать без сохранения */
    }
  };

  let readSet = loadRead();
  let currentLesson = null;

  const moduleLessons = (module) => module.lessons;
  const moduleMinutes = (module) => module.lessons.reduce((sum, lesson) => sum + lesson.minutes, 0);

  /* ---------- Program list ---------- */

  const programContainer = $("#program-modules");
  const searchInput = $("#lesson-search");
  const searchEmpty = $("#search-empty");

  function renderProgram() {
    if (!programContainer) return;

    programContainer.innerHTML = modules.map((module) => {
      const moduleLessonsList = moduleLessons(module);
      const readCount = moduleLessonsList.filter((lesson) => readSet.has(lesson.id)).length;
      const percent = moduleLessonsList.length ? Math.round((readCount / moduleLessonsList.length) * 100) : 0;

      const rows = moduleLessonsList.map((lesson) => {
        const read = readSet.has(lesson.id);
        return `
          <div class="lesson-row${read ? " is-read" : ""}" data-lesson-row="${lesson.id}">
            <a class="lesson-main" href="#/lesson/${lesson.id}">
              <span class="lesson-index">${pad(lesson.number)}</span>
              <span class="lesson-title">${esc(lesson.title)}</span>
            </a>
            <span class="lesson-min">${lesson.minutes} мин</span>
            <button class="read-btn" type="button" data-read="${lesson.id}" aria-pressed="${read}"
              aria-label="${read ? "Снять отметку с" : "Отметить прочитанным"} «${esc(lesson.title)}»" title="${read ? "Снять отметку" : "Отметить прочитанным"}">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.2 4.2L19 6.8"></path></svg>
            </button>
          </div>`;
      }).join("");

      return `
        <section class="module-card" data-module="${module.id}"
          data-module-search="${esc(`${module.title} ${module.summary}`.toLowerCase())}">
          <div class="module-head">
            <span class="module-num" aria-hidden="true">${pad(module.number)}</span>
            <div class="module-title">
              <h3>${esc(module.title)}</h3>
              <p>${esc(module.summary)}</p>
            </div>
            <div class="module-meta">
              <b>${moduleLessonsList.length} ${plural(moduleLessonsList.length, ["урок", "урока", "уроков"])}</b>
              <span>${moduleMinutes(module)} мин</span>
            </div>
          </div>
          <div class="module-bar${percent === 100 ? " is-complete" : ""}" role="progressbar"
            aria-label="Прогресс модуля «${esc(module.title)}»" aria-valuenow="${percent}" aria-valuemin="0" aria-valuemax="100">
            <i style="width:${percent}%"></i>
          </div>
          <div class="lesson-list">${rows}</div>
        </section>`;
    }).join("");

    applySearch();
  }

  function applySearch() {
    if (!searchInput || !programContainer || !searchEmpty) return;
    const query = searchInput.value.trim().toLowerCase();
    let visibleModules = 0;

    $$(".module-card", programContainer).forEach((card) => {
      const moduleMatches = Boolean(query) && card.dataset.moduleSearch.includes(query);
      let visibleLessons = 0;

      $$(".lesson-row", card).forEach((row) => {
        const matches = !query || moduleMatches || rowMatches(row, query);
        row.hidden = !matches;
        if (matches) visibleLessons += 1;
      });

      card.hidden = Boolean(query) && visibleLessons === 0;
      if (visibleLessons > 0) visibleModules += 1;
    });

    searchEmpty.hidden = !(query && visibleModules === 0);
  }

  function rowMatches(row, query) {
    const lesson = lessonMap.get(row.dataset.lessonRow);
    if (!lesson) return false;
    return `${lesson.title} ${lesson.lead} ${lesson.moduleTitle}`.toLowerCase().includes(query);
  }

  function updateStats() {
    const total = lessons.length;
    const read = readSet.size;
    const percent = total ? Math.round((read / total) * 100) : 0;

    const modulesEl = $("#stat-modules");
    const lessonsEl = $("#stat-lessons");
    const progressEl = $("#stat-progress");
    if (modulesEl) modulesEl.textContent = String(modules.length);
    if (lessonsEl) lessonsEl.textContent = String(total);
    if (progressEl) progressEl.textContent = `${percent}%`;

    const label = $("#progress-label");
    if (label) label.textContent = `Прочитано ${read} из ${total}`;
    const bar = $("#progress-bar");
    if (bar) bar.style.width = `${percent}%`;
  }

  function refreshProgramRow(id) {
    if (!programContainer) return;
    const row = programContainer.querySelector(`[data-lesson-row="${id}"]`);
    if (!row) return;
    const read = readSet.has(id);
    row.classList.toggle("is-read", read);
    const button = row.querySelector("[data-read]");
    if (!button) return;
    const lesson = lessonMap.get(id);
    button.setAttribute("aria-pressed", String(read));
    button.setAttribute("aria-label", `${read ? "Снять отметку с" : "Отметить прочитанным"} «${lesson.title}»`);
    button.title = read ? "Снять отметку" : "Отметить прочитанным";
    const card = row.closest(".module-card");
    if (!card) return;
    const module = modules.find((item) => item.id === card.dataset.module);
    if (!module) return;
    const done = module.lessons.filter((item) => readSet.has(item.id)).length;
    const percent = module.lessons.length ? Math.round((done / module.lessons.length) * 100) : 0;
    const bar = card.querySelector(".module-bar");
    if (!bar) return;
    bar.setAttribute("aria-valuenow", String(percent));
    bar.classList.toggle("is-complete", percent === 100);
    const fill = bar.querySelector("i");
    if (fill) fill.style.width = `${percent}%`;
  }

  function toggleRead(id) {
    if (!lessonMap.has(id)) return;
    if (readSet.has(id)) readSet.delete(id);
    else readSet.add(id);
    saveRead();
    updateStats();
    refreshProgramRow(id);
    if (currentLesson) {
      renderSidebar();
      updateDoneButton();
    }
  }

  /* ---------- Demo window ---------- */

  const DEMO = {
    repl: {
      title: "python — интерактивный режим",
      note: "REPL выполняет команду сразу после Enter. Удобно проверять идеи, но программы сохраняют в файлах .py.",
      lines: [
        `<span class="d-prompt">&gt;&gt;&gt;</span> 2 + 2`,
        `<span class="d-out" style="padding-left:26px">4</span>`,
        `<span class="d-prompt">&gt;&gt;&gt;</span> name = <span class="d-str">"Python"</span>`,
        `<span class="d-prompt">&gt;&gt;&gt;</span> len(name)`,
        `<span class="d-out" style="padding-left:26px">6</span>`,
        `<span class="d-prompt">&gt;&gt;&gt;</span> [x * x <span class="d-key">for</span> x <span class="d-key">in</span> range(4)]`,
        `<span class="d-out" style="padding-left:26px">[0, 1, 4, 9]</span>`
      ]
    },
    script: {
      title: "python total.py — запуск скрипта",
      note: "Файл выполняется сверху вниз. Результат работы программы выводится в терминал.",
      lines: [
        `<span class="d-comment"># total.py</span>`,
        `prices = [199, 349, 450]`,
        `total = sum(prices)`,
        `print(<span class="d-str">f"Итого: {total} ₽"</span>)`,
        `<span class="d-gap"></span>`,
        `<span class="d-dim">$ python total.py</span>`,
        `<span class="d-ok">Итого: 998 ₽</span>`
      ]
    },
    error: {
      title: "python — traceback",
      note: "ValueError означает, что значение не подходит для операции. Читайте последнюю строку — в ней суть проблемы.",
      lines: [
        `<span class="d-prompt">&gt;&gt;&gt;</span> int(<span class="d-str">"двенадцать"</span>)`,
        `<span class="d-err">Traceback (most recent call last):</span>`,
        `<span class="d-dim">  File "&lt;stdin&gt;", line 1, in &lt;module&gt;</span>`,
        `<span class="d-err">ValueError</span>: invalid literal for int() with base 10: <span class="d-str">'двенадцать'</span>`,
        `<span class="d-gap"></span>`,
        `<span class="d-ok">Подсказка:</span> <span class="d-dim">int() принимает только строку с числом.</span>`
      ]
    }
  };

  function showDemo(key) {
    const demo = DEMO[key];
    if (!demo) return;
    const content = $("#demo-content");
    const title = $("#demo-window");
    const note = $("#demo-note");
    if (content) content.innerHTML = demo.lines.map((line) => `<div>${line}</div>`).join("");
    if (title) title.textContent = demo.title;
    if (note) note.textContent = demo.note;
    $$("#demo-tabs button").forEach((button) => {
      button.setAttribute("aria-selected", String(button.dataset.demo === key));
    });
  }

  /* ---------- Sandbox ---------- */

  const EXAMPLES = {
    hello: `print("Привет, Python!")

name = "Мир"
for _ in range(3):
    print(f"Привет, {name}!")

squares = [n ** 2 for n in range(1, 4)]
print(squares)`,
    strings: `name = "Аня"
age = 14
score = 4.75

print(f"{name}, {age} лет")
print(f"Балл: {score:.1f}")
print("Python"[::-1])
print("  пробелы  ".strip().upper())`,
    loops: `total = 0

for number in range(1, 11):
    if number % 2 == 0:
        total += number

print("Сумма чётных от 1 до 10:", total)

count = 3
while count > 0:
    print("Старт через", count)
    count -= 1
print("Поехали!")`,
    dict: `student = {
    "name": "Аня",
    "age": 14,
    "scores": [5, 4, 5]
}

print(student["name"])
student["city"] = "Москва"

for key, value in student.items():
    print(f"{key}: {value}")

print("Средний балл:", sum(student["scores"]) / len(student["scores"]))`,
    functions: `def greet(name, greeting="Привет"):
    return f"{greeting}, {name}!"

def average(numbers):
    return sum(numbers) / len(numbers)

print(greet("Аня"))
print(greet("Борис", "Добрый день"))
print("Среднее:", average([4, 5, 3, 5]))

double = lambda x: x * 2
print("Удвоенное:", double(7))`,
    errors: `try:
    number = int("двенадцать")
except ValueError:
    print("Это не число — сработал except")

def safe_int(text):
    try:
        return int(text)
    except ValueError:
        return None

print(safe_int("42"))
print(safe_int("abc"))`
  };

  let pyodidePromise = null;

  function setRunStatus(kind, text) {
    const status = $("#run-status");
    if (!status) return;
    status.className = `run-status${kind ? ` is-${kind}` : ""}`;
    status.innerHTML = `<i></i> ${esc(text)}`;
  }

  function setOutput(html) {
    const output = $("#code-output");
    if (output) output.innerHTML = html;
  }

  function loadPyodideRuntime() {
    if (pyodidePromise) return pyodidePromise;

    pyodidePromise = (async () => {
      if (!window.loadPyodide) {
        await new Promise((resolve, reject) => {
          const script = document.createElement("script");
          script.src = "https://cdn.jsdelivr.net/pyodide/v0.26.4/full/pyodide.js";
          script.crossOrigin = "anonymous";
          script.onload = resolve;
          script.onerror = () => reject(new Error("Не удалось загрузить Pyodide. Проверьте подключение к интернету."));
          document.head.appendChild(script);
        });
      }
      return window.loadPyodide({
        indexURL: "https://cdn.jsdelivr.net/pyodide/v0.26.4/full/"
      });
    })().catch((error) => {
      pyodidePromise = null;
      throw error;
    });

    return pyodidePromise;
  }

  function formatPyError(error) {
    const text = String(error && error.message ? error.message : error).trim();
    const marker = text.indexOf('File "<exec>"');
    if (marker === -1) return text;
    const lineStart = text.lastIndexOf("\n", marker);
    return `Traceback (most recent call last):${text.slice(lineStart)}`;
  }

  async function runCode() {
    const editor = $("#code-input");
    const button = $("#run-code");
    if (!editor || !button) return;

    const code = editor.value;
    if (!code.trim()) {
      setOutput('<span class="out-muted">Введите код — и нажмите «Запустить».</span>');
      setRunStatus("", "Пустой код");
      return;
    }

    button.disabled = true;
    const buffer = { text: "" };
    const write = (text) => {
      buffer.text += text;
      const output = $("#code-output");
      if (output) output.textContent = buffer.text;
    };

    setOutput('<span class="out-muted">Запуск…</span>');
    setRunStatus("loading", "Загрузка Python…");

    try {
      const pyodide = await loadPyodideRuntime();
      pyodide.setStdout({ batched: (text) => write(`${text}\n`) });
      pyodide.setStderr({ batched: (text) => write(`${text}\n`) });

      setRunStatus("loading", "Выполняется…");
      const result = await pyodide.runPythonAsync(code);

      if (result !== undefined && result !== null) {
        try {
          write(`${buffer.text ? "\n" : ""}→ ${String(result)}\n`);
        } catch (error) {
          /* результат не удалось привести к строке — пропускаем */
        }
      }

      if (!buffer.text) buffer.text = "(код выполнен без вывода)\n";
      const output = $("#code-output");
      if (output) output.textContent = buffer.text;
      setRunStatus("ok", "Готово");
    } catch (error) {
      const message = formatPyError(error);
      const output = $("#code-output");
      if (output) output.textContent = `${buffer.text}${buffer.text ? "\n" : ""}${message}`;
      setRunStatus("error", "Ошибка");
    } finally {
      button.disabled = false;
    }
  }

  function setupSandbox() {
    const editor = $("#code-input");
    const select = $("#example-select");
    const reset = $("#sandbox-reset");
    const run = $("#run-code");
    if (!editor) return;

    editor.value = EXAMPLES.hello;

    if (select) {
      select.addEventListener("change", () => {
        editor.value = EXAMPLES[select.value] || EXAMPLES.hello;
        setOutput('<span class="out-muted">Код загружен. Нажмите «Запустить».</span>');
        setRunStatus("", "Не запускалось");
      });
    }

    if (reset) {
      reset.addEventListener("click", () => {
        editor.value = EXAMPLES.hello;
        if (select) select.value = "hello";
        setOutput('<span class="out-muted">Здесь появится результат выполнения кода.</span>');
        setRunStatus("", "Не запускалось");
      });
    }

    if (run) run.addEventListener("click", runCode);

    editor.addEventListener("keydown", (event) => {
      if (event.key === "Tab") {
        event.preventDefault();
        const start = editor.selectionStart;
        const end = editor.selectionEnd;
        editor.value = `${editor.value.slice(0, start)}    ${editor.value.slice(end)}`;
        editor.selectionStart = editor.selectionEnd = start + 4;
      }
      if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
        event.preventDefault();
        runCode();
      }
    });
  }

  /* ---------- Quiz ---------- */

  const QUESTIONS = [
    { q: "Что выведет print(2 ** 3)?", options: ["6", "8", "9"], answer: 1, why: "** — возведение в степень: 2 × 2 × 2 = 8." },
    { q: "Какой тип у значения 3.0?", options: ["int", "float", "str"], answer: 1, why: "Числа с дробной частью относятся к float." },
    { q: "Что вернёт len(\"Python\")?", options: ["5", "6", "7"], answer: 1, why: "В слове Python шесть символов." },
    { q: "Какой оператор проверяет равенство?", options: ["=", "==", "==="], answer: 1, why: "= присваивает значение, == сравнивает." },
    { q: "Что выведет print(\"3\" + \"4\")?", options: ["7", "34", "Ошибка"], answer: 1, why: "Обе части — строки, поэтому + склеивает их в «34»." },
    { q: "Как объявить функцию?", options: ["function name():", "def name():", "func name():"], answer: 1, why: "Функции объявляются ключевым словом def." },
    { q: "Что выведет print(7 // 2)?", options: ["3", "3.5", "4"], answer: 0, why: "// — целочисленное деление, дробная часть отбрасывается." },
    { q: "Какой цикл перебирает элементы списка?", options: ["for", "while", "repeat"], answer: 0, why: "for напрямую перебирает элементы коллекции." },
    { q: "Что делает int(\"42\")?", options: ["Возвращает число 42", "Оставляет строку", "Вызывает ошибку"], answer: 0, why: "int() преобразует строку с числом в целое число." },
    { q: "Что вернёт list(range(3))?", options: ["[0, 1, 2]", "[1, 2, 3]", "[0, 1, 2, 3]"], answer: 0, why: "range(3) считает от 0 до 2, не включая 3." },
    { q: "Какой тип у {\"a\": 1}?", options: ["list", "dict", "set"], answer: 1, why: "Фигурные скобки с парами ключ: значение создают словарь." },
    { q: "Где хранится пара «ключ — значение»?", options: ["В списке", "В словаре", "В кортеже"], answer: 1, why: "Словарь — коллекция пар ключ — значение." },
    { q: "Что делает continue?", options: ["Выходит из цикла", "Пропускает текущую итерацию", "Останавливает программу"], answer: 1, why: "continue переходит к следующей итерации, не завершая цикл." },
    { q: "Какой блок ловит исключение?", options: ["try/except", "if/else", "for/in"], answer: 0, why: "Опасный код помещают в try, а обработчик — в except." },
    { q: "Что выведет print(bool(\"\"))?", options: ["True", "False", "Ошибка"], answer: 1, why: "Пустая строка считается ложным значением." },
    { q: "Что вернёт \"Python\"[0:3]?", options: ["Pyt", "Pyth", "yth"], answer: 0, why: "Срез берёт символы с индексами 0, 1 и 2, не включая 3." },
    { q: "Какое имя переменной допустимо?", options: ["2user", "user_2", "user-name"], answer: 1, why: "Имя не может начинаться с цифры и содержать дефис." },
    { q: "Как безопасно получить значение по ключу?", options: ["d.age", "d[\"age\"]", "d.get(\"age\")"], answer: 2, why: "get() вернёт None вместо KeyError, если ключа нет." }
  ];

  let quiz = null;

  const shuffle = (items) => {
    const copy = items.slice();
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };

  const getBest = () => {
    try {
      const value = Number(localStorage.getItem(QUIZ_KEY));
      return Number.isFinite(value) && value >= 0 ? value : 0;
    } catch (error) {
      return 0;
    }
  };

  const saveBest = (score) => {
    try {
      if (score > getBest()) localStorage.setItem(QUIZ_KEY, String(score));
    } catch (error) {
      /* без сохранения результат всё равно показывается */
    }
  };

  function startQuiz() {
    quiz = {
      questions: shuffle(QUESTIONS).slice(0, 5),
      index: 0,
      score: 0,
      answered: false,
      chosen: null,
      finished: false
    };
    renderQuiz();
  }

  function renderQuiz() {
    if (!quiz) return;
    if (quiz.finished) {
      renderQuizResult();
      return;
    }

    const total = quiz.questions.length;
    const question = quiz.questions[quiz.index];
    const progress = Math.round(((quiz.index + (quiz.answered ? 1 : 0)) / total) * 100);

    $("#quiz-counter").textContent = `Вопрос ${quiz.index + 1} из ${total}`;
    $("#quiz-score").textContent = `Верно: ${quiz.score}`;
    $("#quiz-progress-bar").style.width = `${Math.max(progress, 4)}%`;

    const options = question.options.map((option, index) => {
      let className = "quiz-option";
      if (quiz.answered && index === question.answer) className += " is-correct";
      if (quiz.answered && index === quiz.chosen && index !== question.answer) className += " is-wrong";

      return `
        <button class="${className}" type="button" data-option="${index}" ${quiz.answered ? "disabled" : ""}>
          <span class="quiz-key">${"ABCD"[index]}</span>
          <span>${esc(option)}</span>
        </button>`;
    }).join("");

    const explanation = quiz.answered
      ? `<div class="quiz-explain"><b>${quiz.chosen === question.answer ? "Верно." : "Не совсем."}</b> ${esc(question.why)}</div>`
      : "";

    const footer = quiz.answered
      ? `<div class="quiz-foot">
          <span class="quiz-hint">${quiz.index + 1 === total ? "Это был последний вопрос" : "Можно переходить дальше"}</span>
          <button class="button button-small" type="button" data-quiz-next>${quiz.index + 1 === total ? "Показать результат" : "Следующий вопрос"}</button>
        </div>`
      : `<div class="quiz-foot"><span class="quiz-hint">Выберите один вариант</span></div>`;

    $("#quiz-body").innerHTML = `
      <p class="quiz-question">${esc(question.q)}</p>
      <div class="quiz-options" role="group" aria-label="Варианты ответа">${options}</div>
      ${explanation}
      ${footer}`;
  }

  function answerQuiz(index) {
    if (!quiz || quiz.answered || quiz.finished) return;
    const question = quiz.questions[quiz.index];
    quiz.chosen = index;
    quiz.answered = true;
    if (index === question.answer) quiz.score += 1;
    renderQuiz();
  }

  function nextQuizQuestion() {
    if (!quiz || !quiz.answered) return;
    if (quiz.index + 1 >= quiz.questions.length) {
      quiz.finished = true;
      saveBest(quiz.score);
      renderQuizResult();
      return;
    }
    quiz.index += 1;
    quiz.answered = false;
    quiz.chosen = null;
    renderQuiz();
  }

  function renderQuizResult() {
    const total = quiz.questions.length;
    const score = quiz.score;
    const best = getBest();
    let title = "Неплохой старт";
    let text = "Повторите модули, где были сомнения, и попробуйте снова.";

    if (score === total) {
      title = "Идеально";
      text = "Все ответы верные. Можно переходить к практике в песочнице.";
    } else if (score >= total - 1) {
      title = "Почти идеально";
      text = "Отличный результат — осталось закрыть одну тему.";
    } else if (score >= 3) {
      title = "Хороший результат";
      text = "Основа уже есть. Просмотрите объяснения к ошибкам.";
    }

    $("#quiz-counter").textContent = "Результат";
    $("#quiz-score").textContent = `Верно: ${score} из ${total}`;
    $("#quiz-progress-bar").style.width = "100%";

    $("#quiz-body").innerHTML = `
      <div class="quiz-result">
        <div class="big">${score} / ${total}</div>
        <h3>${title}</h3>
        <p>${text} Ваш лучший результат: ${best} из ${total}.</p>
        <button class="button" type="button" data-quiz-restart>Пройти ещё раз</button>
      </div>`;
  }

  function setupQuiz() {
    const container = $("#quiz");
    if (!container) return;
    container.addEventListener("click", (event) => {
      const option = event.target.closest("[data-option]");
      if (option) {
        answerQuiz(Number(option.dataset.option));
        return;
      }
      if (event.target.closest("[data-quiz-next]")) {
        nextQuizQuestion();
        return;
      }
      if (event.target.closest("[data-quiz-restart]")) {
        startQuiz();
      }
    });
    startQuiz();
  }

  /* ---------- Lesson view ---------- */

  function renderSidebar() {
    const nav = $("#lesson-navigation");
    if (!nav) return;

    nav.innerHTML = modules.map((module) => {
      const links = module.lessons.map((lesson) => {
        const read = readSet.has(lesson.id);
        const active = lesson.id === currentLesson;
        return `<a href="#/lesson/${lesson.id}"${active ? ' aria-current="page"' : ""}>
          <span class="nav-check${read ? "" : " is-empty"}" aria-hidden="true">${read ? "✓" : "·"}</span>
          <span>${esc(lesson.title)}</span>
        </a>`;
      }).join("");

      return `<div class="lesson-nav-group">
        <h4>${pad(module.number)} · ${esc(module.title)}</h4>
        ${links}
      </div>`;
    }).join("");
  }

  function renderCodeBlock(block) {
    return `<figure class="code-block">
      <figcaption class="code-head">
        <span>${esc(block.caption || "python")}</span>
        <div class="code-actions">
          <button type="button" data-copy>Копировать</button>
          <button type="button" data-sandbox>В песочницу</button>
        </div>
      </figcaption>
      <pre><code>${esc(block.x)}</code></pre>
    </figure>`;
  }

  function renderBlock(block) {
    switch (block.t) {
      case "p":
        return `<p>${inline(block.x)}</p>`;
      case "h2":
        return `<h2>${inline(block.x)}</h2>`;
      case "h3":
        return `<h3>${inline(block.x)}</h3>`;
      case "ul":
        return `<ul>${block.items.map((item) => `<li>${inline(item)}</li>`).join("")}</ul>`;
      case "ol":
        return `<ol>${block.items.map((item) => `<li>${inline(item)}</li>`).join("")}</ol>`;
      case "code":
        return renderCodeBlock(block);
      case "note":
        return `<aside class="note${block.tone ? ` ${block.tone}` : ""}">
          <span class="note-title">${esc(block.title)}</span>
          <p>${inline(block.x)}</p>
        </aside>`;
      case "table":
        return `<div class="lesson-table-wrap"><table>
          <thead><tr>${block.head.map((cell) => `<th>${inline(cell)}</th>`).join("")}</tr></thead>
          <tbody>${block.rows.map((row) => `<tr>${row.map((cell) => `<td>${inline(cell)}</td>`).join("")}</tr>`).join("")}</tbody>
        </table></div>`;
      case "task":
        return `<div class="task">
          <span class="task-label">Попробуйте</span>
          <p>${inline(block.x)}</p>
          ${block.hint ? `<p class="task-hint">Подсказка: ${inline(block.hint)}</p>` : ""}
        </div>`;
      default:
        return "";
    }
  }

  function updateDoneButton() {
    const button = $("#lesson-article [data-done]");
    if (!button || !currentLesson) return;
    const read = readSet.has(currentLesson);
    button.setAttribute("aria-pressed", String(read));
    button.textContent = read ? "✓ Прочитано" : "Отметить прочитанным";
  }

  function renderLesson(id) {
    const article = $("#lesson-article");
    const lesson = lessonMap.get(id);
    if (!article || !lesson) return;

    const index = lessons.indexOf(lesson);
    const previous = lessons[index - 1];
    const next = lessons[index + 1];
    const read = readSet.has(id);

    const pager = `<nav class="lesson-pager" aria-label="Соседние материалы">
      ${previous
        ? `<a class="pager-card prev" href="#/lesson/${previous.id}"><span>← Предыдущий</span><strong>${esc(previous.title)}</strong></a>`
        : `<span class="pager-spacer"></span>`}
      ${next
        ? `<a class="pager-card next" href="#/lesson/${next.id}"><span>Следующий →</span><strong>${esc(next.title)}</strong></a>`
        : `<span class="pager-spacer"></span>`}
    </nav>`;

    article.innerHTML = `
      <a class="text-link lesson-back" href="#program">← Все материалы</a>
      <div class="lesson-crumb">Модуль ${pad(lesson.moduleNumber)} <span>·</span> ${esc(lesson.moduleTitle)}</div>
      <h1>${esc(lesson.title)}</h1>
      <p class="lesson-lead">${inline(lesson.lead)}</p>
      <div class="lesson-meta">
        <span>Урок ${pad(index + 1)} / ${lessons.length}</span>
        <span>${lesson.minutes} мин</span>
        <button class="button button-secondary button-small done-btn" type="button" data-done="${lesson.id}" aria-pressed="${read}">
          ${read ? "✓ Прочитано" : "Отметить прочитанным"}
        </button>
      </div>
      <div class="lesson-body">${lesson.blocks.map(renderBlock).join("")}</div>
      ${pager}`;
  }

  function openLesson(id) {
    const lesson = lessonMap.get(id);
    if (!lesson) return;

    currentLesson = id;
    const landing = $("#landing");
    const learn = $("#learn");
    if (landing) landing.hidden = true;
    if (learn) learn.hidden = false;

    renderSidebar();
    renderLesson(id);
    const article = $("#lesson-article");
    if (article) {
      try {
        article.focus({ preventScroll: true });
      } catch (error) {
        article.focus();
      }
    }
    document.title = `${lesson.title} — Python Навигатор`;
    window.scrollTo({ top: 0, behavior: "auto" });
    closeLessonMenu();
  }

  function closeLesson() {
    const landing = $("#landing");
    const learn = $("#learn");
    if (learn && !learn.hidden) {
      learn.hidden = true;
      if (landing) landing.hidden = false;
      currentLesson = null;
      document.title = BASE_TITLE;
    } else {
      currentLesson = null;
    }
  }

  function closeLessonMenu() {
    const toggle = $(".lesson-menu-toggle");
    const menu = $("#lesson-menu");
    if (!toggle || !menu) return;
    toggle.setAttribute("aria-expanded", "false");
    menu.classList.remove("is-open");
  }

  function handleRoute() {
    const hash = window.location.hash || "";
    const lessonMatch = /^#\/lesson\/([a-z0-9-]+)$/i.exec(hash);

    if (lessonMatch && lessonMap.has(lessonMatch[1])) {
      openLesson(lessonMatch[1]);
      return;
    }

    closeLesson();

    if (lessonMatch) {
      try {
        history.replaceState(null, "", "#program");
      } catch (error) {
        window.location.hash = "#program";
      }
      const program = $("#program");
      if (program) program.scrollIntoView({ behavior: "auto" });
      return;
    }

    if (hash.length > 1 && !hash.startsWith("#/")) {
      const target = document.getElementById(hash.slice(1));
      if (target) {
        requestAnimationFrame(() => target.scrollIntoView({ behavior: prefersReduced ? "auto" : "smooth" }));
      }
    } else if (!hash) {
      window.scrollTo({ top: 0, behavior: "auto" });
    }
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (error) {
      try {
        const area = document.createElement("textarea");
        area.value = text;
        area.style.position = "fixed";
        area.style.opacity = "0";
        document.body.appendChild(area);
        area.select();
        const copied = document.execCommand("copy");
        area.remove();
        return copied;
      } catch (fallbackError) {
        return false;
      }
    }
  }

  /* ---------- Events ---------- */

  function bindEvents() {
    window.addEventListener("hashchange", handleRoute);

    if (programContainer) {
      programContainer.addEventListener("click", (event) => {
        const readButton = event.target.closest("[data-read]");
        if (!readButton) return;
        event.preventDefault();
        toggleRead(readButton.dataset.read);
      });
    }

    if (searchInput) {
      searchInput.addEventListener("input", applySearch);
      searchInput.addEventListener("keydown", (event) => {
        if (event.key === "Escape") {
          searchInput.value = "";
          applySearch();
        }
      });
    }

    $$("#demo-tabs button").forEach((button) => {
      button.addEventListener("click", () => showDemo(button.dataset.demo));
    });

    const menuToggle = $(".lesson-menu-toggle");
    const lessonMenu = $("#lesson-menu");
    if (menuToggle && lessonMenu) {
      menuToggle.addEventListener("click", () => {
        const expanded = menuToggle.getAttribute("aria-expanded") === "true";
        menuToggle.setAttribute("aria-expanded", String(!expanded));
        lessonMenu.classList.toggle("is-open", !expanded);
      });
    }

    const article = $("#lesson-article");
    if (article) {
      article.addEventListener("click", (event) => {
        const doneButton = event.target.closest("[data-done]");
        if (doneButton) {
          toggleRead(doneButton.dataset.done);
          return;
        }

        const copyButton = event.target.closest("[data-copy]");
        if (copyButton) {
          const figure = copyButton.closest(".code-block");
          const code = figure ? figure.querySelector("code").textContent : "";
          copyText(code).then((copied) => {
            const original = copyButton.textContent;
            copyButton.textContent = copied ? "Скопировано" : "Не удалось";
            window.setTimeout(() => {
              copyButton.textContent = original;
            }, 1400);
          });
          return;
        }

        const sandboxButton = event.target.closest("[data-sandbox]");
        if (sandboxButton) {
          const figure = sandboxButton.closest(".code-block");
          const code = figure ? figure.querySelector("code").textContent : "";
          const editor = $("#code-input");
          const select = $("#example-select");
          if (editor) editor.value = code;
          if (select) select.value = "";
          setOutput('<span class="out-muted">Код из урока загружен. Нажмите «Запустить».</span>');
          setRunStatus("", "Не запускалось");
          window.location.hash = "#sandbox";
        }
      });
    }

    window.addEventListener("resize", () => {
      if (window.innerWidth > 1024) closeLessonMenu();
    });
  }

  /* ---------- Init ---------- */

  function init() {
    renderProgram();
    updateStats();
    renderSidebar();
    setupSandbox();
    setupQuiz();
    bindEvents();
    showDemo("repl");
    handleRoute();
  }

  init();
})();
