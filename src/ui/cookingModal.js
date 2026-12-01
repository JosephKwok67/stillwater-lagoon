import './cookingModal.css';
import { COOKING_RECIPES, MEAL_BUFFS, RECIPE_BY_ID } from '../data/cookingCatalog.js';

export function createCookingModal({ gameState, cookingSystem, speciesCatalog, showToast }) {
  const names = new Map(speciesCatalog.map((fish) => [fish.id, fish.nameZh]));
  const selections = new Map();
  let residentId = null;

  function node(tag, text, className) {
    const el = document.createElement(tag);
    if (text) el.textContent = text;
    if (className) el.className = className;
    return el;
  }

  const dialog = node('dialog', '', 'kitchen-dialog');
  dialog.setAttribute('aria-labelledby', 'kitchen-title');
  const header = node('header');
  const heading = node('h2');
  heading.id = 'kitchen-title';
  const body = node('div', '', 'kitchen-body');
  const status = node('p', '', 'kitchen-status');
  status.setAttribute('role', 'status');

  function button(text, action, disabled = false) {
    const element = node('button', text);
    element.type = 'button';
    element.disabled = disabled;
    element.addEventListener('click', action);
    return element;
  }

  header.append(heading, button('关闭', () => dialog.close()));
  dialog.append(header, status, body);
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  document.body.append(dialog);

  function run(action) {
    const result = action();
    status.textContent = result.ok ? result.message : result.reason;
    if (result.ok) showToast({ text: result.message, portrait: residentId || 'player', mood: 'happy' });
    render();
  }

  function mealCard(recipe, book) {
    const article = node('article', '', 'kitchen-meal');
    const icon = node('img');
    icon.src = recipe.icon;
    icon.alt = recipe.name;
    icon.width = icon.height = 80;
    article.append(icon, node('h3', recipe.name), node('p', recipe.note));
    article.append(node('p', MEAL_BUFFS[recipe.buff].label, 'kitchen-buff'));
    const chosen = Object.fromEntries(Object.entries(selections.get(recipe.id) || {})
      .filter(([, uid]) => gameState.data.inventory.some((fish) => fish.uid === uid)));
    const preview = cookingSystem.getPreview(recipe.id, chosen);
    const ingredients = node('ul');
    for (const ingredient of preview.ingredients) {
      const line = node('li', `${ingredient.label} ${ingredient.have}/${ingredient.qty}`);
      if (ingredient.choices?.length > 1) {
        const list = node('select');
        list.setAttribute('aria-label', `为${recipe.name}选择${ingredient.label}`);
        for (const fish of ingredient.choices) {
          const option = node('option', `${names.get(fish.speciesId) || fish.speciesId} · ${fish.lengthCm} cm · ${fish.grade}`);
          option.value = fish.uid;
          list.append(option);
        }
        list.value = ingredient.selectedUid || '';
        list.addEventListener('change', () => { chosen[ingredient.id] = list.value; selections.set(recipe.id, chosen); });
        line.append(list);
      }
      ingredients.append(line);
    }
    article.append(ingredients);
    if (!preview.ok) article.append(node('p', preview.reason));
    const count = book.dishes[recipe.id] || 0;
    const actions = node('div', '', 'kitchen-actions');
    actions.append(
      button('料理一份', () => run(() => {
        const result = cookingSystem.cook(recipe.id, chosen);
        if (result.ok) selections.delete(recipe.id);
        return result;
      }), !preview.ok),
      button(`享用 · ${count} 份`, () => run(() => cookingSystem.eat(recipe.id)), !count),
    );
    article.append(actions);
    return article;
  }

  function renderResident(resident) {
    const profile = resident.profile;
    const summary = node('section', '', 'kitchen-resident');
    summary.append(node('p', `好感 ${resident.friendship} · ${resident.giftedToday ? '今天已收下心意' : '今天可赠送一份'}`));
    summary.append(node('p', `喜欢 ${profile.favorites.map((id) => RECIPE_BY_ID.get(id).name).join('、')}`));
    summary.append(node('p', cookingSystem.getTip(residentId)));

    const order = cookingSystem.getCommission(residentId);
    summary.append(node('h3', profile.commission));
    summary.append(node('p', `${RECIPE_BY_ID.get(order.dishId).name} ×1 · 32 贝币与 12 点好感`));
    summary.append(order.accepted
      ? button(order.completed ? '今日送餐已完成' : '送上委托料理', () => run(() => cookingSystem.deliverCommission(residentId)), order.completed || !cookingSystem.portionCount(order.dishId))
      : button('领取送餐委托', () => run(() => cookingSystem.acceptCommission(residentId))));

    summary.append(node('h3', '料理赠礼'));
    const gifts = node('div', '', 'kitchen-actions');
    for (const meal of COOKING_RECIPES) {
      if (cookingSystem.portionCount(meal.id)) {
        gifts.append(button(`送出${meal.name}`, () => run(() => cookingSystem.gift(residentId, meal.id)), resident.giftedToday));
      }
    }
    summary.append(gifts.childElementCount ? gifts : node('p', '做好料理后，可从餐篮挑一份送给邻居。'));

    const bait = profile.baitRecipe;
    summary.append(node('h3', '邻居回礼'));
    summary.append(node('p', resident.hasLesson
      ? `${bait.name} · ${bait.ingredient.label} ×${bait.ingredient.qty} 可调制 ${bait.qty} 份`
      : '好感达到 30 后送上一份料理，就能学会这位邻居的独门鱼饵。'));
    if (resident.hasLesson) summary.append(button('调制鱼饵', () => run(() => cookingSystem.craftBait(residentId)),
      gameState.getStackCount(bait.ingredient.id) < bait.ingredient.qty));
    body.append(summary);
  }

  function render() {
    const scroll = body.scrollTop;
    body.replaceChildren();
    const book = cookingSystem.getBook();
    const resident = cookingSystem.getResident(residentId);
    const active = cookingSystem.getActiveBuff();
    heading.textContent = resident ? `${resident.profile.name} · 海滨食谱` : '海滨食谱';
    body.append(node('p', active ? `今日增益 · ${MEAL_BUFFS[active.kind]?.label || '舒心增益'}` : '烹饪使用鱼护、背包作物与静水港仓的可用货物。享用后获得一项当日增益。', 'kitchen-banner'));
    if (resident) renderResident(resident);
    const grid = node('div', '', 'kitchen-grid');
    for (const dish of COOKING_RECIPES) grid.append(mealCard(dish, book));
    body.append(grid);
    body.scrollTop = scroll;
  }

  return {
    open(id = null) {
      residentId = id;
      selections.clear();
      status.textContent = '';
      body.scrollTop = 0;
      render();
      if (!dialog.open) dialog.showModal();
    },
    close: () => dialog.close(),
    isOpen: () => dialog.open,
  };
}
