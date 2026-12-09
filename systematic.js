'use strict';

(function setupSystematic() {
  const size = document.getElementById('systematic-size');
  const numberGrid = document.getElementById('systematic-numbers');
  const strongGrid = document.getElementById('systematic-strong');
  const status = document.getElementById('systematic-status');
  const selection = document.getElementById('systematic-selection');
  const summary = document.getElementById('systematic-summary');
  const details = document.getElementById('systematic-details');
  const list = document.getElementById('systematic-combinations');
  const checkResult = document.getElementById('systematic-check-result');
  const regularForm = document.getElementById('systematic-regular-form');
  const regularBudget = document.getElementById('systematic-regular-budget');
  const regularResult = document.getElementById('systematic-regular-result');
  const regularList = document.getElementById('systematic-regular-rows');
  let regularPlan = null;
  const selected = new Set();
  const storageKey = 'loto.checkedSystematicTicket.v1';
  let strong = null;
  let checkedDraw = null;
  let simulatedTicketDraw = null;
  const format = new Intl.NumberFormat('he-IL');

  function combinations(numbers) {
    const result = [];
    function choose(start, chosen) {
      if (chosen.length === 6) { result.push([...chosen]); return; }
      for (let i = start; i <= numbers.length - (6 - chosen.length); i++) {
        chosen.push(numbers[i]);
        choose(i + 1, chosen);
        chosen.pop();
      }
    }
    choose(0, []);
    return result;
  }

  function chooseRegularRows(rows, count) {
    const candidates = rows.map(row => ({
      row,
      groups: row.map((_, skip) => row.filter((_, index) => index !== skip).join(','))
    }));
    const covered = new Set();
    const uses = new Map();
    const result = [];
    while (result.length < count) {
      let bestIndex = 0;
      let bestScore = -Infinity;
      candidates.forEach(({row, groups}, index) => {
        const useCounts = row.map(number => uses.get(number) ?? 0);
        const newNumbers = useCounts.filter(uses => uses === 0).length;
        const newGroups = groups.filter(group => !covered.has(group)).length;
        const totalUses = useCounts.reduce((sum, uses) => sum + uses, 0);
        // Compare first-time number coverage, then new five-number groups, then balance.
        const score = newNumbers * 7 + newGroups - totalUses / (6 * count);
        if (score > bestScore) {
          bestIndex = index;
          bestScore = score;
        }
      });
      const [{row, groups}] = candidates.splice(bestIndex, 1);
      row.forEach(number => uses.set(number, (uses.get(number) ?? 0) + 1));
      groups.forEach(group => covered.add(group));
      result.push(row);
    }
    return result;
  }

  function rowText(row, draw) {
    const text = `${row.join(', ')} · חזק: ${strong}`;
    if (!draw) return text;
    const matches = row.filter(number => draw.numbers.includes(number)).length;
    return text + ` · התאמות: ${matches}/6 · ` +
      (strong === draw.strong ? 'המספר החזק תואם ✓' : 'המספר החזק לא תואם');
  }

  function regularKey(numbers) {
    return `${size.value}:${numbers.join(',')}:${strong}`;
  }

  function renderRegular(numbers, draw) {
    if (!regularForm) return;
    if (regularPlan && regularPlan.key !== regularKey(numbers)) regularPlan = null;
    regularList.replaceChildren();
    regularResult.textContent = '';
    if (!regularPlan) return;
    const {rows} = regularPlan;
    regularResult.textContent = `${rows.length} שורות שונות · ${rows.length * 3} ₪, ללא Extra.`;
    rows.forEach(row => {
      const item = document.createElement('li');
      item.textContent = rowText(row, draw);
      regularList.appendChild(item);
    });
  }

  regularBudget?.addEventListener('input', () => {
    regularPlan = null;
    renderRegular([], null);
  });

  regularForm?.addEventListener('submit', event => {
    event.preventDefault();
    const numbers = [...selected].sort((a, b) => a - b);
    if (numbers.length !== Number(size.value) || strong === null) {
      regularResult.textContent = 'בחרו את כל המספרים לסוג הטופס ומספר חזק לפני בניית הטופס הרגיל.';
      return;
    }
    if (!regularBudget.reportValidity()) return;
    const count = Math.floor(regularBudget.valueAsNumber / 6) * 2;
    regularPlan = {key: regularKey(numbers), rows: chooseRegularRows(combinations(numbers), count)};
    renderRegular(numbers, checkedDraw);
  });

  function render(draw = null) {
    const target = Number(size.value);
    const numbers = [...selected].sort((a, b) => a - b);
    renderRegular(numbers, draw);
    numberGrid.querySelectorAll('button').forEach(button => {
      const number = Number(button.dataset.number);
      const matched = Boolean(draw && selected.has(number) && draw.numbers.includes(number));
      button.setAttribute('aria-pressed', String(selected.has(number)));
      button.dataset.match = String(matched);
      button.setAttribute('aria-label', `מספר ${number}` + (matched ? ` · תואם להגרלה ${draw.simulated ? 'המדומה' : 'האחרונה'}` : ''));
    });
    strongGrid.querySelectorAll('button').forEach(button => {
      const number = Number(button.dataset.number);
      const matched = Boolean(draw && strong === number && draw.strong === number);
      button.setAttribute('aria-pressed', String(strong === number));
      button.dataset.match = String(matched);
      button.setAttribute('aria-label', `מספר חזק ${number}` + (matched ? ` · תואם להגרלה ${draw.simulated ? 'המדומה' : 'האחרונה'}` : ''));
    });
    selection.textContent = `המספרים שנבחרו: ${numbers.join(', ') || 'טרם נבחרו'} · חזק: ${strong === null ? 'לא נבחר' : strong}`;
    list.replaceChildren();
    details.hidden = true;
    summary.textContent = '';
    checkResult.textContent = '';
    if (numbers.length !== target || strong === null) {
      status.textContent = `נבחרו ${numbers.length} מתוך ${target} מספרים` +
        (strong === null ? '; יש לבחור מספר חזק.' : '.');
      return;
    }
    const rows = combinations(numbers);
    rows.forEach(row => {
      const item = document.createElement('li');
      item.textContent = rowText(row, draw);
      list.appendChild(item);
    });
    status.textContent = `טופס שיטתי ${target} מלא.`;
    summary.textContent = `${format.format(rows.length)} צירופים שונים · עלות מחושבת ללוטו רגיל: ${format.format(rows.length * 3)} ₪, ללא Extra.`;
    details.hidden = false;
    if (draw) {
      const matches = numbers.filter(number => draw.numbers.includes(number)).length;
      checkResult.textContent = `נבדק מול ${window.lotoForm.describeComparisonDraw(draw)}: ` +
        `${matches} מתוך 6 המספרים שעלו נמצאים בבחירה שלך. ` +
        (strong === draw.strong ? 'המספר החזק תואם ✓. ' : 'המספר החזק לא תואם. ') +
        'התאמות מסומנות בירוק; פירוט לכל צירוף מוצג ברשימה. זו השוואת מספרים בלבד, לא אישור זכייה.';
    }
  }

  function makeNumber(number, isStrong) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.number = number;
    button.textContent = number;
    button.setAttribute('aria-label', `${isStrong ? 'מספר חזק' : 'מספר'} ${number}`);
    button.addEventListener('click', () => {
      if (isStrong) strong = strong === number ? null : number;
      else if (selected.has(number)) selected.delete(number);
      else {
        if (selected.size >= Number(size.value)) {
          status.textContent = `כבר נבחרו ${size.value} מספרים. בטל מספר כדי להחליפו.`;
          return;
        }
        selected.add(number);
      }
      updateComparison();
    });
    return button;
  }

  for (let number = 1; number <= 37; number++) numberGrid.appendChild(makeNumber(number, false));
  for (let number = 1; number <= 7; number++) strongGrid.appendChild(makeNumber(number, true));
  size.addEventListener('change', () => {
    const target = Number(size.value);
    if (selected.size > target) {
      // Keep the user's choices and ask which ones to remove.
      updateComparison();
      status.textContent = `נבחרו ${selected.size} מספרים. יש לבטל ${selected.size - target} מספרים כדי להשלים שיטתי ${target}.`;
      return;
    }
    updateComparison();
  });
  document.getElementById('systematic-fixed').addEventListener('click', () => {
    const fixed = window.lotoForm.getFixedDraw();
    if (fixed.numbers.length === 0 && fixed.strong === null) {
      status.textContent = 'הטבלה הראשונה ריקה. בחרו בה מספרים או מלאו את הטופס השיטתי ישירות.';
      return;
    }
    selected.clear();
    fixed.numbers.forEach(number => selected.add(number));
    strong = fixed.strong;
    updateComparison();
  });
  document.getElementById('systematic-random').addEventListener('click', () => {
    const pool = Array.from({length: 37}, (_, i) => i + 1);
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    selected.clear();
    pool.slice(0, Number(size.value)).forEach(number => selected.add(number));
    strong = Math.floor(Math.random() * 7) + 1;
    updateComparison();
  });
  document.getElementById('systematic-clear').addEventListener('click', () => {
    selected.clear();
    strong = null;
    checkedDraw = null;
    simulatedTicketDraw = null;
    try { localStorage.removeItem(storageKey); } catch {}
    render();
  });
  document.getElementById('systematic-validate').addEventListener('click', () => {
    if (selected.size !== Number(size.value) || strong === null) {
      render();
      status.textContent += ' יש להשלים את הטופס לפני בדיקת התאמות.';
      return;
    }
    const draw = simulatedTicketDraw ?? window.lotoForm.getLatestDraw();
    if (!draw) {
      render();
      checkResult.textContent = 'לא ניתן לבדוק התאמות: תוצאת ההגרלה האחרונה עדיין לא נטענה. יש לרענן ולנסות שוב.';
      return;
    }
    checkedDraw = draw;
    updateComparison();
  });

  function updateComparison() {
    render(checkedDraw);
    if (!checkedDraw || selected.size !== Number(size.value) || strong === null) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify({numbers: [...selected], strong, draw: checkedDraw}));
    } catch {
      checkResult.textContent += ' לא ניתן לשמור את הבדיקה בדפדפן הזה.';
    }
  }

  function restoreCheckedTicket() {
    let saved;
    try {
      saved = JSON.parse(localStorage.getItem(storageKey));
    } catch {
      return null;
    }
    if (!saved) return null;
    const {numbers, strong: savedStrong, draw} = saved;
    if (!Array.isArray(numbers) || numbers.length < 8 || numbers.length > 12 ||
      new Set(numbers).size !== numbers.length ||
      numbers.some(number => !Number.isInteger(number) || number < 1 || number > 37) ||
      !Number.isInteger(savedStrong) || savedStrong < 1 || savedStrong > 7 ||
      !window.lotoForm.isValidComparisonDraw(draw)
    ) return null;
    size.value = String(numbers.length);
    numbers.forEach(number => selected.add(number));
    strong = savedStrong;
    if (draw.simulated) simulatedTicketDraw = draw;
    return draw;
  }

  window.lotoForm.fillSystematicFromSimulation = ({numbers, strong: ticketStrong}, draw) => {
    size.value = String(numbers.length);
    selected.clear();
    numbers.forEach(number => selected.add(number));
    strong = ticketStrong;
    simulatedTicketDraw = draw;
    checkedDraw = draw;
    updateComparison();
  };

  checkedDraw = restoreCheckedTicket();
  render(checkedDraw);
})();


