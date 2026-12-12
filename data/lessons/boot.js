// Register the interactive edition before the library indexes its original IDs.
window.TwistForgeLessons = async catalog => {
  const [ui, oll, pairs] = await Promise.all([import('./oll.mjs'), fetch('lessons/oll.json'), fetch('lessons/f2l.json')]);
  if (!oll.ok || !pairs.ok) throw new Error('Не удалось открыть уроки CFOP');
  ui.indexLessons(catalog, await oll.json());
  ui.indexPairs(catalog, await pairs.json());
  return ui;
};
