'use strict';

(async function setupDrawGenerator() {
  const tabs = [...document.querySelectorAll('.draw-tabs [role="tab"]')];
  const status = document.getElementById('generator-status');
  const fillButton = document.getElementById('random');
  const ticket = document.getElementById('ticket-panel');
  const analysis = document.getElementById('analysis-panel');
  const systematic = document.getElementById('systematic-panel');
  const simulation = document.getElementById('simulation-panel');
  const simulator = setupSimulation();
  const returnButton = document.getElementById('return-regular');
  let activeMode = 'past';
  let fillTicket;
  let showingSimulatedTicket = false;

  function selectTab(selected, refill = true) {
    tabs.forEach(tab => {
      const active = tab === selected;
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
    });
    const isAnalysis = selected.id === 'analysis-tab';
    const isSystematic = selected.id === 'systematic-tab';
    const isSimulation = selected.id === 'simulation-tab';
    ticket.hidden = isAnalysis || isSystematic || isSimulation;
    analysis.hidden = !isAnalysis;
    systematic.hidden = !isSystematic;
    simulation.hidden = !isSimulation;
    status.hidden = ticket.hidden || showingSimulatedTicket;
    returnButton.hidden = !ticket.hidden;
    if (!ticket.hidden) {
      activeMode = selected.id === 'past-tab' ? 'past' : 'new';
      ticket.setAttribute('aria-labelledby', selected.id);
      document.getElementById('mode-description').textContent = activeMode === 'past'
        ? 'טבלאות 2–14 מתמלאות מהגרלות עבר ללא צירופים כפולים ובניסיון לצמצם חפיפה, עם המספר החזק המקורי. אפשר לשנות ידנית או להגריל שוב.'
        : 'טבלאות 2–14 מתמלאות בצירופים שונים שלא נמצאו בכל ההגרלות בקובץ, ובפיזור מספרים חזקים. אפשר לשנות ידנית או להגריל שוב.';
      if (fillTicket && refill) fillTicket();
      if (showingSimulatedTicket) {
        document.getElementById('mode-description').textContent =
          'טבלאות 2–14 מולאו מהדמיית התדירות. אפשר לערוך אותן ידנית או למלא מחדש לפי הלשונית.';
      }
    }
  }
  returnButton.addEventListener('click', () => {
    const tab = document.getElementById(activeMode === 'past' ? 'past-tab' : 'new-tab');
    selectTab(tab, false);
    tab.focus();
  });
  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => selectTab(tab));
    tab.addEventListener('keydown', event => {
      let target;
      if (event.key === 'ArrowLeft') target = tabs[(index + 1) % tabs.length];
      else if (event.key === 'ArrowRight') target = tabs[(index + tabs.length - 1) % tabs.length];
      else if (event.key === 'Home') target = tabs[0];
      else if (event.key === 'End') target = tabs[tabs.length - 1];
      if (target) { event.preventDefault(); selectTab(target); target.focus(); }
    });
  });
  function setupSimulation() {
    const period = document.getElementById('simulation-period');
    const drawButton = document.getElementById('simulation-draw');
    const result = document.getElementById('simulation-result');
    const actions = document.getElementById('simulation-actions');
    const size = document.getElementById('simulation-size');
    let history = [];
    let latestSimulation = null;
    let regularWeights;
    let strongWeights;

    function sample(weights, count, excluded = []) {
      const choices = weights.map((weight, index) => ({number: index + 1, weight}))
        .filter(({number}) => !excluded.includes(number));
      const picked = [];
      for (let i = 0; i < count; i++) {
        let target = Math.random() * choices.reduce((total, choice) => total + choice.weight, 0);
        const index = choices.findIndex(choice => (target -= choice.weight) < 0);
        picked.push(choices.splice(index < 0 ? choices.length - 1 : index, 1)[0].number);
      }
      return picked;
    }

    function createDraw() {
      return {
        numbers: sample(regularWeights, 6).sort((a, b) => a - b),
        strong: sample(strongWeights, 1)[0]
      };
    }

    drawButton.addEventListener('click', () => {
      const draws = period.value === 'all' ? history : history.slice(0, Number(period.value));
      // A baseline weight keeps every valid number eligible, even if absent in the period.
      regularWeights = Array(37).fill(1);
      strongWeights = Array(7).fill(1);
      draws.forEach(draw => {
        draw.numbers.forEach(number => regularWeights[number - 1]++);
        strongWeights[draw.strong - 1]++;
      });
      latestSimulation = createDraw();
      result.textContent = `הגרלה מדומה · ${latestSimulation.numbers.join(', ')} · חזק ${latestSimulation.strong}. מבוסס על ${draws.length.toLocaleString('he-IL')} הגרלות.`;
      actions.hidden = false;
    });

    period.addEventListener('change', () => {
      latestSimulation = null;
      actions.hidden = true;
      result.textContent = 'לחץ על ״צור הגרלה מדומה״ כדי לדגום מהתקופה שבחרת.';
    });

    document.getElementById('simulation-regular').addEventListener('click', () => {
      if (!latestSimulation) return;
      const rows = [];
      const used = new Set([key(window.lotoForm.getFixedDraw().numbers)]);
      for (let attempt = 0; rows.length < window.lotoForm.count && attempt < 500; attempt++) {
        const draw = attempt === 0 ? latestSimulation : createDraw();
        const rowKey = key(draw.numbers);
        if (used.has(rowKey)) continue;
        used.add(rowKey);
        rows.push({...draw, source: 'הדמיית תדירות'});
      }
      if (rows.length !== window.lotoForm.count) {
        result.textContent = 'לא הצלחנו ליצור מספיק שורות שונות. צור הגרלה מדומה חדשה ונסה שוב.';
        return;
      }
      window.lotoForm.fill(rows, 'מולאו טבלאות 2–14 לפי תדירות ההגרלות במאגר. טבלה 1 נשמרה.', {fromSimulation: true});
      showingSimulatedTicket = true;
      const tab = document.getElementById(activeMode === 'past' ? 'past-tab' : 'new-tab');
      selectTab(tab, false);
      tab.focus();
    });

    document.getElementById('simulation-systematic').addEventListener('click', () => {
      if (!latestSimulation) return;
      const {numbers, strong} = latestSimulation;
      const extras = sample(regularWeights, Number(size.value) - numbers.length, numbers);
      window.lotoForm.fillSystematicFromSimulation({numbers: [...numbers, ...extras], strong});
      const tab = document.getElementById('systematic-tab');
      selectTab(tab, false);
      tab.focus();
    });

    return {
      load(draws) {
        history = [...draws].sort((a, b) => b.date.localeCompare(a.date));
        drawButton.disabled = history.length === 0;
        result.textContent = history.length === 0
          ? 'נתוני ההגרלות לא זמינים. נסה לרענן את הדף.'
          : 'בחר תקופה וצור הגרלה מדומה.';
      }
    };
  }

  const key = numbers => [...numbers].sort((a, b) => a - b).join(',');
  try {
    const response = await fetch('data/history.json', {cache: 'no-store'});
    if (!response.ok) throw new Error('History unavailable');
    const history = await response.json();
    if (!Array.isArray(history) || history.length === 0 || history.some(draw =>
      typeof draw.id !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(draw.date) ||
      !Array.isArray(draw.numbers) || draw.numbers.length !== 6 ||
      new Set(draw.numbers).size !== 6 || !Number.isInteger(draw.strong) ||
      draw.numbers.some(n => !Number.isInteger(n) || n < 1 || n > 49)
    )) throw new Error('Invalid history');
    const historicalKeys = new Set(history.map(draw => key(draw.numbers)));
    const eligible = history.filter(draw => draw.numbers.every(n => n <= 37) && draw.strong >= 1 && draw.strong <= 7);
    if (eligible.length === 0) throw new Error('No eligible draws');
    const latest = eligible.reduce((a, b) => a.date > b.date ? a : b);
    window.lotoForm.setLatestDraw(latest);
    document.getElementById('latest-draw').textContent =
      `ההגרלה האחרונה במאגר: ${latest.id} · ${latest.date.split('-').reverse().join('/')} · מספרים: ${[...latest.numbers].sort((a, b) => a - b).join(', ')} · חזק: ${latest.strong}`;

    fillTicket = () => {
      showingSimulatedTicket = false;
      status.hidden = false;
      try {
        const result = window.lotoDiversity.generate({
          history: eligible, historicalKeys, count: window.lotoForm.count,
          fixed: window.lotoForm.getFixedDraw(), mode: activeMode
        });
        window.lotoForm.fill(result.draws, activeMode === 'past'
          ? 'מולאו 13 טבלאות שונות מהגרלות עבר, עם המספר החזק המקורי ובפיזור בין הטבלאות.'
          : 'מולאו 13 טבלאות שונות שלא נמצאו בהיסטוריה, בפיזור מספרים ומספרים חזקים.');
        status.textContent = `במילוי האחרון: ${result.covered} מתוך 37 מספרים. חפיפה מרבית בין שתי טבלאות: ${result.maxOverlap} מספרים. ההשוואה מבוססת על ${history.length.toLocaleString('he-IL')} הגרלות. אין בכך חיזוי תוצאות.`;
      } catch (error) {
        status.textContent = 'לא ניתן להשלים את ההגרלה. הטופס הקודם נשמר; נסו להגריל שוב.';
      }
    };
    fillButton.addEventListener('click', () => {
      selectTab(document.getElementById(activeMode === 'past' ? 'past-tab' : 'new-tab'));
    });
    fillButton.disabled = false;
    status.textContent = `נטענו ${history.length.toLocaleString('he-IL')} הגרלות.`;
    selectTab(tabs.find(tab => tab.getAttribute('aria-selected') === 'true'));
    simulator.load(eligible.filter(draw => draw.date >= '2010-01-01'));
  } catch (error) {
    simulator.load([]);
    document.getElementById('latest-draw').textContent = 'לא ניתן לטעון את תוצאת ההגרלה האחרונה במאגר.';
    status.textContent = 'לא ניתן לטעון את ההיסטוריה. המילוי האוטומטי מושבת; אפשר למלא ידנית או לרענן ולנסות שוב.';
  }
})();



